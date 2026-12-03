/**
 * MemoryCache - Bộ nhớ đệm TTL nhẹ trong RAM kèm xóa theo tiền tố khi dữ liệu thay đổi.
 */
class MemoryCache {
  constructor() {
    this.store = new Map();
    this.inflight = new Map();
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
    if (this.store.size > 500) {
      const now = Date.now();
      for (const [k, v] of this.store) {
        if (v.expiresAt <= now) this.store.delete(k);
      }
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
