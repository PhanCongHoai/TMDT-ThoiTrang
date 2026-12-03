require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });

const { query } = require('../src/config/db');

// Đồng bộ các dữ liệu storefront đã bị lệch sau các lần seed trước.
// Không xóa bản ghi: sản phẩm/phân loại cũ được đánh dấu inactive để có thể khôi phục.
const PRICE_FIXES = [
  { id: 1, price: 15800000 },
  { id: 2, price: 16500000 },
  { id: 5, price: 18500000 }
];

async function fixStorefrontData() {
  const inactiveAccessories = await query(`
    UPDATE products
    SET is_active = 0
    WHERE category_id = (SELECT TOP 1 id FROM categories WHERE slug = 'tui-xach')
      AND is_active = 1;
    SELECT @@ROWCOUNT AS affected;
  `);

  await query(`
    UPDATE categories
    SET is_active = 0
    WHERE slug = 'tui-xach';

    UPDATE categories
    SET name = N'Giày',
        description = N'Boots da bò, giày Loafer, giày cao gót và sandal cao cấp',
        is_active = 1
    WHERE slug = 'giay-phu-kien';
  `);

  for (const fix of PRICE_FIXES) {
    await query(`
      UPDATE products
      SET base_price = @price
      WHERE id = @id AND base_price < 100000;

      UPDATE product_variants
      SET variant_price = @price
      WHERE product_id = @id AND (variant_price IS NULL OR variant_price < 100000);
    `, fix);
  }

  const summary = await query(`
    SELECT p.id, p.name, p.base_price, p.is_active, c.name AS category
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
    WHERE p.id IN (1, 2, 5)
    ORDER BY p.id;
  `);

  console.log('Đã ẩn sản phẩm túi xách:', inactiveAccessories.recordsets?.[1]?.[0]?.affected ?? 0);
  console.table(summary.recordset);
}

fixStorefrontData()
  .then(() => process.exit(0))
  .catch(error => {
    console.error('[fix_storefront_data] Không thể cập nhật dữ liệu:', error.message);
    process.exit(1);
  });
