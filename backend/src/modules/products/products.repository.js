const { query, sql, poolPromise } = require('../../config/db');
const { productBadgeJoin } = require('./product-badges');
const { generateSlug } = require('../../utils/slug');
const { parsePagination, buildPaginationMeta } = require('../../utils/pagination');
const InventoryUnitsRepository = require('../inventory/inventory-units.repository');
const sizeGroupSql = `CASE
  WHEN c.slug = 'giay-phu-kien' AND TRY_CONVERT(int, v.size) BETWEEN 30 AND 55 THEN 'shoe'
  WHEN c.slug IN ('vest-blazer', 'vay-dam', 'ao-khoac') THEN 'apparel'
  ELSE 'other' END`;

class ProductRepository {
  static async findCatalogVariantOptions(category) {
    let sqlQuery = `
      SELECT DISTINCT v.size, v.color, p.material, p.fit, ${sizeGroupSql} AS size_group
      FROM product_variants v
      JOIN products p ON p.id = v.product_id
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.is_active = 1 AND v.stock_quantity > 0
    `;
    const params = {};
    if (category && category !== 'all') {
      sqlQuery += ` AND c.slug = @category`;
      params.category = category;
    }
    sqlQuery += ` ORDER BY v.size, v.color`;
    const result = await query(sqlQuery, params);
    return result.recordset;
  }

  static async findMaxAvailablePrice() {
    const result = await query(`
      SELECT MAX(price.product_price) AS max_price FROM products p
      OUTER APPLY (
        SELECT MIN(pv.variant_price) AS product_price
        FROM product_variants pv
        WHERE pv.product_id = p.id
      ) price
      WHERE p.is_active = 1 AND EXISTS (
        SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.stock_quantity > 0
      )
    `);
    return Number(result.recordset[0].max_price || 0);
  }

  static _buildFindAllParts({ category, search, searchTerms = [], tag, size, sizeGroup, color, material, fit, minPrice, maxPrice, sort, productIds = [], includeOutOfStock = false, includeInactive = false } = {}) {
    let fromAndWhere = `
      FROM products p
      ${productBadgeJoin}
      OUTER APPLY (SELECT SUM(pv.stock_quantity) AS stock_quantity FROM product_variants pv WHERE pv.product_id=p.id) stock
      OUTER APPLY (SELECT MIN(pv.variant_price) AS product_price FROM product_variants pv WHERE pv.product_id=p.id) price
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN (
        SELECT product_id, image_url, ROW_NUMBER() OVER(PARTITION BY product_id ORDER BY is_thumbnail DESC, id ASC) AS rn
        FROM product_images
      ) img ON p.id = img.product_id AND img.rn = 1
      LEFT JOIN product_reviews r ON p.id = r.product_id
      WHERE ${includeInactive ? '1 = 1' : 'p.is_active = 1'}
        AND COALESCE(c.is_active, 1) = 1
    `;

    const params = {};
    if (!includeOutOfStock) fromAndWhere += ' AND COALESCE(stock.stock_quantity, 0) > 0';
    if (category && category !== 'all') {
      fromAndWhere += ` AND c.slug = @category`;
      params.category = category;
    }
    if (Array.isArray(productIds) && productIds.length) {
      const validIds = [...new Set(productIds.map(Number).filter(id => Number.isInteger(id) && id > 0))];
      if (validIds.length) {
        const placeholders = validIds.map((id, index) => `@productId${index}`);
        fromAndWhere += ` AND p.id IN (${placeholders.join(', ')})`;
        validIds.forEach((id, index) => { params[`productId${index}`] = id; });
      }
    }
    const searchableClause = parameter => `(
      p.name LIKE @${parameter}
      OR p.slug LIKE @${parameter}
      OR p.description LIKE @${parameter}
      OR p.material LIKE @${parameter}
      OR p.fit LIKE @${parameter}
      OR p.lining LIKE @${parameter}
      OR p.hardware LIKE @${parameter}
      OR p.origin LIKE @${parameter}
      OR c.name LIKE @${parameter}
      OR p.tag LIKE @${parameter}
      OR EXISTS (
        SELECT 1
        FROM product_variants search_variant
        WHERE search_variant.product_id = p.id
          AND (
            search_variant.color LIKE @${parameter}
            OR search_variant.size LIKE @${parameter}
          )
      )
    )`;
    if (Array.isArray(searchTerms) && searchTerms.length) {
      searchTerms.forEach((term, index) => {
        const parameter = `searchTerm${index}`;
        fromAndWhere += ` AND ${searchableClause(parameter)}`;
        params[parameter] = `%${String(term).trim()}%`;
      });
    } else if (search) {
      fromAndWhere += ` AND ${searchableClause('search')}`;
      params.search = `%${search}%`;
    }
    if (size || color) {
      fromAndWhere += `
        AND EXISTS (
          SELECT 1 FROM product_variants v
          WHERE v.product_id = p.id AND v.stock_quantity > 0
          ${size ? 'AND v.size = @size' : ''}
          ${size && sizeGroup ? `AND (${sizeGroupSql}) = @sizeGroup` : ''}
          ${color ? 'AND (v.color = @color OR v.color LIKE @colorPattern)' : ''}
        )
      `;
      if (size) params.size = size;
      if (size && sizeGroup) params.sizeGroup = sizeGroup;
      if (color) {
        params.color = color;
        params.colorPattern = `%${color}%`;
      }
    }
    if (material) {
      fromAndWhere += ` AND p.material LIKE @material`;
      params.material = `%${material}%`;
    }
    if (fit) {
      fromAndWhere += ` AND p.fit LIKE @fit`;
      params.fit = `%${fit}%`;
    }
    if (minPrice !== undefined && minPrice !== '') {
      fromAndWhere += ` AND price.product_price >= @minPrice`;
      params.minPrice = Number(minPrice);
    }
    if (maxPrice !== undefined && maxPrice !== '') {
      fromAndWhere += ` AND price.product_price <= @maxPrice`;
      params.maxPrice = Number(maxPrice);
    }
    if (tag) {
      fromAndWhere += ` AND badge.tag = @tag`;
      params.tag = tag;
    }

    const selectColumns = `
      SELECT 
        p.id, 
        p.is_active,
        p.name, 
        p.slug, 
        p.description, 
        COALESCE(price.product_price, 0) AS price,
        badge.tag,
        p.material,
        p.fit,
        p.lining,
        p.hardware,
        p.origin,
        COALESCE(stock.stock_quantity, 0) AS stock_quantity,
        c.name AS category, 
        p.category_id,
        c.slug AS catSlug,
        COALESCE(img.image_url, 'assets/card_1.jpg') AS img,
        COALESCE(AVG(CAST(r.rating AS FLOAT)), 5.0) AS rating,
        COUNT(r.id) AS reviewCount
    `;

    const groupBy = `
      GROUP BY 
        p.id, p.is_active, p.name, p.slug, p.description, price.product_price, badge.tag,
        p.material, p.fit, p.lining, p.hardware, p.origin, 
        c.name, p.category_id, c.slug, img.image_url, stock.stock_quantity
    `;

    let orderBy = ` ORDER BY p.id ASC`;
    if (sort === 'price-asc') {
      orderBy = ` ORDER BY price.product_price ASC, p.id ASC`;
    } else if (sort === 'price-desc') {
      orderBy = ` ORDER BY price.product_price DESC, p.id ASC`;
    } else if (sort === 'newest') {
      orderBy = ` ORDER BY p.id DESC`;
    }

    return { selectColumns, fromAndWhere, groupBy, orderBy, params };
  }

