const { query, sql, poolPromise } = require('../../config/db');
const { productBadgeJoin } = require('./product-badges');
const { generateSlug } = require('../../utils/slug');
const { parsePagination, buildPaginationMeta } = require('../../utils/pagination');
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
      SELECT MAX(p.base_price) AS max_price FROM products p
      WHERE p.is_active = 1 AND EXISTS (
        SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.stock_quantity > 0
      )
    `);
    return Number(result.recordset[0].max_price || 0);
  }

  static _buildFindAllParts({ category, search, tag, size, sizeGroup, color, material, fit, minPrice, maxPrice, sort, includeOutOfStock = false } = {}) {
    let fromAndWhere = `
      FROM products p
      ${productBadgeJoin}
      OUTER APPLY (SELECT SUM(pv.stock_quantity) AS stock_quantity FROM product_variants pv WHERE pv.product_id=p.id) stock
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN (
        SELECT product_id, image_url, ROW_NUMBER() OVER(PARTITION BY product_id ORDER BY is_thumbnail DESC, id ASC) AS rn
        FROM product_images
      ) img ON p.id = img.product_id AND img.rn = 1
      LEFT JOIN product_reviews r ON p.id = r.product_id
      WHERE p.is_active = 1
        AND COALESCE(c.is_active, 1) = 1
    `;

    const params = {};
    if (!includeOutOfStock) fromAndWhere += ' AND COALESCE(stock.stock_quantity, 0) > 0';
    if (category && category !== 'all') {
      fromAndWhere += ` AND c.slug = @category`;
      params.category = category;
    }
    if (search) {
      fromAndWhere += ` AND (p.name LIKE @search OR p.description LIKE @search)`;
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
      fromAndWhere += ` AND p.base_price >= @minPrice`;
      params.minPrice = Number(minPrice);
    }
    if (maxPrice !== undefined && maxPrice !== '') {
      fromAndWhere += ` AND p.base_price <= @maxPrice`;
      params.maxPrice = Number(maxPrice);
    }
    if (tag) {
      fromAndWhere += ` AND badge.tag = @tag`;
      params.tag = tag;
    }

    const selectColumns = `
      SELECT 
        p.id, 
        p.name, 
        p.slug, 
        p.description, 
        p.base_price AS price, 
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
        p.id, p.name, p.slug, p.description, p.base_price, badge.tag,
        p.material, p.fit, p.lining, p.hardware, p.origin, 
        c.name, p.category_id, c.slug, img.image_url, stock.stock_quantity
    `;

    let orderBy = ` ORDER BY p.id ASC`;
    if (sort === 'price-asc') {
      orderBy = ` ORDER BY p.base_price ASC, p.id ASC`;
    } else if (sort === 'price-desc') {
      orderBy = ` ORDER BY p.base_price DESC, p.id ASC`;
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

  static async findPaginated(filters = {}) {
    const { page, limit, offset } = parsePagination(filters, 10, 100);
    const { selectColumns, fromAndWhere, groupBy, orderBy, params } = this._buildFindAllParts(filters);

    // Tránh join product_images & product_reviews khi chỉ đếm số sản phẩm khớp bộ lọc
    let countJoins = `
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
    `;
    if (filters.tag) countJoins += `\n      ${productBadgeJoin}`;
    if (!filters.includeOutOfStock) {
      countJoins += `\n      OUTER APPLY (SELECT SUM(pv.stock_quantity) AS stock_quantity FROM product_variants pv WHERE pv.product_id=p.id) stock`;
    }
    const whereClause = fromAndWhere.slice(fromAndWhere.indexOf('WHERE p.is_active = 1'));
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

  static async findById(id) {
    const prodResult = await query(`
      SELECT p.*, badge.tag AS display_tag, c.name AS category_name, c.slug AS category_slug,
        COALESCE((SELECT SUM(pv.stock_quantity) FROM product_variants pv WHERE pv.product_id=p.id),0) AS stock_quantity
      FROM products p
      ${productBadgeJoin}
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.id = @id AND p.is_active = 1
        AND COALESCE((SELECT SUM(pv.stock_quantity) FROM product_variants pv WHERE pv.product_id=p.id),0) > 0
    `, { id });

    if (!prodResult.recordset.length) return null;

    const { display_tag: tag, ...product } = prodResult.recordset[0];
    product.tag = tag;
    const varResult = await query(`SELECT * FROM product_variants WHERE product_id = @id`, { id });
    product.variants = varResult.recordset;

    const imgResult = await query(`SELECT * FROM product_images WHERE product_id = @id ORDER BY is_thumbnail DESC, id ASC`, { id });
    product.images = imgResult.recordset;

    return product;
  }

  static async findCategoryById(id) {
    const result = await query(
      `SELECT id, name, slug FROM categories WHERE id = @id AND is_active = 1`,
      { id }
    );
    return result.recordset[0] || null;
  }

  static async create({
    name, categoryId, categorySlug, basePrice, costPrice, tag, description, material, fit,
    lining, hardware, origin, variants, color, size, stockQuantity, imageUrl, images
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
        basePrice: Number(basePrice),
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
        if ((key === 'basePrice' || key === 'costPrice') && typeof sql.Decimal === 'function') {
          request.input(key, sql.Decimal(18, 2), value);
        } else {
          request.input(key, value);
        }
      }

      const insertResult = await request.query(`
        INSERT INTO products (name, slug, description, base_price, cost_price, tag, category_id, material, fit, lining, hardware, origin, is_active)
        OUTPUT INSERTED.id
        VALUES (@name, @slug, @description, @basePrice, @costPrice, @tag, @categoryId, @material, @fit, @lining,
          CASE WHEN @hasShoeSizes = 1 AND EXISTS (
            SELECT 1 FROM categories WHERE id = @categoryId AND slug = 'giay-phu-kien'
          ) THEN N'' ELSE @hardware END, @origin, 1)
      `);
      const id = insertResult.recordset[0].id;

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
        const vPrice = (rawVPrice !== undefined && rawVPrice !== null && String(rawVPrice).trim() !== '' && Number(rawVPrice) > 0)
          ? Number(rawVPrice)
          : Number(basePrice);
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

        await vReq.query(`
            INSERT INTO product_variants (product_id, size, color, stock_quantity, variant_price, sku)
            VALUES (@productId, @size, @color, @stock, @price, @sku)
          `);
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
      )
      SELECT p.id AS product_id, p.name AS product_name, COALESCE(s.remaining_quantity, 0) AS remaining_quantity,
        COALESCE(a.allocated_quantity, 0) AS allocated_quantity,
        COALESCE(s.remaining_quantity, 0) + COALESCE(a.allocated_quantity, 0) AS total_quantity
      FROM products p LEFT JOIN Stock s ON s.product_id=p.id LEFT JOIN Allocated a ON a.product_id=p.id
      WHERE p.is_active=1 AND p.id IN (${placeholders})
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
      WHERE p.is_active=1${searchWhere}
      ORDER BY p.id
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
    `, params);

    return {
      items: dataRes.recordset,
      pagination: buildPaginationMeta(total, pg.page, pg.limit)
    };
  }

  static async softDelete(id) {
    await query(`UPDATE products SET is_active = 0 WHERE id = @id`, { id });
    return true;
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

