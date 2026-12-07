/**
 * MemoryCache - Bộ nhớ đệm TTL nhẹ trong RAM kèm xóa theo tiền tố khi dữ liệu thay đổi.
 */
class MemoryCache {
  constructor() {
    this.store = new Map();
    this.inflight = new Map();
    this.maxEntries = 500;
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key, value, ttlMs = 10000) {
    const now = Date.now();
    for (const [k, v] of this.store) {
      if (v.expiresAt <= now) this.store.delete(k);
    }

    // Xóa entry cũ nhất khi có nhiều truy vấn tìm kiếm khác nhau liên tiếp.
    if (!this.store.has(key) && this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) this.store.delete(oldestKey);
    }

    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
    return value;
  }

  async getOrSet(key, ttlMs, loader) {
    const hit = this.get(key);
    if (hit !== undefined) return hit;
    if (this.inflight.has(key)) return this.inflight.get(key);

    const promise = Promise.resolve()
      .then(loader)
      .then((val) => {
        this.set(key, val, ttlMs);
        return val;
      })
      .finally(() => {
        this.inflight.delete(key);
      });
    this.inflight.set(key, promise);
    return promise;
  }

  invalidatePrefix(...prefixes) {
    for (const key of this.store.keys()) {
      if (prefixes.some(prefix => key.startsWith(prefix))) {
        this.store.delete(key);
      }
    }
  }

  clear() {
    this.store.clear();
  }
}

module.exports = new MemoryCache();
