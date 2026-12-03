const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const { query } = require('../config/db');

async function updateShoesCategory() {
  const category = await query(
    `SELECT TOP 1 id, name, slug FROM categories WHERE slug = @slug`,
    { slug: 'giay-phu-kien' }
  );
  if (!category.recordset.length) {
    throw new Error('Không tìm thấy danh mục giay-phu-kien.');
  }

  const categoryId = category.recordset[0].id;
  const accessories = await query(`
    SELECT id, name
    FROM products
    WHERE category_id = @categoryId
      AND is_active = 1
      AND (
        name LIKE N'%Nhẫn%'
        OR name LIKE N'%Khăn%'
        OR name LIKE N'%Khuy Măng Sét%'
        OR name LIKE N'%Cặp Khuy%'
      )
  `, { categoryId });

  if (accessories.recordset.length) {
    const ids = accessories.recordset.map(item => item.id);
    for (const id of ids) {
      await query(`UPDATE products SET is_active = 0 WHERE id = @id`, { id });
    }
  }

  await query(`
    UPDATE categories
    SET name = N'Giày',
        description = N'Boots da bò, giày Loafer, giày cao gót và sandal cao cấp'
    WHERE id = @categoryId
  `, { categoryId });

  const remaining = await query(`
    SELECT p.id, p.name
    FROM products p
    WHERE p.category_id = @categoryId AND p.is_active = 1
    ORDER BY p.id
  `, { categoryId });

  console.log(`Đã đổi tên danh mục: ${category.recordset[0].name} -> Giày`);
  console.log('Đã ẩn khỏi catalog:');
  console.table(accessories.recordset);
  console.log('Sản phẩm còn lại trong danh mục Giày:');
  console.table(remaining.recordset);
}

updateShoesCategory()
  .then(() => process.exit(0))
  .catch(error => {
    console.error('[!] Không thể cập nhật danh mục:', error.message);
    process.exit(1);
  });
