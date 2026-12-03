const { sql, poolPromise, query } = require('../../config/db');
const { revenueOrders } = require('./revenue.repository');

/**
 * AdminRepository - Truy vấn SQL cho thống kê tổng quan, đổi danh mục và lô nhập kho quản trị.
 */
class AdminRepository {
  static async updateProductCategory(productId, categoryId) {
    const result = await query(`
      UPDATE p SET category_id = c.id OUTPUT INSERTED.id, INSERTED.category_id
      FROM products p JOIN categories c ON c.id = @categoryId AND c.is_active = 1
      WHERE p.id = @productId AND p.is_active = 1
    `, { productId, categoryId });
    return result.recordset[0] || null;
  }

  static async getDashboardStats() {
    const [revResult, prodResult, stockResult, userResult, reviewResult, refundResult, catResult] = await Promise.all([
      query(`SELECT COALESCE(SUM(CASE WHEN ${revenueOrders} THEN o.total_amount END), 0) AS total_revenue,
        COUNT(*) AS total_orders, COUNT(CASE WHEN o.status = 'PENDING' THEN 1 END) AS pending_orders FROM orders o`),
      query('SELECT COUNT(*) AS total_products FROM products WHERE is_active = 1'),
      query('SELECT COALESCE(SUM(pv.stock_quantity),0) AS total_stock FROM product_variants pv JOIN products p ON p.id=pv.product_id WHERE p.is_active=1'),
      query('SELECT COUNT(*) AS total_users FROM users'),
      query('SELECT COUNT(*) AS total_reviews, AVG(CAST(rating AS FLOAT)) AS avg_rating FROM product_reviews'),
      query(`
        IF OBJECT_ID('dbo.refund_records', 'U') IS NOT NULL
          SELECT COALESCE(SUM(CASE WHEN status = 'CONFIRMED' THEN amount ELSE 0 END), 0) AS total_refunded FROM dbo.refund_records
        ELSE
          SELECT CAST(0 AS DECIMAL(18,2)) AS total_refunded
      `),
      query(`
        SELECT c.name, COUNT(p.id) AS product_count
        FROM categories c
        LEFT JOIN products p ON c.id = p.category_id AND p.is_active = 1
        GROUP BY c.name
      `)
    ]);

    const revSummary = revResult.recordset[0];
    const reviewSummary = reviewResult.recordset[0];
    const totalRevenue = Number(revSummary.total_revenue);
    const totalRefunded = Number(refundResult.recordset[0]?.total_refunded || 0);

    return {
      totalRevenue,
      totalRefunded,
      netRevenue: totalRevenue - totalRefunded,
      totalOrders: Number(revSummary.total_orders),
      pendingOrders: Number(revSummary.pending_orders),
      totalProducts: Number(prodResult.recordset[0].total_products),
      totalStock: Number(stockResult.recordset[0].total_stock),
      totalCustomers: Number(userResult.recordset[0].total_users),
      totalReviews: Number(reviewSummary.total_reviews),
      avgRating: reviewSummary.avg_rating === null ? null : Math.round(reviewSummary.avg_rating * 10) / 10,
      categories: catResult.recordset
    };
  }

  static async getInventoryBatches({ offset = 0, limit = 10 } = {}) {
    const countRes = await query('SELECT COUNT(*) AS total FROM inventory_imports');
    const total = Number(countRes.recordset[0]?.total || 0);
    const result = await query(
      'SELECT * FROM inventory_imports ORDER BY created_at DESC OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY',
      { offset, limit }
    );
    return { items: result.recordset, total };
  }

