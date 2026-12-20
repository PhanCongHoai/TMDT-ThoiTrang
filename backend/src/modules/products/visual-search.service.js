const { query, sql, poolPromise } = require('../../config/db');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ProductImage = require('./product-image');

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
// Below this score the nearest vector is treated as an unrelated product.
// The value remains configurable through VISUAL_SEARCH_MIN_SCORE.
const DEFAULT_MIN_SIMILARITY = 0.65;
const DEFAULT_CATEGORY_MIN_CONFIDENCE = 0.65;
const VISUAL_CACHE_LIMIT = 256;
const VISUAL_CACHE_TTL_MS = 15 * 60 * 1000;
const visualCache = new Map();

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

function parseSearchImage(imageData) {
  const parsed = ProductImage.parseImage(imageData);
  if (!parsed) throw Object.assign(new Error('Thiếu dữ liệu hình ảnh.'), { statusCode: 400 });
  return parsed;
}

function imageHash(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function getMinSimilarity() {
  const configured = Number(process.env.VISUAL_SEARCH_MIN_SCORE);
  return Number.isFinite(configured) && configured >= -1 && configured <= 1
    ? configured
    : DEFAULT_MIN_SIMILARITY;
}

function getEmbeddingIdentity(config = getEmbeddingConfig()) {
  if (!config) return { modelName: 'unconfigured', modelVersion: 'none' };
  if (config.provider === 'gemini') {
    return {
      modelName: 'gemini-image-embedding',
      modelVersion: config.model || 'gemini-embedding-2'
    };
  }
  return {
    modelName: 'custom-image-embedding',
    modelVersion: String(process.env.IMAGE_EMBEDDING_MODEL_VERSION || 'v1').trim()
  };
}

function normalizeScore(value) {
  const score = Number(value);
  return Number.isFinite(score) ? score : null;
}

function getCache(key) {
  const entry = visualCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    visualCache.delete(key);
    return null;
  }
  return entry.value;
}

function setCache(key, value) {
  visualCache.set(key, { value, expiresAt: Date.now() + VISUAL_CACHE_TTL_MS });
  while (visualCache.size > VISUAL_CACHE_LIMIT) {
    visualCache.delete(visualCache.keys().next().value);
  }
  return value;
}

function categoryGateEnabled() {
  return String(process.env.VISUAL_SEARCH_CATEGORY_GATE || 'true').toLowerCase() !== 'false';
}

function categoryMinConfidence() {
  const configured = Number(process.env.VISUAL_SEARCH_CATEGORY_MIN_CONFIDENCE);
  return Number.isFinite(configured) && configured >= 0 && configured <= 1
    ? configured
    : DEFAULT_CATEGORY_MIN_CONFIDENCE;
}

function normalizeCategorySlug(value) {
  const clean = String(value || '').trim().toLowerCase();
  return clean && clean !== 'all' ? clean : null;
}

function normalizeCategoryText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseJsonObject(text) {
  const raw = String(text || '').replace(/```json|```/gi, '').trim();
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try { return JSON.parse(match[0]); } catch (_) { return null; }
}

class VisualSearchService {
  static getStatus() {
    const embeddingConfig = getEmbeddingConfig();
    return {
      embeddingConfigured: Boolean(embeddingConfig),
      vectorStoreConfigured: Boolean(getQdrantConfig()),
      provider: embeddingConfig ? embeddingConfig.provider : 'ai-vision-fallback',
      vectorStore: getQdrantConfig() ? 'qdrant' : (isSqlBridgeEnabled() ? 'sql-server' : 'sql-fallback'),
      minSimilarity: getMinSimilarity(),
      multiImageIndexing: true
    };
  }

  static async createEmbedding(imageData) {
    const config = getEmbeddingConfig();
    if (!config) return null;
    const parsedImage = parseSearchImage(imageData);
    const embeddingIdentity = getEmbeddingIdentity(config);
    const embeddingCacheKey = `embedding:${embeddingIdentity.modelName}:${embeddingIdentity.modelVersion}:${imageHash(parsedImage.bytes)}`;
    const cachedVector = getCache(embeddingCacheKey);
    if (cachedVector) return cachedVector.slice();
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
      setCache(embeddingCacheKey, vector);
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
    setCache(embeddingCacheKey, vector);
    return vector;
  }

