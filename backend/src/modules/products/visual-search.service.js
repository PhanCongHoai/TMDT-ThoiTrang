const { query, sql, poolPromise } = require('../../config/db');
const fs = require('fs');
const path = require('path');

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

function cleanUrl(value) {
  return typeof value === 'string' ? value.trim().replace(/\/$/, '') : '';
}

function getQdrantConfig() {
  const url = cleanUrl(process.env.QDRANT_URL);
  const collection = String(process.env.QDRANT_COLLECTION || 'auralie_products').trim();
  return url && collection ? { url, collection, apiKey: String(process.env.QDRANT_API_KEY || '').trim() } : null;
}

function getEmbeddingConfig() {
  const url = cleanUrl(process.env.IMAGE_EMBEDDING_URL);
  if (url) return { provider: 'custom', url, apiKey: String(process.env.IMAGE_EMBEDDING_API_KEY || '').trim() };
  // Gemini Embedding 2 nhận ảnh trực tiếp. Chỉ bật tự động khi Qdrant đã được cấu hình
  // để tránh phát sinh chi phí embedding trong chế độ fallback local.
  const qdrantReady = Boolean(cleanUrl(process.env.QDRANT_URL));
  const sqlBridgeReady = String(process.env.VISUAL_SEARCH_SQL_BRIDGE || '').toLowerCase() === 'true';
  const geminiKey = String(process.env.GEMINI_API_KEY || '').trim();
  return (qdrantReady || sqlBridgeReady) && geminiKey
    ? { provider: 'gemini', apiKey: geminiKey, model: String(process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-2').trim() }
    : null;
}

function isSqlBridgeEnabled() {
  return String(process.env.VISUAL_SEARCH_SQL_BRIDGE || '').toLowerCase() === 'true';
}

function extractVector(payload) {
  const candidates = [
    payload?.embedding,
    payload?.embedding?.values,
    Array.isArray(payload?.embeddings) ? payload.embeddings[0]?.values : null,
    payload?.vector,
    payload?.data?.embedding,
    payload?.data?.embedding?.values,
    Array.isArray(payload?.data) ? payload.data[0]?.embedding : null,
    Array.isArray(payload?.data) ? payload.data[0]?.embedding?.values : null,
    Array.isArray(payload) ? payload : null
  ];
  const vector = candidates.find(value => Array.isArray(value));
  if (!vector || vector.length < 2 || vector.some(value => !Number.isFinite(Number(value)))) return null;
  return vector.map(Number);
}

async function fetchJson(url, options = {}, timeoutMs = 12000) {
  if (typeof fetch !== 'function') throw new Error('Node.js hiện tại không hỗ trợ fetch.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const text = await response.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch (_) {}
    if (!response.ok) {
      const error = new Error(body?.status?.error || body?.message || `HTTP ${response.status}`);
      error.statusCode = response.status;
      throw error;
    }
    return body;
  } finally {
    clearTimeout(timer);
  }
}

function imageDataSize(imageData) {
  if (typeof imageData !== 'string') return 0;
  const comma = imageData.indexOf(',');
  const raw = comma >= 0 ? imageData.slice(comma + 1) : imageData;
  return Math.ceil((raw.length * 3) / 4);
}

class VisualSearchService {
  static getStatus() {
    return {
      embeddingConfigured: Boolean(getEmbeddingConfig()),
      vectorStoreConfigured: Boolean(getQdrantConfig()),
      provider: getEmbeddingConfig() ? 'external-image-embedding' : 'ai-vision-fallback',
      vectorStore: getQdrantConfig() ? 'qdrant' : (isSqlBridgeEnabled() ? 'sql-server' : 'sql-fallback')
    };
  }

  static async createEmbedding(imageData) {
    const config = getEmbeddingConfig();
    if (!config) return null;
    if (config.provider === 'gemini') {
      const match = String(imageData).match(/^data:([^;,]+);base64,(.+)$/s);
      if (!match) throw new Error('Ảnh phải là data URL base64 hợp lệ.');
      const response = await fetchJson(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:embedContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.apiKey },
        body: JSON.stringify({
          content: { parts: [{ inline_data: { mime_type: match[1], data: match[2] } }] },
          output_dimensionality: Number(process.env.GEMINI_EMBEDDING_DIMENSION || 768)
        })
      });
      const vector = extractVector(response);
      if (!vector) throw new Error('Gemini Embedding 2 không trả về vector hợp lệ.');
      return vector;
    }
    const response = await fetchJson(config.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {})
      },
      body: JSON.stringify({ imageData })
    });
    const vector = extractVector(response);
    if (!vector) throw new Error('Dịch vụ embedding không trả về vector hợp lệ.');
    return vector;
  }

  static async queryQdrant(vector, limit) {
    const config = getQdrantConfig();
    if (!config) return [];
    const headers = {
      'Content-Type': 'application/json',
      ...(config.apiKey ? { 'api-key': config.apiKey } : {})
    };
    const base = `${config.url}/collections/${encodeURIComponent(config.collection)}`;
    const body = { query: vector, limit, with_payload: true, with_vector: false };
    try {
      const response = await fetchJson(`${base}/points/query`, { method: 'POST', headers, body: JSON.stringify(body) });
      return Array.isArray(response?.result?.points) ? response.result.points : [];
    } catch (queryError) {
      // Hỗ trợ Qdrant bản cũ còn dùng /points/search.
      const response = await fetchJson(`${base}/points/search`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ vector, limit, with_payload: true, with_vector: false })
      });
      return Array.isArray(response?.result) ? response.result : [];
    }
  }

  static async querySqlEmbeddings(vector, limit) {
    // Dùng được như cầu nối khi chưa dựng Qdrant. Vector phải cùng số chiều với dữ liệu trong SQL.
    const result = await query(`
      SELECT TOP (@candidateLimit) id, product_id, image_url, feature_vector_json, detected_category, confidence_score
      FROM ai_image_embeddings
      WHERE feature_vector_json IS NOT NULL
      ORDER BY indexed_at DESC, id DESC
    `, { candidateLimit: 5000 });
    const scored = [];
    for (const row of result.recordset || []) {
      let candidate;
      try { candidate = JSON.parse(row.feature_vector_json); } catch (_) { continue; }
      if (!Array.isArray(candidate) || candidate.length !== vector.length) continue;
      let dot = 0, left = 0, right = 0;
      for (let i = 0; i < vector.length; i++) {
        const a = Number(vector[i]);
        const b = Number(candidate[i]);
        if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
        dot += a * b; left += a * a; right += b * b;
      }
      const score = left && right ? dot / (Math.sqrt(left) * Math.sqrt(right)) : 0;
      scored.push({ id: row.id, score, payload: { product_id: row.product_id, image_url: row.image_url } });
    }
    return scored.sort((a, b) => b.score - a.score).slice(0, limit);
  }

  static async search({ imageData, limit = 24 } = {}) {
    if (!imageData) throw Object.assign(new Error('Thiếu dữ liệu hình ảnh.'), { statusCode: 400 });
    if (imageDataSize(imageData) > MAX_IMAGE_BYTES) {
      throw Object.assign(new Error('Ảnh tìm kiếm không được vượt quá 2 MB.'), { statusCode: 400 });
    }
    let vector;
    try {
      vector = await this.createEmbedding(imageData);
    } catch (error) {
      console.warn('[VisualSearch] Embedding service unavailable, using AI fallback:', error.message);
      return { mode: 'VECTOR_UNAVAILABLE', productIds: [], vector: null, error: error.message };
    }
    if (!vector) return { mode: 'AI_FALLBACK', productIds: [], vector: null };

    const candidateLimit = Math.min(Math.max(Number(limit) || 24, 1) * 10, 100);
    let points = [];
    const qdrant = getQdrantConfig();
    if (qdrant) {
      try {
        points = await this.queryQdrant(vector, candidateLimit);
      } catch (error) {
        console.warn('[VisualSearch] Qdrant unavailable, trying SQL vector bridge:', error.message);
      }
    }
    if (!points.length) {
      try {
        points = await this.querySqlEmbeddings(vector, candidateLimit);
      } catch (error) {
        console.warn('[VisualSearch] SQL vector bridge unavailable:', error.message);
      }
    }
    const productIds = [];
    for (const point of points) {
      const productId = Number(point?.payload?.product_id ?? point?.payload?.productId);
      if (Number.isInteger(productId) && productId > 0 && !productIds.includes(productId)) productIds.push(productId);
    }
    return {
      mode: productIds.length ? 'VECTOR' : 'VECTOR_EMPTY',
      productIds,
      vectorDimension: vector.length,
      points
    };
  }

  static async indexProduct({ productId, imageData, imageUrl, categorySlug = null, name = null } = {}) {
    const qdrant = getQdrantConfig();
    if (!qdrant && !isSqlBridgeEnabled()) throw Object.assign(new Error('Chưa cấu hình QDRANT_URL hoặc VISUAL_SEARCH_SQL_BRIDGE=true.'), { statusCode: 503 });
    if (!productId || !imageData) throw Object.assign(new Error('productId và imageData là bắt buộc.'), { statusCode: 400 });
    const vector = await this.createEmbedding(imageData);
    if (!vector) throw Object.assign(new Error('Chưa cấu hình IMAGE_EMBEDDING_URL.'), { statusCode: 503 });
    if (!qdrant) {
      const pool = await poolPromise;
      await pool.request()
        .input('productId', sql.Int, Number(productId))
        .input('imageUrl', sql.NVarChar(sql.MAX), imageUrl || '')
        .input('featureVectorJson', sql.NVarChar(sql.MAX), JSON.stringify(vector))
        .input('detectedCategory', sql.NVarChar(100), categorySlug || name || '')
        .query(`
          DELETE FROM ai_image_embeddings WHERE product_id = @productId AND image_url = @imageUrl;
          INSERT INTO ai_image_embeddings (product_id, image_url, feature_vector_json, detected_category, confidence_score)
          VALUES (@productId, @imageUrl, @featureVectorJson, @detectedCategory, 100.00);
        `);
      return { productId: Number(productId), vectorDimension: vector.length, indexed: true, vectorStore: 'sql-server' };
    }
    const headers = {
      'Content-Type': 'application/json',
      ...(qdrant.apiKey ? { 'api-key': qdrant.apiKey } : {})
    };
    await fetchJson(`${qdrant.url}/collections/${encodeURIComponent(qdrant.collection)}/points`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        points: [{
          id: Number(productId),
          vector,
          payload: { product_id: Number(productId), image_url: imageUrl || null, category_slug: categorySlug || null, name: name || null }
        }]
      })
    });
    return { productId: Number(productId), vectorDimension: vector.length, indexed: true };
  }

  static resolveLocalImage(imageUrl) {
    const cleanImageUrl = String(imageUrl || '').split('?')[0].split('#')[0];
    if (!cleanImageUrl || /^https?:\/\//i.test(cleanImageUrl)) return null;
    const projectRoot = path.resolve(__dirname, '../../../..');
    const normalized = cleanImageUrl.replace(/^\/+/, '');
    const candidate = normalized.startsWith('uploads/')
      ? path.join(projectRoot, 'backend', normalized)
      : path.join(projectRoot, 'frontend', normalized);
    const resolved = path.resolve(candidate);
    const allowedRoots = [
      path.resolve(path.join(projectRoot, 'frontend')),
      path.resolve(path.join(projectRoot, 'backend', 'uploads'))
    ];
    if (!allowedRoots.some(root => resolved === root || resolved.startsWith(`${root}${path.sep}`))) return null;
    return fs.existsSync(resolved) ? resolved : null;
  }

  static imageDataFromFile(filePath) {
    const extension = path.extname(filePath).toLowerCase();
    const mime = extension === '.png' ? 'image/png' : extension === '.webp' ? 'image/webp' : 'image/jpeg';
    return `data:${mime};base64,${fs.readFileSync(filePath).toString('base64')}`;
  }

  static async indexCatalog({ limit = 1000 } = {}) {
    const config = getQdrantConfig();
    if (!config && !isSqlBridgeEnabled()) throw Object.assign(new Error('Chưa cấu hình QDRANT_URL hoặc VISUAL_SEARCH_SQL_BRIDGE=true.'), { statusCode: 503 });
    const sources = await query(`
      SELECT TOP (@limit)
        p.id, p.name, c.slug AS category_slug, img.image_url
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      OUTER APPLY (
        SELECT TOP 1 image_url
        FROM product_images
        WHERE product_id = p.id
        ORDER BY is_thumbnail DESC, id ASC
      ) img
      WHERE p.is_active = 1
      ORDER BY p.id ASC
    `, { limit: Math.min(Math.max(Number(limit) || 1000, 1), 5000) });
    const summary = { total: sources.recordset.length, indexed: 0, skipped: 0, failed: 0, errors: [] };
    const indexOne = async source => {
      const filePath = this.resolveLocalImage(source.image_url);
      if (!filePath) {
        summary.skipped += 1;
        summary.errors.push({ productId: source.id, reason: 'IMAGE_FILE_NOT_FOUND', imageUrl: source.image_url || null });
        return;
      }
      try {
        await this.indexProduct({
          productId: source.id,
          imageData: this.imageDataFromFile(filePath),
          imageUrl: source.image_url,
          categorySlug: source.category_slug,
          name: source.name
        });
        summary.indexed += 1;
        console.log(`[VisualSearch] Indexed ${summary.indexed}/${summary.total}: product ${source.id}`);
      } catch (error) {
        summary.failed += 1;
        summary.errors.push({ productId: source.id, reason: error.message });
        console.warn(`[VisualSearch] Failed product ${source.id}: ${error.message}`);
      }
    };
    const concurrency = Math.min(Math.max(Number(process.env.VISUAL_SEARCH_INDEX_CONCURRENCY || 3), 1), 4);
    let cursor = 0;
    const workers = Array.from({ length: concurrency }, async () => {
      while (cursor < sources.recordset.length) {
        const source = sources.recordset[cursor++];
        await indexOne(source);
      }
    });
    await Promise.all(workers);
    return summary;
  }
}

module.exports = VisualSearchService;