  static async findAll(filters = {}) {
    const { selectColumns, fromAndWhere, groupBy, orderBy, params } = this._buildFindAllParts(filters);
    const result = await query(`${selectColumns} ${fromAndWhere} ${groupBy} ${orderBy}`, params);
    return result.recordset;
  }

  static async findAllByIds(productIds = [], filters = {}) {
    const ids = [...new Set(productIds.map(Number).filter(id => Number.isInteger(id) && id > 0))];
    if (!ids.length) return [];
    return this.findAll({ ...filters, productIds: ids });
  }

  static async findPaginated(filters = {}) {
    const { page, limit, offset } = parsePagination(filters, 10, 100);
    const { selectColumns, fromAndWhere, groupBy, orderBy, params } = this._buildFindAllParts(filters);

    // Tránh join product_images & product_reviews khi chỉ đếm số sản phẩm khớp bộ lọc
    let countJoins = `
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
    `;
    if (filters.tag) countJoins += `\n      ${productBadgeJoin}`;
    if (filters.minPrice !== undefined && filters.minPrice !== '' || filters.maxPrice !== undefined && filters.maxPrice !== '') {
      countJoins += `\n      OUTER APPLY (SELECT MIN(pv.variant_price) AS product_price FROM product_variants pv WHERE pv.product_id=p.id) price`;
    }
    if (!filters.includeOutOfStock) {
      countJoins += `\n      OUTER APPLY (SELECT SUM(pv.stock_quantity) AS stock_quantity FROM product_variants pv WHERE pv.product_id=p.id) stock`;
    }
    // productBadgeJoin cũng có mệnh đề WHERE riêng; phải lấy đúng WHERE chính
    // của truy vấn sản phẩm, nếu không SQL Server sẽ nhận phần JOIN dang dở.
    const whereMarker = filters.includeInactive ? 'WHERE 1 = 1' : 'WHERE p.is_active = 1';
    const whereClause = fromAndWhere.slice(fromAndWhere.indexOf(whereMarker));
    const countRes = await query(`SELECT COUNT(*) AS total ${countJoins} ${whereClause}`, params);
    const total = Number(countRes.recordset[0]?.total || 0);

    const dataRes = await query(
      `${selectColumns} ${fromAndWhere} ${groupBy} ${orderBy} OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`,
      { ...params, offset, limit }
    );

    return {
      items: dataRes.recordset,
      pagination: buildPaginationMeta(total, page, limit)
    };
  }

