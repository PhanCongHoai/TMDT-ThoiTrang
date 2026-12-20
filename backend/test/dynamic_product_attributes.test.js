const assert = require('node:assert/strict');
const { sql, poolPromise, query } = require('../src/config/db');
const ProductRepository = require('../src/modules/products/products.repository');

async function main() {
  const pool = await poolPromise;
  const before = await query('SELECT COUNT(*) AS total FROM category_attributes');
  const transaction = new sql.Transaction(pool);
  let attributeId;

  try {
    await transaction.begin();
    const code = `__test_dynamic_${Date.now()}`;
    const attrResult = await new sql.Request(transaction)
      .input('categoryId', sql.Int, 1)
      .input('code', sql.NVarChar(100), code)
      .input('name', sql.NVarChar(150), 'Thuộc tính kiểm thử động')
      .query(`
        INSERT INTO category_attributes
          (category_id, attribute_code, attribute_name, data_type, is_required, is_active, sort_order)
        OUTPUT INSERTED.id
        VALUES (@categoryId, @code, @name, 'text', 1, 1, 999)
      `);
    attributeId = attrResult.recordset[0].id;

    await ProductRepository.saveProductAttributes(transaction, {
      productId: 1,
      categoryId: 1,
      attributes: [{ attributeId, value: 'Giá trị thuộc tính động' }],
      replace: false,
      enforceRequired: true
    });

    const stored = await new sql.Request(transaction)
      .input('productId', sql.Int, 1)
      .input('attributeId', sql.Int, attributeId)
      .query(`
        SELECT ca.attribute_name, pav.value_text
        FROM product_attribute_values pav
        JOIN category_attributes ca ON ca.id = pav.attribute_id
        WHERE pav.product_id = @productId AND pav.attribute_id = @attributeId
      `);

    assert.equal(stored.recordset.length, 1);
    assert.equal(stored.recordset[0].attribute_name, 'Thuộc tính kiểm thử động');
    assert.equal(stored.recordset[0].value_text, 'Giá trị thuộc tính động');

    await transaction.rollback();
    const after = await query('SELECT COUNT(*) AS total FROM category_attributes');
    assert.equal(Number(after.recordset[0].total), Number(before.recordset[0].total));
    console.log('PASS dynamic category attribute definition/value saved and rolled back cleanly');
  } catch (error) {
    if (transaction._aborted !== true) await transaction.rollback().catch(() => {});
    throw error;
  } finally {
    await pool.close();
  }
}

main().catch(error => {
  console.error('FAIL dynamic product attributes:', error);
  process.exitCode = 1;
});