  static async queryQdrant(vector, limit, categorySlug = null) {
    const config = getQdrantConfig();
    if (!config) return [];
    const headers = {
      'Content-Type': 'application/json',
      ...(config.apiKey ? { 'api-key': config.apiKey } : {})
    };
    const base = `${config.url}/collections/${encodeURIComponent(config.collection)}`;
    const filter = categorySlug
      ? { must: [{ key: 'category_slug', match: { value: categorySlug } }] }
      : undefined;
    const body = { query: vector, limit, with_payload: true, with_vector: false, ...(filter ? { filter } : {}) };
    try {
      const response = await fetchJson(`${base}/points/query`, { method: 'POST', headers, body: JSON.stringify(body) });
      return Array.isArray(response?.result?.points) ? response.result.points : [];
    } catch (queryError) {
      // Hỗ trợ Qdrant bản cũ còn dùng /points/search.
      const response = await fetchJson(`${base}/points/search`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ vector, limit, with_payload: true, with_vector: false, ...(filter ? { filter } : {}) })
      });
      return Array.isArray(response?.result) ? response.result : [];
    }
  }

  static async querySqlEmbeddings(vector, limit, categorySlug = null) {
    // Dùng được như cầu nối khi chưa dựng Qdrant. Vector phải cùng số chiều với dữ liệu trong SQL.
    const categoryClause = categorySlug ? 'AND c.slug = @categorySlug' : '';
    const params = { candidateLimit: 5000 };
    if (categorySlug) params.categorySlug = categorySlug;
    const result = await query(`
      SELECT TOP (@candidateLimit)
        e.id, e.product_id, e.product_image_id, e.image_url, e.feature_vector_json,
        e.detected_category, e.confidence_score, e.model_name, e.model_version,
        c.slug AS category_slug
      FROM ai_image_embeddings e
      INNER JOIN products p ON p.id = e.product_id AND p.is_active = 1
      INNER JOIN categories c ON c.id = p.category_id AND COALESCE(c.is_active, 1) = 1
      WHERE e.feature_vector_json IS NOT NULL
        AND (e.index_status IS NULL OR e.index_status = 'READY')
        ${categoryClause}
      ORDER BY e.indexed_at DESC, e.id DESC
    `, params);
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
      scored.push({
        id: row.id,
        score,
        payload: {
          product_id: row.product_id,
          product_image_id: row.product_image_id,
          image_url: row.image_url,
          category_slug: row.category_slug,
          model_name: row.model_name,
          model_version: row.model_version
        }
      });
    }
    return scored.sort((a, b) => b.score - a.score).slice(0, limit);
  }

  static async search({ imageData, category = null, limit = 24 } = {}) {
    if (!imageData) throw Object.assign(new Error('Thiếu dữ liệu hình ảnh.'), { statusCode: 400 });
    if (imageDataSize(imageData) > MAX_IMAGE_BYTES) {
      throw Object.assign(new Error('Ảnh tìm kiếm không được vượt quá 2 MB.'), { statusCode: 400 });
    }
    const parsedImage = parseSearchImage(imageData);
    const categoryGate = await this.resolveCategoryGate(imageData, category);
    if (!categoryGate.ok) {
      return {
        mode: categoryGate.mode || 'CATEGORY_UNAVAILABLE',
        productIds: [],
        matches: [],
        points: [],
        vector: null,
        imageHash: imageHash(parsedImage.bytes),
        detectedCategory: categoryGate.categorySlug || null,
        detectedCategoryName: categoryGate.categoryName || null,
        categoryConfidence: categoryGate.categoryConfidence ?? null,
        categoryThreshold: categoryGate.categoryThreshold ?? categoryMinConfidence(),
        categoryModel: categoryGate.categoryModel || null,
        categoryFilter: categoryGate.requestedCategory || null,
        error: categoryGate.error || null
      };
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
        points = await this.queryQdrant(vector, candidateLimit, categoryGate.categorySlug);
      } catch (error) {
        console.warn('[VisualSearch] Qdrant unavailable, trying SQL vector bridge:', error.message);
      }
    }
    if (!points.length) {
      try {
        points = await this.querySqlEmbeddings(vector, candidateLimit, categoryGate.categorySlug);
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

  static async getActiveCategories() {
    const result = await query(`
      SELECT id, name, slug
      FROM categories
      WHERE COALESCE(is_active, 1) = 1
      ORDER BY id ASC
    `);
    return (result.recordset || [])
      .map(row => ({ id: Number(row.id), name: String(row.name || '').trim(), slug: normalizeCategorySlug(row.slug) }))
      .filter(row => row.slug && row.name);
  }

  static async classifyImageCategory(imageData, categories) {
    const parsedImage = parseSearchImage(imageData);
    const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return { ok: false, mode: 'CATEGORY_UNAVAILABLE', error: 'Chưa cấu hình GEMINI_API_KEY để xác định danh mục ảnh.' };
    }
    if (!categories.length) {
      return { ok: false, mode: 'CATEGORY_UNAVAILABLE', error: 'Chưa có danh mục hoạt động để đối chiếu ảnh.' };
    }

    const modelCandidates = [...new Set([
      String(process.env.VISUAL_SEARCH_CATEGORY_MODEL || '').trim(),
      String(process.env.GEMINI_MODEL || '').trim(),
      'gemini-flash-latest',
      'gemini-2.5-flash'
    ].filter(Boolean))];
    const categorySignature = categories.map(item => `${item.slug}:${item.name}`).join('|');
    const hash = imageHash(parsedImage.bytes);
    const cacheKey = `category:${modelCandidates[0]}:${hash}:${crypto.createHash('sha1').update(categorySignature).digest('hex')}`;
    const cached = getCache(cacheKey);
    if (cached) return { ...cached, cached: true };

    const allowedCategories = categories.map(item => `${item.slug} = ${item.name}`).join('\n');
    const prompt = [
      'Bạn là bộ phân loại ảnh sản phẩm thời trang.',
      'Hãy chọn đúng MỘT category_slug trong danh sách cho ảnh được gửi.',
      'Chỉ chọn theo sản phẩm chính trong ảnh, không chọn theo nền, người mẫu hoặc phụ kiện phụ.',
      'Nếu ảnh không thể xác định rõ một danh mục, trả confidence thấp.',
      `Danh sách danh mục hợp lệ:\n${allowedCategories}`,
      'Trả về DUY NHẤT JSON hợp lệ theo mẫu: {"category_slug":"...","confidence":0.0,"reason":"..."}.',
      'confidence là số từ 0 đến 1.'
    ].join('\n');
    let lastError = null;
    for (const model of modelCandidates) {
      try {
        const response = await fetchJson(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{
                role: 'user',
                parts: [
                  { text: prompt },
                  {
                    inlineData: {
                      mimeType: parsedImage.extension === 'jpg' ? 'image/jpeg' : `image/${parsedImage.extension}`,
                      data: parsedImage.bytes.toString('base64')
                    }
                  }
                ]
              }],
              generationConfig: { temperature: 0, maxOutputTokens: 160 }
            })
          },
          14000
        );
        const text = response?.candidates?.[0]?.content?.parts?.map(part => part.text).filter(Boolean).join('\n');
        const parsed = parseJsonObject(text);
        const predictedSlug = normalizeCategorySlug(parsed?.category_slug || parsed?.category || parsed?.slug);
        const predicted = categories.find(item => item.slug === predictedSlug)
          || categories.find(item => normalizeCategoryText(item.name) === normalizeCategoryText(parsed?.category_name || parsed?.category));
        let confidence = Number(parsed?.confidence);
        if (confidence > 1 && confidence <= 100) confidence /= 100;
        if (!predicted || !Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
          lastError = new Error('Bộ phân loại ảnh trả về danh mục hoặc confidence không hợp lệ.');
          continue;
        }
        const result = {
          ok: true,
          categorySlug: predicted.slug,
          categoryName: predicted.name,
          confidence,
          model,
          cached: false
        };
        return setCache(cacheKey, result);
      } catch (error) {
        lastError = error;
      }
    }
    return {
      ok: false,
      mode: 'CATEGORY_UNAVAILABLE',
      error: lastError?.message || 'Không thể xác định danh mục của ảnh.'
    };
  }

  static async resolveCategoryGate(imageData, requestedCategory = null) {
    const requestedSlug = normalizeCategorySlug(requestedCategory);
    if (!categoryGateEnabled()) {
      return { ok: true, enabled: false, requestedCategory: requestedSlug, categorySlug: null, confidence: null };
    }
    const categories = await this.getActiveCategories();
    const classification = await this.classifyImageCategory(imageData, categories);
    if (!classification.ok) return { ...classification, enabled: true, requestedCategory: requestedSlug };
    const threshold = categoryMinConfidence();
    if (classification.confidence < threshold) {
      return {
        ok: false,
        mode: 'CATEGORY_LOW_CONFIDENCE',
        error: 'Ảnh chưa đủ rõ để xác định danh mục sản phẩm.',
        enabled: true,
        requestedCategory: requestedSlug,
        categorySlug: classification.categorySlug,
        categoryName: classification.categoryName,
        categoryConfidence: classification.confidence,
        categoryThreshold: threshold
      };
    }
    if (requestedSlug && requestedSlug !== classification.categorySlug) {
      return {
        ok: false,
        mode: 'CATEGORY_FILTER_MISMATCH',
        error: 'Danh mục đang chọn không cùng loại với sản phẩm trong ảnh.',
        enabled: true,
        requestedCategory: requestedSlug,
        categorySlug: classification.categorySlug,
        categoryName: classification.categoryName,
        categoryConfidence: classification.confidence,
        categoryThreshold: threshold
      };
    }
    return {
      ok: true,
      enabled: true,
      requestedCategory: requestedSlug,
      categorySlug: classification.categorySlug,
      categoryName: classification.categoryName,
      categoryConfidence: classification.confidence,
      categoryThreshold: threshold,
      categoryModel: classification.model,
      cached: classification.cached
    };
  }

  /* Hardened multi-image implementation. Kept at the end of the class so old
     callers continue to work while the database migration is rolled out. */
  static async search({ imageData, category = null, limit = 24 } = {}) {
    const parsedImage = parseSearchImage(imageData);
    if (imageDataSize(imageData) > MAX_IMAGE_BYTES) {
      throw Object.assign(new Error('Ảnh tìm kiếm không được vượt quá 2 MB.'), { statusCode: 400 });
    }
    const categoryGate = await this.resolveCategoryGate(imageData, category);
    if (!categoryGate.ok) {
      return {
        mode: categoryGate.mode || 'CATEGORY_UNAVAILABLE',
        productIds: [],
        matches: [],
        points: [],
        vector: null,
        imageHash: imageHash(parsedImage.bytes),
        detectedCategory: categoryGate.categorySlug || null,
        detectedCategoryName: categoryGate.categoryName || null,
        categoryConfidence: categoryGate.categoryConfidence ?? null,
        categoryThreshold: categoryGate.categoryThreshold ?? categoryMinConfidence(),
        categoryModel: categoryGate.categoryModel || null,
        categoryFilter: categoryGate.requestedCategory || null,
        error: categoryGate.error || null
      };
    }
    let vector;
    try {
      vector = await this.createEmbedding(imageData);
    } catch (error) {
      console.warn('[VisualSearch] Embedding service unavailable:', error.message);
      return {
        mode: 'VECTOR_UNAVAILABLE',
        productIds: [],
        matches: [],
        vector: null,
        error: error.message,
        imageHash: imageHash(parsedImage.bytes),
        detectedCategory: categoryGate.categorySlug || null,
        detectedCategoryName: categoryGate.categoryName || null,
        categoryConfidence: categoryGate.categoryConfidence ?? null,
        categoryThreshold: categoryGate.categoryThreshold ?? null,
        categoryModel: categoryGate.categoryModel || null
      };
    }
    if (!vector) return {
      mode: 'AI_FALLBACK', productIds: [], matches: [], vector: null,
      detectedCategory: categoryGate.categorySlug || null,
      detectedCategoryName: categoryGate.categoryName || null,
      categoryConfidence: categoryGate.categoryConfidence ?? null,
      categoryThreshold: categoryGate.categoryThreshold ?? null
    };

    const requestedLimit = Math.min(Math.max(Number(limit) || 24, 1), 100);
    const candidateLimit = Math.min(requestedLimit * 10, 100);
    let points = [];
    const qdrant = getQdrantConfig();
    if (qdrant) {
      try {
        points = await this.queryQdrant(vector, candidateLimit, categoryGate.categorySlug);
      } catch (error) {
        console.warn('[VisualSearch] Qdrant unavailable, using SQL vector bridge:', error.message);
      }
    }
    if (!points.length) {
      try {
        points = await this.querySqlEmbeddings(vector, candidateLimit, categoryGate.categorySlug);
      } catch (error) {
        console.warn('[VisualSearch] SQL vector bridge unavailable:', error.message);
      }
    }

    if (categoryGate.categorySlug) {
      points = points.filter(point => normalizeCategorySlug(point?.payload?.category_slug || point?.payload?.categorySlug) === categoryGate.categorySlug);
    }
    const minSimilarity = getMinSimilarity();
    const matchesByProduct = new Map();
    for (const point of points) {
      const productId = Number(point?.payload?.product_id ?? point?.payload?.productId);
      const score = normalizeScore(point?.score);
      if (!Number.isInteger(productId) || productId <= 0 || score === null || score < minSimilarity) continue;
      const current = matchesByProduct.get(productId);
      if (!current || score > current.score) {
        matchesByProduct.set(productId, {
          productId,
          score,
          productImageId: Number(point?.payload?.product_image_id ?? point?.payload?.productImageId) || null,
          imageUrl: point?.payload?.image_url || null
        });
      }
    }
    const matches = [...matchesByProduct.values()].sort((a, b) => b.score - a.score).slice(0, requestedLimit);
    return {
      mode: matches.length ? 'VECTOR' : (points.length ? 'VECTOR_LOW_CONFIDENCE' : 'VECTOR_EMPTY'),
      productIds: matches.map(match => match.productId),
      matches,
      vectorDimension: vector.length,
      points,
      minSimilarity,
      imageHash: imageHash(parsedImage.bytes),
      detectedCategory: categoryGate.categorySlug || null,
      detectedCategoryName: categoryGate.categoryName || null,
      categoryConfidence: categoryGate.categoryConfidence ?? null,
      categoryThreshold: categoryGate.categoryThreshold ?? null,
      categoryModel: categoryGate.categoryModel || null,
      categoryFilter: categoryGate.requestedCategory || null,
      categoryCached: Boolean(categoryGate.cached)
    };
  }

  static async indexProduct({ productId, productImageId = null, imageData, imageUrl, categorySlug = null, name = null } = {}) {
    const qdrant = getQdrantConfig();
    if (!qdrant && !isSqlBridgeEnabled()) throw Object.assign(new Error('Chưa cấu hình QDRANT_URL hoặc VISUAL_SEARCH_SQL_BRIDGE=true.'), { statusCode: 503 });
    if (!productId || !imageData) throw Object.assign(new Error('productId và imageData là bắt buộc.'), { statusCode: 400 });
    const parsedImage = parseSearchImage(imageData);
    const normalizedImageId = Number.isInteger(Number(productImageId)) && Number(productImageId) > 0 ? Number(productImageId) : null;
    const hash = imageHash(parsedImage.bytes);
    const identity = getEmbeddingIdentity();
    const vector = await this.createEmbedding(imageData);
    if (!vector) throw Object.assign(new Error('Chưa cấu hình dịch vụ Image Embedding.'), { statusCode: 503 });

    if (!qdrant) {
      const pool = await poolPromise;
      await pool.request()
        .input('productId', sql.Int, Number(productId))
        .input('productImageId', sql.Int, normalizedImageId)
        .input('imageUrl', sql.NVarChar(sql.MAX), imageUrl || '')
        .input('featureVectorJson', sql.NVarChar(sql.MAX), JSON.stringify(vector))
        .input('detectedCategory', sql.NVarChar(100), categorySlug || name || '')
        .input('modelName', sql.NVarChar(100), identity.modelName)
        .input('modelVersion', sql.NVarChar(100), identity.modelVersion)
        .input('imageHash', sql.Char(64), hash)
        .input('embeddingDimension', sql.Int, vector.length)
        .query(`
          DELETE FROM ai_image_embeddings
          WHERE product_id = @productId
            AND ((@productImageId IS NOT NULL AND product_image_id = @productImageId)
              OR (@productImageId IS NULL AND image_url = @imageUrl));
          INSERT INTO ai_image_embeddings
            (product_id, product_image_id, image_url, feature_vector_json, detected_category,
             confidence_score, model_name, model_version, image_hash, embedding_dimension,
             index_status, last_error)
          VALUES
            (@productId, @productImageId, @imageUrl, @featureVectorJson, @detectedCategory,
             100.00, @modelName, @modelVersion, @imageHash, @embeddingDimension, 'READY', NULL);
        `);
      return { productId: Number(productId), productImageId: normalizedImageId, vectorDimension: vector.length, indexed: true, vectorStore: 'sql-server', model: identity };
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
          id: Number(normalizedImageId || productId),
          vector,
          payload: {
            product_id: Number(productId),
            product_image_id: normalizedImageId,
            image_url: imageUrl || null,
            category_slug: categorySlug || null,
            name: name || null,
            model_name: identity.modelName,
            model_version: identity.modelVersion,
            image_hash: hash
          }
        }]
      })
    });
    return { productId: Number(productId), productImageId: normalizedImageId, vectorDimension: vector.length, indexed: true, vectorStore: 'qdrant', model: identity };
  }

  static async syncProduct(productId) {
    const result = await query(`
      SELECT p.id, p.name, c.slug AS category_slug, pi.id AS product_image_id, pi.image_url
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      LEFT JOIN product_images pi ON pi.product_id = p.id
      WHERE p.id = @productId AND p.is_active = 1
      ORDER BY pi.is_thumbnail DESC, pi.id ASC
    `, { productId: Number(productId) });
    const sources = (result.recordset || []).filter(row => row.image_url);
    if (!sources.length) {
      await query('DELETE FROM ai_image_embeddings WHERE product_id = @productId', { productId: Number(productId) });
      return { productId: Number(productId), total: 0, indexed: 0, skipped: 0, failed: 0 };
    }
    const summary = { productId: Number(productId), total: sources.length, indexed: 0, skipped: 0, failed: 0, errors: [] };
    for (const source of sources) {
      const filePath = this.resolveLocalImage(source.image_url);
      if (!filePath) {
        summary.skipped += 1;
        summary.errors.push({ productImageId: source.product_image_id, reason: 'IMAGE_FILE_NOT_FOUND' });
        continue;
      }
      try {
        await this.indexProduct({
          productId: source.id,
          productImageId: source.product_image_id,
          imageData: this.imageDataFromFile(filePath),
          imageUrl: source.image_url,
          categorySlug: source.category_slug,
          name: source.name
        });
        summary.indexed += 1;
      } catch (error) {
        summary.failed += 1;
        summary.errors.push({ productImageId: source.product_image_id, reason: error.message });
      }
    }
    const imageIds = sources.map(source => Number(source.product_image_id)).filter(Number.isInteger);
    if (imageIds.length) {
      const placeholders = imageIds.map((_, index) => `@imageId${index}`);
      const params = { productId: Number(productId) };
      imageIds.forEach((id, index) => { params[`imageId${index}`] = id; });
      await query(`DELETE FROM ai_image_embeddings WHERE product_id = @productId AND (product_image_id IS NULL OR product_image_id NOT IN (${placeholders.join(', ')}))`, params);
    }
    return summary;
  }

  static async indexCatalog({ limit = 1000 } = {}) {
    const config = getQdrantConfig();
    if (!config && !isSqlBridgeEnabled()) throw Object.assign(new Error('Chưa cấu hình QDRANT_URL hoặc VISUAL_SEARCH_SQL_BRIDGE=true.'), { statusCode: 503 });
    const sources = await query(`
      SELECT TOP (@limit)
        p.id, p.name, c.slug AS category_slug, pi.id AS product_image_id, pi.image_url
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      LEFT JOIN product_images pi ON pi.product_id = p.id
      WHERE p.is_active = 1
      ORDER BY p.id ASC, pi.is_thumbnail DESC, pi.id ASC
    `, { limit: Math.min(Math.max(Number(limit) || 1000, 1), 5000) });
    const summary = { total: sources.recordset.length, indexed: 0, skipped: 0, failed: 0, errors: [] };
    const concurrency = Math.min(Math.max(Number(process.env.VISUAL_SEARCH_INDEX_CONCURRENCY || 2), 1), 4);
    let cursor = 0;
    const indexOne = async source => {
      if (!source.image_url || !source.product_image_id) {
        summary.skipped += 1;
        summary.errors.push({ productId: source.id, reason: 'IMAGE_NOT_FOUND' });
        return;
      }
      const filePath = this.resolveLocalImage(source.image_url);
      if (!filePath) {
        summary.skipped += 1;
        summary.errors.push({ productId: source.id, reason: 'IMAGE_FILE_NOT_FOUND', imageUrl: source.image_url });
        return;
      }
      try {
        await this.indexProduct({
          productId: source.id,
          productImageId: source.product_image_id,
          imageData: this.imageDataFromFile(filePath),
          imageUrl: source.image_url,
          categorySlug: source.category_slug,
          name: source.name
        });
        summary.indexed += 1;
      } catch (error) {
        summary.failed += 1;
        summary.errors.push({ productId: source.id, productImageId: source.product_image_id, reason: error.message });
      }
    };
    const workers = Array.from({ length: concurrency }, async () => {
      while (cursor < sources.recordset.length) await indexOne(sources.recordset[cursor++]);
    });
    await Promise.all(workers);
    return summary;
  }
}

module.exports = VisualSearchService;