  static async createInventoryBatch({ batchCode, supplier, items, totalCost, notes }, actor = null) {
    const cleanBatchCode = String(batchCode || '').trim().toUpperCase();
    const rows = Array.isArray(items) ? items : [];
    if (!/^[-A-Z0-9_]{3,50}$/.test(cleanBatchCode)) {
      throw Object.assign(new Error('Mã lô hàng chỉ được chứa chữ, số, dấu gạch ngang hoặc gạch dưới.'), { statusCode: 400 });
    }
    if (!rows.length) {
      throw Object.assign(new Error('Lô hàng phải có ít nhất một biến thể sản phẩm.'), { statusCode: 400 });
    }

    const normalized = rows.map((item, index) => {
      const quantity = Number(item?.quantity);
      const variantId = Number(item?.variantId || item?.variant_id);
      if (!Number.isInteger(variantId) || variantId < 1) {
        throw Object.assign(new Error(`Dòng nhập kho #${index + 1} chưa có biến thể hợp lệ.`), { statusCode: 400 });
      }
      if (!Number.isInteger(quantity) || quantity < 1) {
        throw Object.assign(new Error(`Số lượng ở dòng nhập kho #${index + 1} phải là số nguyên dương.`), { statusCode: 400 });
      }
      return { variantId, quantity, unitCost: Math.max(0, Number(item?.unitCost || item?.unit_cost) || 0) };
    });

    const quantityTotal = normalized.reduce((sum, row) => sum + row.quantity, 0);
    const costTotal = Number.isFinite(Number(totalCost)) && Number(totalCost) >= 0
      ? Number(totalCost)
      : normalized.reduce((sum, row) => sum + row.quantity * row.unitCost, 0);
    const transaction = new sql.Transaction(await poolPromise);
    await transaction.begin();
    try {
      await new sql.Request(transaction)
        .input('batchCode', sql.NVarChar(50), cleanBatchCode)
        .input('supplier', sql.NVarChar(150), String(supplier || 'Chưa cập nhật').trim())
        .input('quantity', sql.Int, quantityTotal)
        .input('totalCost', sql.Decimal(18, 2), costTotal)
        .input('importedBy', sql.NVarChar(100), actor?.fullName || actor?.email || `Admin #${actor?.id || 'unknown'}`)
        .input('notes', sql.NVarChar(sql.MAX), String(notes || '').trim() || 'Nhập lô hàng')
        .query(`
          INSERT INTO inventory_imports (batch_code, supplier_name, total_quantity, total_cost, imported_by, notes)
          VALUES (@batchCode, @supplier, @quantity, @totalCost, @importedBy, @notes)
        `);

      for (const row of normalized) {
        const variantRes = await new sql.Request(transaction)
          .input('variantId', sql.Int, row.variantId)
          .query(`
            SELECT pv.id, pv.product_id, pv.stock_quantity, pv.cost_price, pv.variant_price, p.is_active
            FROM product_variants pv WITH (UPDLOCK, ROWLOCK)
            JOIN products p ON p.id = pv.product_id
            WHERE pv.id = @variantId
          `);
        const variant = variantRes.recordset[0];
        if (!variant || !variant.is_active) {
          throw Object.assign(new Error(`Biến thể #${row.variantId} không tồn tại hoặc sản phẩm đã ngừng bán.`), { statusCode: 400 });
        }
        const before = Number(variant.stock_quantity || 0);
        const after = before + row.quantity;
        await new sql.Request(transaction)
          .input('variantId', sql.Int, row.variantId)
          .input('quantity', sql.Int, after)
          .input('before', sql.Int, before)
          .query('UPDATE product_variants SET stock_quantity = @quantity WHERE id = @variantId AND COALESCE(stock_quantity, 0) = @before');

        await new sql.Request(transaction)
          .input('variantId', sql.Int, row.variantId)
          .input('productId', sql.Int, variant.product_id)
          .input('delta', sql.Int, row.quantity)
          .input('before', sql.Int, before)
          .input('after', sql.Int, after)
          .input('sourceRef', sql.NVarChar(100), cleanBatchCode)
          .input('note', sql.NVarChar(500), String(notes || 'Nhập lô hàng').trim())
          .input('actorId', sql.Int, actor?.id || null)
          .query(`
            INSERT INTO inventory_movements
              (variant_id, product_id, movement_type, quantity_delta, stock_before, stock_after, source_type, source_ref, note, actor_id)
            VALUES (@variantId, @productId, N'IMPORT', @delta, @before, @after, N'INVENTORY_BATCH', @sourceRef, @note, @actorId)
          `);
      }
      await transaction.commit();
      return { batchCode: cleanBatchCode, quantity: quantityTotal, totalCost: costTotal, itemCount: normalized.length };
    } catch (error) {
      await transaction.rollback().catch(() => {});
      throw error;
    }
  }
}

module.exports = AdminRepository;
