const { randomUUID } = require('node:crypto');
const { sql, poolPromise } = require('../../config/db');

let trackingAvailable = null;

async function hasTrackingTables(transaction) {
  if (trackingAvailable === true) return true;
  const request = transaction ? new sql.Request(transaction) : new sql.Request(await poolPromise);
  const result = await request.query(`
    SELECT CASE WHEN OBJECT_ID('dbo.inventory_units', 'U') IS NOT NULL
                     AND OBJECT_ID('dbo.inventory_unit_allocations', 'U') IS NOT NULL
                THEN 1 ELSE 0 END AS enabled
  `);
  trackingAvailable = Boolean(result.recordset[0]?.enabled);
  return trackingAvailable;
}

function normalizedQuantity(value) {
  const quantity = Number(value);
  return Number.isInteger(quantity) && quantity > 0 ? quantity : 0;
}

function unitCodeBase(sku, variantId) {
  const base = String(sku || `VARIANT-${variantId}`)
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || `VARIANT-${variantId}`;
  return base.slice(0, 72);
}

function newUnitCode(sku, variantId) {
  return `${unitCodeBase(sku, variantId)}-U-${randomUUID().replace(/-/g, '').slice(0, 20).toUpperCase()}`.slice(0, 100);
}

async function addEvent(transaction, {
  unitId,
  variantId,
  eventType,
  fromStatus = null,
  toStatus,
  inventoryImportId = null,
  orderId = null,
  orderItemId = null,
  sourceType = null,
  sourceRef = null,
  note = null,
  actorId = null
}) {
  await new sql.Request(transaction)
    .input('unitId', sql.BigInt, unitId)
    .input('variantId', sql.Int, variantId)
    .input('eventType', sql.NVarChar(30), eventType)
    .input('fromStatus', sql.NVarChar(20), fromStatus)
    .input('toStatus', sql.NVarChar(20), toStatus)
    .input('inventoryImportId', sql.Int, inventoryImportId)
    .input('orderId', sql.Int, orderId)
    .input('orderItemId', sql.Int, orderItemId)
    .input('sourceType', sql.NVarChar(50), sourceType)
    .input('sourceRef', sql.NVarChar(100), sourceRef)
    .input('note', sql.NVarChar(500), note)
    .input('actorId', sql.Int, actorId)
    .query(`
      INSERT INTO dbo.inventory_unit_events
        (unit_id, variant_id, event_type, from_status, to_status, inventory_import_id,
         order_id, order_item_id, source_type, source_ref, note, actor_id)
      VALUES
        (@unitId, @variantId, @eventType, @fromStatus, @toStatus, @inventoryImportId,
         @orderId, @orderItemId, @sourceType, @sourceRef, @note, @actorId)
    `);
}

class InventoryUnitsRepository {
  static async isEnabled(transaction) {
    return hasTrackingTables(transaction);
  }