  static async findById(id, { includeOutOfStock = false, includeInactive = false } = {}) {
    const stockCondition = includeOutOfStock
      ? ''
      : `AND COALESCE((SELECT SUM(pv.stock_quantity) FROM product_variants pv WHERE pv.product_id=p.id),0) > 0`;
    const prodResult = await query(`
      SELECT p.*, COALESCE(price.product_price, 0) AS price,
        badge.tag AS display_tag, c.name AS category_name, c.slug AS category_slug,
        COALESCE((SELECT SUM(pv.stock_quantity) FROM product_variants pv WHERE pv.product_id=p.id),0) AS stock_quantity
      FROM products p
      ${productBadgeJoin}
      OUTER APPLY (SELECT MIN(pv.variant_price) AS product_price FROM product_variants pv WHERE pv.product_id=p.id) price
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.id = @id ${includeInactive ? '' : 'AND p.is_active = 1'}
        ${stockCondition}
    `, { id });

    if (!prodResult.recordset.length) return null;

    const { display_tag: tag, ...product } = prodResult.recordset[0];
    product.tag = tag;
    const varResult = await query(`SELECT * FROM product_variants WHERE product_id = @id`, { id });
    product.variants = varResult.recordset;

    const imgResult = await query(`SELECT * FROM product_images WHERE product_id = @id ORDER BY is_thumbnail DESC, id ASC`, { id });
    product.images = imgResult.recordset;
    product.attributes = await this.findProductAttributes(id);

    return product;
  }

  static async findCategoryById(id) {
    const result = await query(
      `SELECT id, name, slug FROM categories WHERE id = @id AND is_active = 1`,
      { id }
    );
    return result.recordset[0] || null;
  }

  static async findProductAttributes(productId) {
    const result = await query(`
      SELECT ca.id AS attribute_id, ca.category_id, ca.attribute_code, ca.attribute_name,
             ca.data_type, ca.options_json, ca.is_required, ca.is_filterable,
             ca.is_system, ca.sort_order, ca.is_active, pav.value_text
      FROM category_attributes ca
      LEFT JOIN product_attribute_values pav
        ON pav.attribute_id = ca.id AND pav.product_id = @productId
      JOIN products p ON p.category_id = ca.category_id AND p.id = @productId
      WHERE ca.is_active = 1 OR pav.product_id IS NOT NULL
      ORDER BY ca.is_system DESC, ca.sort_order ASC, ca.id ASC
    `, { productId });
    return result.recordset.map(row => ({
      ...row,
      is_required: Boolean(row.is_required),
      is_filterable: Boolean(row.is_filterable),
      is_system: Boolean(row.is_system),
      is_active: Boolean(row.is_active),
      options: row.options_json ? JSON.parse(row.options_json) : []
    }));
  }

  static async saveProductAttributes(transaction, { productId, categoryId, attributes, legacy = {}, replace = false, enforceRequired = false }) {
    const definitionRequest = new sql.Request(transaction)
      .input('categoryId', sql.Int, Number(categoryId));
    const definitionResult = await definitionRequest.query(`
      SELECT id, category_id, attribute_code, attribute_name, data_type, is_required, is_active
      FROM category_attributes
      WHERE category_id = @categoryId AND is_active = 1
    `);
    const definitions = definitionResult.recordset;
    const byId = new Map(definitions.map(item => [Number(item.id), item]));
    const byCode = new Map(definitions.map(item => [String(item.attribute_code), item]));
    const values = new Map();

    for (const [code, rawValue] of Object.entries(legacy || {})) {
      const definition = byCode.get(code);
      if (!definition || rawValue === undefined || rawValue === null) continue;
      values.set(Number(definition.id), String(rawValue).trim());
    }

    if (Array.isArray(attributes)) {
      for (const item of attributes) {
        if (!item || typeof item !== 'object') {
          throw Object.assign(new Error('Danh sách thuộc tính sản phẩm không hợp lệ.'), { statusCode: 400 });
        }
        const id = Number(item.attributeId ?? item.attribute_id ?? item.id);
        const code = typeof item.attributeCode === 'string' ? item.attributeCode.trim() : '';
        const definition = (Number.isInteger(id) && id > 0 ? byId.get(id) : null) || (code ? byCode.get(code) : null);
        if (!definition) {
          throw Object.assign(new Error('Thuộc tính không thuộc danh mục sản phẩm hoặc đã bị khóa.'), { statusCode: 400 });
        }
        let value = item.value ?? item.value_text ?? '';
        if (definition.data_type === 'boolean') {
          value = value === true || value === 1 || String(value).toLowerCase() === 'true' ? 'true' : 'false';
        } else {
          value = String(value ?? '').trim();
        }
        if (definition.data_type === 'number' && value !== '' && !Number.isFinite(Number(value))) {
          throw Object.assign(new Error(`Giá trị thuộc tính "${definition.attribute_name}" phải là số.`), { statusCode: 400 });
        }
        values.set(Number(definition.id), value);
      }
    }

    if (enforceRequired) {
      for (const definition of definitions) {
        if (definition.is_required && !String(values.get(Number(definition.id)) || '').trim()) {
          throw Object.assign(new Error(`Thuộc tính "${definition.attribute_name}" là bắt buộc.`), { statusCode: 400 });
        }
      }
    }

    if (replace) {
      await new sql.Request(transaction)
        .input('productId', sql.Int, Number(productId))
        .query('DELETE FROM product_attribute_values WHERE product_id = @productId');
    }

    for (const [attributeId, value] of values.entries()) {
      await new sql.Request(transaction)
        .input('productId', sql.Int, Number(productId))
        .input('attributeId', sql.Int, attributeId)
        .input('valueText', sql.NVarChar(sql.MAX), value === '' ? null : value)
        .query(`
          MERGE product_attribute_values AS target
          USING (SELECT @productId AS product_id, @attributeId AS attribute_id) AS source
          ON target.product_id = source.product_id AND target.attribute_id = source.attribute_id
          WHEN MATCHED THEN UPDATE SET value_text = @valueText, updated_at = SYSUTCDATETIME()
          WHEN NOT MATCHED THEN
            INSERT (product_id, attribute_id, value_text) VALUES (@productId, @attributeId, @valueText);
        `);
    }
  }

