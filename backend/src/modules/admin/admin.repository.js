const { sql, poolPromise, query } = require('../../config/db');
const { revenueOrders } = require('./revenue.repository');
const InventoryUnitsRepository = require('../inventory/inventory-units.repository');

/**
 * AdminRepository - Truy vấn SQL cho thống kê tổng quan và lô nhập kho quản trị.
 */
class AdminRepository {
  static async getInventoryProductOptions() {
    const result = await query('SELECT id, name FROM products WHERE is_active = 1 ORDER BY id');
    return result.recordset;
  }

  static async getDashboardStats() {
    const [revResult, prodResult, stockResult, userResult, reviewResult, refundResult, catResult] = await Promise.all([
      query(`SELECT COALESCE(SUM(CASE WHEN ${revenueOrders} THEN o.total_amount END), 0) AS total_revenue,
        COUNT(CASE WHEN ${revenueOrders} THEN 1 END) AS total_orders,
        COUNT(CASE WHEN o.status = 'PENDING' THEN 1 END) AS pending_orders FROM orders o`),
      query('SELECT COUNT(*) AS total_products FROM products WHERE is_active = 1'),
      query(`
        WITH ProductStock AS (
          SELECT p.id, COALESCE(SUM(pv.stock_quantity), 0) AS stock_quantity
          FROM products p
          LEFT JOIN product_variants pv ON pv.product_id = p.id
          WHERE p.is_active = 1
          GROUP BY p.id
        )
        SELECT
          COALESCE(SUM(stock_quantity), 0) AS total_stock,
          COALESCE(SUM(CASE WHEN stock_quantity > 3 THEN 1 ELSE 0 END), 0) AS normal_stock_products,
          COALESCE(SUM(CASE WHEN stock_quantity BETWEEN 1 AND 3 THEN 1 ELSE 0 END), 0) AS low_stock_products,
          COALESCE(SUM(CASE WHEN stock_quantity <= 0 THEN 1 ELSE 0 END), 0) AS out_of_stock_products
        FROM ProductStock
      `),
      query('SELECT COUNT(*) AS total_users FROM users'),
      query('SELECT COUNT(*) AS total_reviews, AVG(CAST(rating AS FLOAT)) AS avg_rating FROM product_reviews'),
      query(`
        IF OBJECT_ID('dbo.refund_records', 'U') IS NOT NULL
          SELECT
            COALESCE(SUM(CASE WHEN rr.status = 'CONFIRMED' THEN rr.amount ELSE 0 END), 0) AS total_refunded,
            COALESCE(SUM(CASE WHEN rr.status = 'CONFIRMED' AND o.status = 'COMPLETED' THEN rr.amount ELSE 0 END), 0) AS recognized_refunded
          FROM dbo.refund_records rr
          LEFT JOIN orders o ON o.id = rr.order_id
        ELSE
          SELECT CAST(0 AS DECIMAL(18,2)) AS total_refunded,
                 CAST(0 AS DECIMAL(18,2)) AS recognized_refunded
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
    const recognizedRefunded = Number(refundResult.recordset[0]?.recognized_refunded || 0);

    const stockSummary = stockResult.recordset[0] || {};
    return {
      totalRevenue,
      totalRefunded,
      netRevenue: totalRevenue - recognizedRefunded,
      totalOrders: Number(revSummary.total_orders),
      pendingOrders: Number(revSummary.pending_orders),
      totalProducts: Number(prodResult.recordset[0].total_products),
      totalStock: Number(stockSummary.total_stock || 0),
      normalStockProducts: Number(stockSummary.normal_stock_products || 0),
      lowStockProducts: Number(stockSummary.low_stock_products || 0),
      outOfStockProducts: Number(stockSummary.out_of_stock_products || 0),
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
      `SELECT ii.*,
          (SELECT COUNT(*) FROM inventory_import_lines l WHERE l.inventory_import_id = ii.id) AS line_count,
          (SELECT COUNT(*) FROM inventory_units u WHERE u.inventory_import_id = ii.id) AS unit_count,
          (SELECT COUNT(*) FROM inventory_import_history h WHERE h.inventory_import_id = ii.id) AS history_count
       FROM inventory_imports ii
       ORDER BY ii.created_at DESC
       OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`,
      { offset, limit }
    );
    return { items: result.recordset, total };
  }

  static async getInventoryBatchHistory(batchCode) {
    const cleanBatchCode = String(batchCode || '').trim().toUpperCase();
    if (!cleanBatchCode) {
      throw Object.assign(new Error('Mã lô hàng không hợp lệ.'), { statusCode: 400 });
    }

    const batchResult = await query(`
      SELECT TOP (1) ii.*,
        (SELECT COUNT(*) FROM inventory_import_lines l WHERE l.inventory_import_id = ii.id) AS line_count,
        (SELECT COUNT(*) FROM inventory_units u WHERE u.inventory_import_id = ii.id) AS unit_count
      FROM inventory_imports ii
      WHERE ii.batch_code = @batchCode
    `, { batchCode: cleanBatchCode });
    const batch = batchResult.recordset[0];
    if (!batch) throw Object.assign(new Error('Không tìm thấy lô nhập kho.'), { statusCode: 404 });

    const lines = await query(`
      SELECT l.id, l.line_no, l.variant_id, l.expected_quantity, l.received_quantity,
             l.accepted_quantity, l.rejected_quantity, l.unit_cost, l.line_total_cost,
             l.note, l.created_at, p.name AS product_name, pv.size, pv.color, pv.sku
      FROM inventory_import_lines l
      JOIN product_variants pv ON pv.id = l.variant_id
      JOIN products p ON p.id = pv.product_id
      WHERE l.inventory_import_id = @inventoryImportId
      ORDER BY l.line_no, l.id
    `, { inventoryImportId: batch.id });

    const history = await query(`
      SELECT id, event_type, from_status, to_status, quantity_delta,
             actor_id, actor_name, note, created_at
      FROM inventory_import_history
      WHERE inventory_import_id = @inventoryImportId
      ORDER BY created_at, id
    `, { inventoryImportId: batch.id });

    const units = await query(`
      SELECT iu.id, iu.unit_code, iu.variant_id, iu.status, iu.cost_price,
             iu.received_at, iu.updated_at, pv.size, pv.color, pv.sku,
             p.name AS product_name
      FROM inventory_units iu
      JOIN product_variants pv ON pv.id = iu.variant_id
      JOIN products p ON p.id = pv.product_id
      WHERE iu.inventory_import_id = @inventoryImportId
      ORDER BY iu.id
    `, { inventoryImportId: batch.id });

    return { batch, lines: lines.recordset, history: history.recordset, units: units.recordset };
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
    if (rows.length > 100) {
      throw Object.assign(new Error('Mỗi phiếu nhập tối đa 100 dòng biến thể.'), { statusCode: 400 });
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

    const duplicateVariant = normalized.find((item, index) => normalized.findIndex(candidate => candidate.variantId === item.variantId) !== index);
    if (duplicateVariant) {
      throw Object.assign(new Error('Một biến thể đang bị lặp trong nhiều dòng nhập kho.'), { statusCode: 400 });
    }

    const quantityTotal = normalized.reduce((sum, row) => sum + row.quantity, 0);
    if (quantityTotal > 2147483647) {
      throw Object.assign(new Error('Tổng số lượng nhập vượt giới hạn cho phép.'), { statusCode: 400 });
    }
    const costTotal = Number.isFinite(Number(totalCost)) && Number(totalCost) >= 0
      ? Number(totalCost)
      : normalized.reduce((sum, row) => sum + row.quantity * row.unitCost, 0);
    const transaction = new sql.Transaction(await poolPromise);
    await transaction.begin();
    try {
      const importResult = await new sql.Request(transaction)
        .input('batchCode', sql.NVarChar(50), cleanBatchCode)
        .input('supplier', sql.NVarChar(150), String(supplier || 'Chưa cập nhật').trim())
        .input('quantity', sql.Int, quantityTotal)
        .input('totalCost', sql.Decimal(18, 2), costTotal)
        .input('importedBy', sql.NVarChar(100), actor?.fullName || actor?.email || `Admin #${actor?.id || 'unknown'}`)
        .input('notes', sql.NVarChar(sql.MAX), String(notes || '').trim() || 'Nhập lô hàng')
        .query(`
          INSERT INTO inventory_imports
            (batch_code, supplier_name, total_quantity, total_cost, imported_by, notes, status, received_at, updated_at)
          OUTPUT INSERTED.id
          VALUES (@batchCode, @supplier, @quantity, @totalCost, @importedBy, @notes,
                  N'COMPLETED', SYSUTCDATETIME(), SYSUTCDATETIME())
        `);
      const inventoryImportId = importResult.recordset[0]?.id || null;

      for (const [index, row] of normalized.entries()) {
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
        const unitCost = row.unitCost || Number(variant.cost_price || variant.variant_price || 0);
        await new sql.Request(transaction)
          .input('inventoryImportId', sql.Int, inventoryImportId)
          .input('lineNo', sql.Int, index + 1)
          .input('variantId', sql.Int, row.variantId)
          .input('expectedQuantity', sql.Int, row.quantity)
          .input('receivedQuantity', sql.Int, row.quantity)
          .input('acceptedQuantity', sql.Int, row.quantity)
          .input('rejectedQuantity', sql.Int, 0)
          .input('unitCost', sql.Decimal(18, 2), unitCost)
          .input('lineTotalCost', sql.Decimal(18, 2), unitCost * row.quantity)
          .input('note', sql.NVarChar(500), String(notes || 'Nhập lô hàng').trim())
          .query(`
            INSERT INTO inventory_import_lines
              (inventory_import_id, line_no, variant_id, expected_quantity, received_quantity,
               accepted_quantity, rejected_quantity, unit_cost, line_total_cost, note)
            VALUES
              (@inventoryImportId, @lineNo, @variantId, @expectedQuantity, @receivedQuantity,
               @acceptedQuantity, @rejectedQuantity, @unitCost, @lineTotalCost, @note)
          `);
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
        await InventoryUnitsRepository.receiveUnits(transaction, {
          variantId: row.variantId,
          quantity: row.quantity,
          inventoryImportId,
          costPrice: unitCost,
          sourceType: 'INVENTORY_BATCH',
          sourceRef: cleanBatchCode,
          note: String(notes || 'Nhập lô hàng').trim(),
          actorId: actor?.id || null
        });
      }
      await new sql.Request(transaction)
        .input('inventoryImportId', sql.Int, inventoryImportId)
        .input('quantityDelta', sql.Int, quantityTotal)
        .input('actorId', sql.Int, actor?.id || null)
        .input('actorName', sql.NVarChar(100), actor?.fullName || actor?.email || `Admin #${actor?.id || 'unknown'}`)
        .input('note', sql.NVarChar(500), String(notes || 'Nhập lô hàng').trim())
        .query(`
          INSERT INTO inventory_import_history
            (inventory_import_id, event_type, from_status, to_status, quantity_delta, actor_id, actor_name, note)
          VALUES (@inventoryImportId, N'RECEIVED', NULL, N'COMPLETED', @quantityDelta, @actorId, @actorName, @note)
        `);
      await transaction.commit();
      return { batchCode: cleanBatchCode, quantity: quantityTotal, totalCost: costTotal, itemCount: normalized.length };
    } catch (error) {
      await transaction.rollback().catch(() => {});
      throw error;
    }
  }
}

module.exports = AdminRepository;