  static async receiveUnits(transaction, {
    variantId,
    quantity,
    inventoryImportId = null,
    costPrice = null,
    sourceType = 'INVENTORY_BATCH',
    sourceRef = null,
    note = 'Nhập kho đơn vị sản phẩm',
    actorId = null
  }) {
    const count = normalizedQuantity(quantity);
    if (!count || !(await hasTrackingTables(transaction))) return [];

    const variantRes = await new sql.Request(transaction)
      .input('variantId', sql.Int, Number(variantId))
      .query('SELECT id, sku, cost_price FROM product_variants WITH (UPDLOCK, ROWLOCK) WHERE id = @variantId');
    const variant = variantRes.recordset[0];
    if (!variant) throw new Error(`Không tìm thấy biến thể #${variantId} để tạo đơn vị tồn kho.`);

    const created = [];
    for (let index = 0; index < count; index += 1) {
      let inserted = null;
      for (let attempt = 0; attempt < 3 && !inserted; attempt += 1) {
        const code = newUnitCode(variant.sku, variant.id);
        try {
          const result = await new sql.Request(transaction)
            .input('unitCode', sql.NVarChar(100), code)
            .input('variantId', sql.Int, variant.id)
            .input('inventoryImportId', sql.Int, inventoryImportId)
            .input('costPrice', sql.Decimal(18, 2), costPrice === null || costPrice === undefined
              ? (variant.cost_price === null || variant.cost_price === undefined ? null : Number(variant.cost_price))
              : Number(costPrice))
            .query(`
              INSERT INTO dbo.inventory_units
                (unit_code, variant_id, inventory_import_id, status, cost_price)
              OUTPUT INSERTED.id, INSERTED.unit_code
              VALUES (@unitCode, @variantId, @inventoryImportId, N'AVAILABLE', @costPrice)
            `);
          inserted = result.recordset[0];
        } catch (error) {
          if (error.number !== 2601 && error.number !== 2627) throw error;
        }
      }
      if (!inserted) throw new Error('Không thể tạo mã đơn vị tồn kho duy nhất.');
      created.push(inserted);
      await addEvent(transaction, {
        unitId: inserted.id,
        variantId: variant.id,
        eventType: 'RECEIVE',
        toStatus: 'AVAILABLE',
        inventoryImportId,
        sourceType,
        sourceRef,
        note,
        actorId
      });
    }
    return created;
  }

  static async reserveUnits(transaction, item, { sourceType = 'ORDER', sourceRef, actorId = null } = {}) {
    const count = normalizedQuantity(item?.quantity);
    if (!count || !item?.variant_id || !(await hasTrackingTables(transaction))) return [];

    const lineNo = Number.isInteger(Number(item.line_no)) ? Number(item.line_no) : null;
    const available = await new sql.Request(transaction)
      .input('variantId', sql.Int, Number(item.variant_id))
      .input('quantity', sql.Int, count)
      .query(`
        SELECT TOP (@quantity) iu.id, iu.unit_code, iu.variant_id
        FROM dbo.inventory_units iu WITH (UPDLOCK, READPAST, ROWLOCK)
        WHERE iu.variant_id = @variantId AND iu.status = N'AVAILABLE'
        ORDER BY iu.id
      `);
    if (available.recordset.length < count) {
      throw new Error(`Không đủ đơn vị vật lý của SKU ${item.sku || item.variant_id} để giữ kho.`);
    }

    const reserved = [];
    for (const unit of available.recordset) {
      const changed = await new sql.Request(transaction)
        .input('unitId', sql.BigInt, unit.id)
        .query(`
          UPDATE dbo.inventory_units
          SET status = N'RESERVED', updated_at = SYSUTCDATETIME()
          WHERE id = @unitId AND status = N'AVAILABLE'
        `);
      if (changed.rowsAffected[0] !== 1) throw new Error(`Đơn vị ${unit.unit_code} vừa được giữ bởi giao dịch khác.`);

      const allocation = await new sql.Request(transaction)
        .input('unitId', sql.BigInt, unit.id)
        .input('orderId', sql.Int, null)
        .input('orderItemId', sql.Int, null)
        .input('reservationRef', sql.NVarChar(100), sourceRef || null)
        .input('sourceType', sql.NVarChar(50), sourceType)
        .input('lineNo', sql.Int, lineNo)
        .query(`
          INSERT INTO dbo.inventory_unit_allocations
            (unit_id, order_id, order_item_id, reservation_ref, source_type, line_no, allocation_status)
          OUTPUT INSERTED.id
          VALUES (@unitId, @orderId, @orderItemId, @reservationRef, @sourceType, @lineNo, N'RESERVED')
        `);
      reserved.push({ id: unit.id, unit_code: unit.unit_code, allocation_id: allocation.recordset[0].id });
      await addEvent(transaction, {
        unitId: unit.id,
        variantId: unit.variant_id,
        eventType: 'RESERVE',
        fromStatus: 'AVAILABLE',
        toStatus: 'RESERVED',
        sourceType,
        sourceRef,
        note: 'Giữ đơn vị vật lý khi đặt hàng',
        actorId
      });
    }
    return reserved;
  }