  static async create({
    name, categoryId, categorySlug, basePrice, costPrice, tag, description, material, fit,
    lining, hardware, origin, variants, color, size, stockQuantity, imageUrl, images, attributes
  }) {
    const baseSlug = generateSlug(name) || 'san-pham';
    const slug = `${baseSlug}-${Date.now()}`;
    const normalizedCostPrice = (costPrice !== undefined && costPrice !== null && String(costPrice).trim() !== '')
      ? Number(costPrice)
      : null;
    const normalizedTag = typeof tag === 'string' && tag.trim() ? tag.trim().slice(0, 50) : null;

    const transaction = new sql.Transaction(await poolPromise);
    await transaction.begin();
    try {
      const request = new sql.Request(transaction);
      const inputs = {
        name,
        slug,
        description: description || '',
        costPrice: normalizedCostPrice,
        tag: normalizedTag,
        categoryId: Number(categoryId) || 1,
        material: material || '',
        fit: fit || '',
        lining: lining || '',
        hardware: hardware || '',
        hasShoeSizes: [size, ...(Array.isArray(variants) ? variants.map(variant => variant?.size) : [])]
          .some(value => /^(?:EU\s*)?(?:3[6-9]|4[0-3])$/i.test(String(value || '').trim())),
        origin: origin || 'Atelier AURALIÈ Đồng Khởi'
      };
      for (const [key, value] of Object.entries(inputs)) {
        if (key === 'costPrice' && typeof sql.Decimal === 'function') {
          request.input(key, sql.Decimal(18, 2), value);
        } else {
          request.input(key, value);
        }
      }

      const insertResult = await request.query(`
        INSERT INTO products (name, slug, description, cost_price, tag, category_id, material, fit, lining, hardware, origin, is_active)
        OUTPUT INSERTED.id
        VALUES (@name, @slug, @description, @costPrice, @tag, @categoryId, @material, @fit, @lining,
          CASE WHEN @hasShoeSizes = 1 AND EXISTS (
            SELECT 1 FROM categories WHERE id = @categoryId AND slug = 'giay-phu-kien'
          ) THEN N'' ELSE @hardware END, @origin, 1)
      `);
      const id = insertResult.recordset[0].id;

      await this.saveProductAttributes(transaction, {
        productId: id,
        categoryId,
        attributes,
        legacy: { fit, material, lining, hardware },
        replace: true,
        enforceRequired: Array.isArray(attributes)
      });

      const resolvedImages = Array.isArray(images) && images.length > 0
        ? images.filter(img => img && img.url).map((img, idx, arr) => ({
          url: img.url,
          isThumbnail: arr.some(i => i.isThumbnail) ? Boolean(img.isThumbnail) : idx === 0
        }))
        : (imageUrl ? [{ url: imageUrl, isThumbnail: true }] : []);

      for (const img of resolvedImages) {
        await new sql.Request(transaction)
          .input('id', sql.Int, id)
          .input('imageUrl', sql.NVarChar(255), img.url)
          .input('isThumbnail', img.isThumbnail ? 1 : 0)
          .query('INSERT INTO product_images (product_id, image_url, is_thumbnail) VALUES (@id, @imageUrl, @isThumbnail)');
      }

      // Khởi tạo các biến thể (Variants) và Số lượng tồn kho ban đầu
      let variantList = [];
      if (Array.isArray(variants) && variants.length > 0) {
        variantList = variants;
      } else if (size && color) {
        variantList = [{ size, color, stock: stockQuantity !== undefined ? Number(stockQuantity) : 10 }];
      } else {
        const numCat = Number(categoryId);
        const defaultSize = categorySlug === 'tui-xach'
          ? 'FreeSize'
          : (categorySlug === 'giay-phu-kien'
            ? '38'
            : ((numCat === 4) ? 'FreeSize' : ((numCat === 5) ? '38' : 'M')));
        variantList = [{ size: defaultSize, color: color || 'Tiêu Chuẩn', stock: stockQuantity !== undefined ? Number(stockQuantity) : 10 }];
      }

      const decimalType = typeof sql.Decimal === 'function' ? sql.Decimal(18, 2) : null;
      for (let idx = 0; idx < variantList.length; idx++) {
        const v = variantList[idx];
        const vSize = String(v.size || 'FreeSize').trim().slice(0, 20) || 'FreeSize';
        const vColor = String(v.color || color || 'Tiêu Chuẩn').trim().slice(0, 100) || 'Tiêu Chuẩn';
        const rawStock = v.stock ?? v.stock_quantity ?? stockQuantity;
        const vStock = (rawStock === undefined || rawStock === null || rawStock === '') ? 10 : Math.max(0, Math.trunc(Number(rawStock)));
        const rawVPrice = v.variantPrice ?? v.variant_price ?? v.price;
        const hasExplicitPrice = rawVPrice !== undefined && rawVPrice !== null && String(rawVPrice).trim() !== '' && Number(rawVPrice) > 0;
        const vPrice = vStock > 0 ? (hasExplicitPrice ? Number(rawVPrice) : Number(basePrice)) : null;
        const skuSizeCode = vSize.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10) || 'STD';
        const vSku = `AUR-${id}-${skuSizeCode}-${idx + 1}`.toUpperCase().slice(0, 50);

        const vReq = new sql.Request(transaction)
          .input('productId', sql.Int, id)
          .input('size', sql.NVarChar(20), vSize)
          .input('color', sql.NVarChar(100), vColor)
          .input('stock', sql.Int, vStock);
        if (decimalType) vReq.input('price', decimalType, vPrice);
        else vReq.input('price', vPrice);
        vReq.input('sku', sql.NVarChar(50), vSku);

        const variantInsert = await vReq.query(`
            INSERT INTO product_variants (product_id, size, color, stock_quantity, variant_price, sku)
            OUTPUT INSERTED.id
            VALUES (@productId, @size, @color, @stock, @price, @sku)
          `);
        await InventoryUnitsRepository.receiveUnits(transaction, {
          variantId: variantInsert.recordset[0].id,
          quantity: vStock,
          costPrice,
          sourceType: 'PRODUCT_CREATE',
          sourceRef: `PRODUCT-${id}`,
          note: 'Tạo tồn kho ban đầu cùng sản phẩm'
        });
      }

      await transaction.commit();
      const primaryImg = resolvedImages.find(img => img.isThumbnail)?.url || resolvedImages[0]?.url || null;
      return { id, name, slug, img: primaryImg, images: resolvedImages };
    } catch (error) {
      await transaction.rollback().catch(() => {});
      throw error;
    }
  }

  static async getInventory() {
    const result = await query(`
      WITH Stock AS (
        SELECT product_id, SUM(stock_quantity) AS remaining_quantity FROM product_variants GROUP BY product_id
      ), Allocated AS (
        SELECT pv.product_id, SUM(oi.quantity) AS allocated_quantity
        FROM order_items oi
        JOIN product_variants pv ON pv.id = oi.variant_id
        JOIN orders o ON o.id = oi.order_id
        WHERE o.status IN ('PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'COMPLETED')
        GROUP BY pv.product_id
      )
      SELECT p.id AS product_id, p.name AS product_name, COALESCE(s.remaining_quantity, 0) AS remaining_quantity,
        COALESCE(a.allocated_quantity, 0) AS allocated_quantity,
        COALESCE(s.remaining_quantity, 0) + COALESCE(a.allocated_quantity, 0) AS total_quantity
      FROM products p LEFT JOIN Stock s ON s.product_id=p.id LEFT JOIN Allocated a ON a.product_id=p.id
      WHERE p.is_active=1
      ORDER BY p.id
    `);
    return result.recordset;
  }

  static async getInventoryByProductIds(productIds = []) {
    const cleanIds = [...new Set((productIds || []).map(Number).filter(id => Number.isInteger(id) && id > 0 && id <= 2147483647))].slice(0, 100);
    if (!cleanIds.length) return [];
    const params = {};
    const placeholders = cleanIds.map((id, i) => {
      params[`pid${i}`] = id;
      return `@pid${i}`;
    }).join(',');
    const result = await query(`
      WITH Stock AS (
        SELECT product_id, SUM(stock_quantity) AS remaining_quantity
        FROM product_variants
        WHERE product_id IN (${placeholders})
        GROUP BY product_id
      ), Allocated AS (
        SELECT pv.product_id, SUM(oi.quantity) AS allocated_quantity
        FROM order_items oi
        JOIN product_variants pv ON pv.id = oi.variant_id
        JOIN orders o ON o.id = oi.order_id
        WHERE pv.product_id IN (${placeholders})
          AND o.status IN ('PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'COMPLETED')
        GROUP BY pv.product_id
      ), LotCosts AS (
        SELECT DISTINCT pv.product_id, CAST(iu.cost_price AS decimal(18, 2)) AS cost_price
        FROM inventory_units iu
        JOIN product_variants pv ON pv.id = iu.variant_id
        WHERE pv.product_id IN (${placeholders}) AND iu.cost_price > 0
        UNION
        SELECT DISTINCT pv.product_id, CAST(l.unit_cost AS decimal(18, 2)) AS cost_price
        FROM inventory_import_lines l
        JOIN product_variants pv ON pv.id = l.variant_id
        WHERE pv.product_id IN (${placeholders}) AND l.unit_cost > 0
      ), LotCostSummary AS (
        SELECT product_id,
          STRING_AGG(CONVERT(nvarchar(max), cost_price), N'|') WITHIN GROUP (ORDER BY cost_price) AS cost_prices
        FROM LotCosts
        GROUP BY product_id
      ), FallbackCosts AS (
        SELECT DISTINCT pv.product_id, CAST(pv.cost_price AS decimal(18, 2)) AS cost_price
        FROM product_variants pv
        WHERE pv.product_id IN (${placeholders}) AND pv.cost_price > 0
        UNION
        SELECT DISTINCT p.id AS product_id, CAST(p.cost_price AS decimal(18, 2)) AS cost_price
        FROM products p
        WHERE p.id IN (${placeholders}) AND p.cost_price > 0
      ), FallbackCostSummary AS (
        SELECT product_id,
          STRING_AGG(CONVERT(nvarchar(max), cost_price), N'|') WITHIN GROUP (ORDER BY cost_price) AS cost_prices
        FROM FallbackCosts
        GROUP BY product_id
      )
      SELECT p.id AS product_id, p.name AS product_name, COALESCE(s.remaining_quantity, 0) AS remaining_quantity,
        COALESCE(a.allocated_quantity, 0) AS allocated_quantity,
        COALESCE(s.remaining_quantity, 0) + COALESCE(a.allocated_quantity, 0) AS total_quantity,
        COALESCE(lcs.cost_prices, fcs.cost_prices) AS cost_prices
      FROM products p LEFT JOIN Stock s ON s.product_id=p.id LEFT JOIN Allocated a ON a.product_id=p.id
      LEFT JOIN LotCostSummary lcs ON lcs.product_id = p.id
      LEFT JOIN FallbackCostSummary fcs ON fcs.product_id = p.id
      WHERE p.id IN (${placeholders})
      ORDER BY p.id
    `, params);
    return result.recordset;
  }

  static async getInventoryPaginated({ page = 1, limit = 10, search = '' } = {}) {
    const pg = parsePagination({ page, limit }, 10, 100);
    const params = { offset: pg.offset, limit: pg.limit };
    let searchWhere = '';
    if (search && String(search).trim()) {
      searchWhere = ' AND p.name LIKE @search';
      params.search = `%${String(search).trim()}%`;
    }

    const countRes = await query(`SELECT COUNT(*) AS total FROM products p WHERE p.is_active = 1${searchWhere}`, params);
    const total = Number(countRes.recordset[0]?.total || 0);

    const dataRes = await query(`
      WITH PageProducts AS (
        SELECT p.id, p.name
        FROM products p
        WHERE p.is_active=1${searchWhere}
        ORDER BY p.id
        OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
      ), Stock AS (
        SELECT pv.product_id, SUM(pv.stock_quantity) AS remaining_quantity
        FROM product_variants pv
        JOIN PageProducts pp ON pp.id = pv.product_id
        GROUP BY pv.product_id
      ), Allocated AS (
        SELECT pv.product_id, SUM(oi.quantity) AS allocated_quantity
        FROM order_items oi
        JOIN product_variants pv ON pv.id = oi.variant_id
        JOIN PageProducts pp ON pp.id = pv.product_id
        JOIN orders o ON o.id = oi.order_id
        WHERE o.status IN ('PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'COMPLETED')
        GROUP BY pv.product_id
      )
      SELECT pp.id AS product_id, pp.name AS product_name, COALESCE(s.remaining_quantity, 0) AS remaining_quantity,
        COALESCE(a.allocated_quantity, 0) AS allocated_quantity,
        COALESCE(s.remaining_quantity, 0) + COALESCE(a.allocated_quantity, 0) AS total_quantity
      FROM PageProducts pp
      LEFT JOIN Stock s ON s.product_id=pp.id
      LEFT JOIN Allocated a ON a.product_id=pp.id
      ORDER BY pp.id
    `, params);

    return {
      items: dataRes.recordset,
      pagination: buildPaginationMeta(total, pg.page, pg.limit)
    };
  }

  static async softDelete(id) {
    return this.setActive(id, false);
  }

  static async setActive(id, isActive) {
    const result = await query(`
      UPDATE products
      SET is_active = @isActive
      OUTPUT INSERTED.id, INSERTED.is_active
      WHERE id = @id
    `, { id, isActive: isActive ? 1 : 0 });
    return result.recordset[0] || null;
  }

  static async updateBasic(id, {
    name, categoryId, basePrice, description, origin, material, fit, lining, hardware, variants, images, attributes
  }) {
    const variantPrices = Array.isArray(variants)
      ? variants
        .map(variant => Number(variant?.variantPrice ?? variant?.variant_price ?? variant?.price))
        .filter(value => Number.isFinite(value) && value > 0)
      : [];
    const normalizedBasePrice = variantPrices.length ? Math.min(...variantPrices) : Number(basePrice);
    const existingCategoryResult = await query('SELECT category_id FROM products WHERE id = @id', { id });
    const previousCategoryId = Number(existingCategoryResult.recordset[0]?.category_id || 0);
    const replaceAttributes = Array.isArray(attributes) || previousCategoryId !== Number(categoryId);
    const transaction = new sql.Transaction(await poolPromise);
    await transaction.begin();
    try {
      const request = new sql.Request(transaction)
        .input('id', sql.Int, id)
        .input('name', sql.NVarChar(200), name)
        .input('categoryId', sql.Int, categoryId)
        .input('description', sql.NVarChar(sql.MAX), description || '')
        .input('origin', sql.NVarChar(150), origin || '')
        .input('material', sql.NVarChar(150), material || '')
        .input('fit', sql.NVarChar(150), fit || '')
        .input('lining', sql.NVarChar(150), lining || '')
        .input('hardware', sql.NVarChar(150), hardware || '');
      const result = await request.query(`
        UPDATE p SET
          name = @name,
          category_id = c.id,
          description = @description,
          origin = @origin,
          material = @material,
          fit = @fit,
          lining = @lining,
          hardware = @hardware
        OUTPUT INSERTED.id, INSERTED.name, INSERTED.category_id,
          INSERTED.description, INSERTED.origin, INSERTED.material, INSERTED.fit,
          INSERTED.lining, INSERTED.hardware
        FROM products p
        JOIN categories c ON c.id = @categoryId AND c.is_active = 1
        WHERE p.id = @id
      `);
      const updated = result.recordset[0] || null;
      if (!updated) {
        await transaction.rollback();
        return null;
      }

      await this.saveProductAttributes(transaction, {
        productId: id,
        categoryId,
        attributes,
        legacy: { fit, material, lining, hardware },
        replace: replaceAttributes,
        enforceRequired: Array.isArray(attributes)
      });

      const existingVariantsResult = await new sql.Request(transaction)
        .input('productId', sql.Int, id)
        .query('SELECT id, stock_quantity, cost_price, variant_price FROM product_variants WHERE product_id = @productId');
      const existingVariants = new Map(existingVariantsResult.recordset.map(row => [Number(row.id), row]));
      const existingVariantIds = new Set(existingVariantsResult.recordset.map(row => Number(row.id)));

      if (Array.isArray(variants)) {
        const submittedVariantIds = new Set();
        for (let index = 0; index < variants.length; index += 1) {
          const variant = variants[index] || {};
          const variantId = Number(variant.id || 0);
          const size = String(variant.size || 'FreeSize').trim().slice(0, 20) || 'FreeSize';
          const color = String(variant.color || 'Tiêu Chuẩn').trim().slice(0, 100) || 'Tiêu Chuẩn';
          const stock = Math.max(0, Math.trunc(Number(variant.stock ?? variant.stock_quantity ?? 0)));
          const rawPrice = variant.variantPrice ?? variant.variant_price ?? variant.price;
          const hasExplicitPrice = rawPrice !== undefined && rawPrice !== null && String(rawPrice).trim() !== '';
          const variantPrice = stock > 0
            ? (hasExplicitPrice ? Number(rawPrice) : normalizedBasePrice)
            : null;
          if (stock > 0 && (!Number.isFinite(variantPrice) || variantPrice <= 0)) {
            const error = new Error('Giá bán của biến thể không hợp lệ.');
            error.statusCode = 400;
            throw error;
          }

          if (variantId > 0) {
            if (!existingVariantIds.has(variantId) || submittedVariantIds.has(variantId)) {
              const error = new Error('Biến thể không thuộc sản phẩm đang sửa hoặc bị trùng mã.');
              error.statusCode = 400;
              throw error;
            }
            submittedVariantIds.add(variantId);
            const existingVariant = existingVariants.get(variantId);
            const previousStock = Number(existingVariant?.stock_quantity || 0);
            await new sql.Request(transaction)
              .input('variantId', sql.Int, variantId)
              .input('productId', sql.Int, id)
              .input('size', sql.NVarChar(20), size)
              .input('color', sql.NVarChar(100), color)
              .input('stock', sql.Int, stock)
              .input('variantPrice', sql.Decimal(18, 2), variantPrice)
              .query(`
                UPDATE product_variants
                SET size = @size, color = @color, stock_quantity = @stock, variant_price = @variantPrice
                WHERE id = @variantId AND product_id = @productId
              `);
            if (stock > previousStock) {
              await InventoryUnitsRepository.receiveUnits(transaction, {
                variantId,
                quantity: stock - previousStock,
                costPrice: existingVariant?.cost_price,
                sourceType: 'PRODUCT_UPDATE',
                sourceRef: `PRODUCT-${id}`,
                note: 'Tăng tồn kho khi cập nhật sản phẩm'
              });
            } else if (stock < previousStock) {
              await InventoryUnitsRepository.writeOffUnits(transaction, {
                variantId,
                quantity: previousStock - stock,
                eventType: 'WRITE_OFF',
                sourceType: 'PRODUCT_UPDATE',
                sourceRef: `PRODUCT-${id}`,
                note: 'Giảm tồn kho khi cập nhật sản phẩm'
              });
            }
          } else {
            const skuSizeCode = size.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10) || 'STD';
            const sku = `AUR-${id}-${skuSizeCode}-${Date.now().toString().slice(-7)}-${index + 1}`.toUpperCase().slice(0, 50);
            const variantInsert = await new sql.Request(transaction)
              .input('productId', sql.Int, id)
              .input('size', sql.NVarChar(20), size)
              .input('color', sql.NVarChar(100), color)
              .input('stock', sql.Int, stock)
              .input('variantPrice', sql.Decimal(18, 2), variantPrice)
              .input('sku', sql.NVarChar(50), sku)
              .query(`
                INSERT INTO product_variants (product_id, size, color, stock_quantity, variant_price, sku)
                OUTPUT INSERTED.id
                VALUES (@productId, @size, @color, @stock, @variantPrice, @sku)
              `);
            await InventoryUnitsRepository.receiveUnits(transaction, {
              variantId: variantInsert.recordset[0].id,
              quantity: stock,
              costPrice: null,
              sourceType: 'PRODUCT_UPDATE',
              sourceRef: `PRODUCT-${id}`,
              note: 'Tạo biến thể mới cùng tồn kho'
            });
          }
        }

        for (const variantId of existingVariantIds) {
          if (!submittedVariantIds.has(variantId)) {
            const removedVariant = existingVariants.get(variantId);
            const removedStock = Number(removedVariant?.stock_quantity || 0);
            await new sql.Request(transaction)
              .input('variantId', sql.Int, variantId)
              .input('productId', sql.Int, id)
              .query('UPDATE product_variants SET stock_quantity = 0 WHERE id = @variantId AND product_id = @productId');
            if (removedStock > 0) {
              await InventoryUnitsRepository.writeOffUnits(transaction, {
                variantId,
                quantity: removedStock,
                eventType: 'WRITE_OFF',
                sourceType: 'PRODUCT_UPDATE',
                sourceRef: `PRODUCT-${id}`,
                note: 'Đưa tồn kho biến thể bị loại khỏi cấu hình về hao hụt'
              });
            }
          }
        }
      } else {
        // Tương thích với các client cũ: nếu không gửi danh sách biến thể thì giữ nghiệp vụ giá chung.
        await new sql.Request(transaction)
          .input('productId', sql.Int, id)
          .input('variantPrice', sql.Decimal(18, 2), normalizedBasePrice)
          .query('UPDATE product_variants SET variant_price = @variantPrice WHERE product_id = @productId');
      }

      if (Array.isArray(images)) {
        await new sql.Request(transaction)
          .input('productId', sql.Int, id)
          .query('DELETE FROM product_images WHERE product_id = @productId');
        for (const image of images) {
          if (!image?.url) continue;
          await new sql.Request(transaction)
            .input('productId', sql.Int, id)
            .input('imageUrl', sql.NVarChar(255), image.url)
            .input('isThumbnail', sql.Bit, image.isThumbnail ? 1 : 0)
            .query('INSERT INTO product_images (product_id, image_url, is_thumbnail) VALUES (@productId, @imageUrl, @isThumbnail)');
        }
      }

      await transaction.commit();
      return updated;
    } catch (error) {
      await transaction.rollback().catch(() => {});
      throw error;
    }
  }

  static async findAllCategories() {
    const sqlQuery = `
      WITH StockByProduct AS (
        SELECT product_id, SUM(stock_quantity) AS total_stock
        FROM product_variants
        GROUP BY product_id
      )
      SELECT c.id, c.name, c.slug, c.description, COALESCE(c.is_active, 1) AS is_active,
        COUNT(CASE WHEN p.id IS NOT NULL AND COALESCE(sp.total_stock, 0) > 0 THEN 1 END) AS product_count
      FROM categories c
      LEFT JOIN products p ON c.id = p.category_id AND p.is_active = 1
      LEFT JOIN StockByProduct sp ON sp.product_id = p.id
      WHERE COALESCE(c.is_active, 1) = 1
      GROUP BY c.id, c.name, c.slug, c.description, c.is_active
      ORDER BY c.id ASC
    `;
    const result = await query(sqlQuery);
    return result.recordset;
  }
}

module.exports = ProductRepository;