  static async attachReservationByItemIds(transaction, { sourceRef, orderId, itemBindings = [], sourceType = null }) {
    if (!sourceRef || !(await hasTrackingTables(transaction))) return;
    for (const binding of itemBindings) {
      const request = new sql.Request(transaction)
        .input('sourceRef', sql.NVarChar(100), sourceRef)
        .input('orderId', sql.Int, orderId)
        .input('orderItemId', sql.Int, binding.orderItemId)
        .input('lineNo', sql.Int, binding.lineNo);
      if (sourceType) request.input('sourceType', sql.NVarChar(50), sourceType);
      await request.query(`
        UPDATE dbo.inventory_unit_allocations
        SET order_id = @orderId, order_item_id = @orderItemId
        WHERE reservation_ref = @sourceRef
          AND allocation_status = N'RESERVED'
          AND order_id IS NULL
          AND line_no = @lineNo
          ${sourceType ? 'AND source_type = @sourceType' : ''}
      `);
    }
  }

  static async releaseReservation(transaction, { sourceRef = null, orderId = null, reason = 'Giải phóng giữ kho', sourceType = null, actorId = null } = {}) {
    if (!(await hasTrackingTables(transaction))) return 0;
    const request = new sql.Request(transaction)
      .input('sourceRef', sql.NVarChar(100), sourceRef)
      .input('orderId', sql.Int, orderId);
    if (sourceType) request.input('sourceType', sql.NVarChar(50), sourceType);
    const result = await request.query(`
      SELECT a.id AS allocation_id, a.unit_id, a.order_id, a.order_item_id,
             iu.variant_id, iu.status, iu.unit_code
      FROM dbo.inventory_unit_allocations a WITH (UPDLOCK, ROWLOCK)
      JOIN dbo.inventory_units iu WITH (UPDLOCK, ROWLOCK) ON iu.id = a.unit_id
       WHERE a.allocation_status IN (N'RESERVED', N'SOLD')
        AND (${sourceRef ? 'a.reservation_ref = @sourceRef' : '1 = 0'}
             OR ${orderId ? 'a.order_id = @orderId' : '1 = 0'})
        ${sourceType ? 'AND a.source_type = @sourceType' : ''}
    `);
    for (const row of result.recordset) {
      await new sql.Request(transaction).input('allocationId', sql.BigInt, row.allocation_id)
        .query(`
          UPDATE dbo.inventory_unit_allocations
          SET allocation_status = N'RELEASED', released_at = SYSUTCDATETIME()
          WHERE id = @allocationId AND allocation_status IN (N'RESERVED', N'SOLD')
        `);
      await new sql.Request(transaction).input('unitId', sql.BigInt, row.unit_id)
        .query(`
          UPDATE dbo.inventory_units
          SET status = N'AVAILABLE', updated_at = SYSUTCDATETIME()
           WHERE id = @unitId AND status IN (N'RESERVED', N'SOLD')
        `);
      await addEvent(transaction, {
        unitId: row.unit_id,
        variantId: row.variant_id,
         eventType: 'RELEASE',
         fromStatus: row.status,
        toStatus: 'AVAILABLE',
        orderId: row.order_id,
        orderItemId: row.order_item_id,
        sourceType: sourceType || 'ORDER',
        sourceRef,
         note: reason,
        actorId
      });
    }
    return result.recordset.length;
  }

  static async markOrderSold(transaction, { orderId, actorId = null } = {}) {
    if (!(await hasTrackingTables(transaction))) return 0;
    const result = await new sql.Request(transaction)
      .input('orderId', sql.Int, orderId)
      .query(`
        SELECT a.id AS allocation_id, a.unit_id, a.order_item_id,
               iu.variant_id, iu.status, iu.unit_code
        FROM dbo.inventory_unit_allocations a WITH (UPDLOCK, ROWLOCK)
        JOIN dbo.inventory_units iu WITH (UPDLOCK, ROWLOCK) ON iu.id = a.unit_id
        WHERE a.order_id = @orderId AND a.allocation_status = N'RESERVED'
      `);
    for (const row of result.recordset) {
      await new sql.Request(transaction).input('allocationId', sql.BigInt, row.allocation_id)
        .query(`
          UPDATE dbo.inventory_unit_allocations
          SET allocation_status = N'SOLD', sold_at = SYSUTCDATETIME()
          WHERE id = @allocationId AND allocation_status = N'RESERVED'
        `);
      await new sql.Request(transaction).input('unitId', sql.BigInt, row.unit_id)
        .query(`
          UPDATE dbo.inventory_units
          SET status = N'SOLD', updated_at = SYSUTCDATETIME()
          WHERE id = @unitId AND status = N'RESERVED'
        `);
      await addEvent(transaction, {
        unitId: row.unit_id,
        variantId: row.variant_id,
        eventType: 'EXPORT',
        fromStatus: 'RESERVED',
        toStatus: 'SOLD',
        orderId,
        orderItemId: row.order_item_id,
        sourceType: 'ORDER',
        note: 'Xác nhận đơn hàng và xuất kho',
        actorId
      });
    }
    return result.recordset.length;
  }

  static async writeOffUnits(transaction, { variantId, quantity, eventType = 'WRITE_OFF', sourceType = 'INVENTORY_ADJUST', sourceRef = null, note = null, actorId = null } = {}) {
    const count = normalizedQuantity(quantity);
    if (!count || !(await hasTrackingTables(transaction))) return [];
    const available = await new sql.Request(transaction)
      .input('variantId', sql.Int, Number(variantId))
      .input('quantity', sql.Int, count)
      .query(`
        SELECT TOP (@quantity) id, variant_id, unit_code
        FROM dbo.inventory_units WITH (UPDLOCK, READPAST, ROWLOCK)
        WHERE variant_id = @variantId AND status = N'AVAILABLE'
        ORDER BY id
      `);
    if (available.recordset.length < count) {
      throw new Error(`Không đủ đơn vị AVAILABLE của biến thể #${variantId} để xuất/hao hụt.`);
    }
    for (const unit of available.recordset) {
      await new sql.Request(transaction).input('unitId', sql.BigInt, unit.id)
        .query(`UPDATE dbo.inventory_units SET status = N'WRITTEN_OFF', updated_at = SYSUTCDATETIME() WHERE id = @unitId AND status = N'AVAILABLE'`);
      await addEvent(transaction, {
        unitId: unit.id,
        variantId: unit.variant_id,
        eventType,
        fromStatus: 'AVAILABLE',
        toStatus: 'WRITTEN_OFF',
        sourceType,
        sourceRef,
        note,
        actorId
      });
    }
    return available.recordset;
  }

  static async returnUnits({ unitCodes = [], orderId = null, restock = true, actorId = null, note = 'Hoàn hàng về kho' } = {}) {
    const codes = [...new Set((Array.isArray(unitCodes) ? unitCodes : [unitCodes])
      .map(code => String(code || '').trim())
      .filter(Boolean))];
    if (!codes.length || codes.length > 200) throw new Error('Danh sách mã unit hoàn kho phải có từ 1 đến 200 mã.');
    const transaction = new sql.Transaction(await poolPromise);
    await transaction.begin();
    try {
      if (!(await hasTrackingTables(transaction))) throw new Error('Chưa cài migration truy vết từng đơn vị tồn kho.');
      const returned = [];
      const stockByVariant = new Map();
      for (const unitCode of codes) {
        const result = await new sql.Request(transaction)
          .input('unitCode', sql.NVarChar(100), unitCode)
          .query(`
            SELECT TOP (1) iu.id, iu.unit_code, iu.variant_id, iu.status,
                   pv.product_id, a.id AS allocation_id, a.order_id, a.order_item_id,
                   a.allocation_status, o.order_code
            FROM dbo.inventory_units iu WITH (UPDLOCK, ROWLOCK)
            JOIN dbo.product_variants pv ON pv.id = iu.variant_id
            OUTER APPLY (
              SELECT TOP (1) a.id, a.order_id, a.order_item_id, a.allocation_status
              FROM dbo.inventory_unit_allocations a WITH (UPDLOCK, ROWLOCK)
              WHERE a.unit_id = iu.id
              ORDER BY a.id DESC
            ) a
            LEFT JOIN dbo.orders o ON o.id = a.order_id
            WHERE iu.unit_code = @unitCode
          `);
        const unit = result.recordset[0];
        if (!unit) throw new Error(`Không tìm thấy mã unit ${unitCode}.`);
        if (unit.status !== 'SOLD' || unit.allocation_status !== 'SOLD') {
          throw new Error(`Unit ${unitCode} không ở trạng thái SOLD để hoàn kho.`);
        }
        if (orderId && Number(unit.order_id) !== Number(orderId)) {
          throw new Error(`Unit ${unitCode} không thuộc đơn hàng yêu cầu.`);
        }

        await new sql.Request(transaction)
          .input('allocationId', sql.BigInt, unit.allocation_id)
          .query(`
            UPDATE dbo.inventory_unit_allocations
            SET allocation_status = N'RETURNED', returned_at = SYSUTCDATETIME()
            WHERE id = @allocationId AND allocation_status = N'SOLD'
          `);
        await new sql.Request(transaction)
          .input('unitId', sql.BigInt, unit.id)
          .input('status', sql.NVarChar(20), restock ? 'AVAILABLE' : 'RETURNED')
          .query(`
            UPDATE dbo.inventory_units
            SET status = @status, updated_at = SYSUTCDATETIME()
            WHERE id = @unitId AND status = N'SOLD'
          `);
        await addEvent(transaction, {
          unitId: unit.id,
          variantId: unit.variant_id,
          eventType: 'RETURN',
          fromStatus: 'SOLD',
          toStatus: restock ? 'AVAILABLE' : 'RETURNED',
          orderId: unit.order_id,
          orderItemId: unit.order_item_id,
          sourceType: 'RETURN',
          sourceRef: unit.order_code || unitCode,
          note,
          actorId
        });
        returned.push({ unit_code: unit.unit_code, variant_id: unit.variant_id, order_id: unit.order_id, restocked: restock });
        if (restock) {
          const current = stockByVariant.get(Number(unit.variant_id)) || { productId: unit.product_id, quantity: 0 };
          current.quantity += 1;
          stockByVariant.set(Number(unit.variant_id), current);
        }
      }

      for (const [variantId, details] of stockByVariant.entries()) {
        const stock = await new sql.Request(transaction)
          .input('variantId', sql.Int, variantId)
          .input('quantity', sql.Int, details.quantity)
          .query(`
            UPDATE product_variants WITH (UPDLOCK, ROWLOCK)
            SET stock_quantity = stock_quantity + @quantity
            OUTPUT DELETED.stock_quantity AS stock_before, INSERTED.stock_quantity AS stock_after
            WHERE id = @variantId
          `);
        const row = stock.recordset[0];
        if (row) {
          await new sql.Request(transaction)
            .input('variantId', sql.Int, variantId)
            .input('productId', sql.Int, details.productId)
            .input('delta', sql.Int, details.quantity)
            .input('before', sql.Int, row.stock_before)
            .input('after', sql.Int, row.stock_after)
            .input('sourceRef', sql.NVarChar(100), `UNIT-RETURN-${variantId}`)
            .input('note', sql.NVarChar(500), note)
            .input('actorId', sql.Int, actorId)
            .query(`
              IF OBJECT_ID('dbo.inventory_movements', 'U') IS NOT NULL
                INSERT INTO dbo.inventory_movements
                  (variant_id, product_id, movement_type, quantity_delta, stock_before, stock_after, source_type, source_ref, note, actor_id)
                VALUES (@variantId, @productId, N'RETURN', @delta, @before, @after, N'UNIT_RETURN', @sourceRef, @note, @actorId)
            `);
        }
      }
      await transaction.commit();
      return returned;
    } catch (error) {
      await transaction.rollback().catch(() => {});
      throw error;
    }
  }

  static async list({ variantId, status, unitCode, orderCode, page = 1, limit = 50 } = {}) {
    const pool = await poolPromise;
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));
    const request = pool.request()
      .input('variantId', sql.Int, variantId ? Number(variantId) : null)
      .input('status', sql.NVarChar(20), status ? String(status).trim().toUpperCase() : null)
      .input('unitCode', sql.NVarChar(100), unitCode ? `%${String(unitCode).trim()}%` : null)
      .input('orderCode', sql.NVarChar(50), orderCode ? `%${String(orderCode).trim().toUpperCase()}%` : null)
      .input('offset', sql.Int, (safePage - 1) * safeLimit)
      .input('limit', sql.Int, safeLimit);
    const result = await request.query(`
      SELECT iu.id, iu.unit_code, iu.variant_id, iu.inventory_import_id, iu.status,
             iu.cost_price, iu.received_at, iu.updated_at,
             pv.sku, pv.size, pv.color, p.id AS product_id, p.name AS product_name,
             activeAlloc.order_id, activeAlloc.order_item_id, activeAlloc.allocation_status,
             activeAlloc.reservation_ref, activeAlloc.order_code
      FROM dbo.inventory_units iu
      JOIN dbo.product_variants pv ON pv.id = iu.variant_id
      JOIN dbo.products p ON p.id = pv.product_id
      OUTER APPLY (
        SELECT TOP (1) a.order_id, a.order_item_id, a.allocation_status,
               a.reservation_ref, o.order_code
        FROM dbo.inventory_unit_allocations a
        LEFT JOIN dbo.orders o ON o.id = a.order_id
        WHERE a.unit_id = iu.id
        ORDER BY a.id DESC
      ) activeAlloc
      WHERE (@variantId IS NULL OR iu.variant_id = @variantId)
        AND (@status IS NULL OR iu.status = @status)
        AND (@unitCode IS NULL OR iu.unit_code LIKE @unitCode)
        AND (@orderCode IS NULL OR activeAlloc.order_code LIKE @orderCode)
      ORDER BY iu.id DESC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;

      SELECT COUNT(*) AS total
      FROM dbo.inventory_units iu
      OUTER APPLY (
        SELECT TOP (1) a.order_id, o.order_code
        FROM dbo.inventory_unit_allocations a
        LEFT JOIN dbo.orders o ON o.id = a.order_id
        WHERE a.unit_id = iu.id
        ORDER BY a.id DESC
      ) activeAlloc
      WHERE (@variantId IS NULL OR iu.variant_id = @variantId)
        AND (@status IS NULL OR iu.status = @status)
        AND (@unitCode IS NULL OR iu.unit_code LIKE @unitCode)
        AND (@orderCode IS NULL OR activeAlloc.order_code LIKE @orderCode)
    `);
    return {
      items: result.recordsets[0] || [],
      total: Number(result.recordsets[1]?.[0]?.total || 0),
      page: safePage,
      limit: safeLimit
    };
  }

  static async history(unitCode) {
    const result = await new sql.Request(await poolPromise)
      .input('unitCode', sql.NVarChar(100), String(unitCode || '').trim())
      .query(`
        SELECT iu.*, pv.sku, pv.size, pv.color, p.id AS product_id, p.name AS product_name
        FROM dbo.inventory_units iu
        JOIN dbo.product_variants pv ON pv.id = iu.variant_id
        JOIN dbo.products p ON p.id = pv.product_id
        WHERE iu.unit_code = @unitCode;

        SELECT e.*, o.order_code
        FROM dbo.inventory_unit_events e
        LEFT JOIN dbo.orders o ON o.id = e.order_id
        JOIN dbo.inventory_units iu ON iu.id = e.unit_id
        WHERE iu.unit_code = @unitCode
        ORDER BY e.created_at, e.id;
      `);
    if (!result.recordsets[0]?.[0]) return null;
    return { unit: result.recordsets[0][0], events: result.recordsets[1] || [] };
  }
}

module.exports = InventoryUnitsRepository;
