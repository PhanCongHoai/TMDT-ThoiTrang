const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const { query } = require('../config/db');

const palettes = {
  apparel: ['Đen Tuyền', 'Trắng Ngà', 'Xanh Navy', 'Đỏ Rượu'],
  bag: ['Đen Tuyền', 'Nâu Cognac', 'Trắng Ngà', 'Xanh Rêu'],
  shoe: ['Đen Tuyền', 'Nâu Cognac', 'Đỏ Rượu', 'Trắng Sữa'],
  accessory: ['Vàng Hoàng Gia', 'Bạc Ánh Kim', 'Đen Tuyền', 'Đỏ Rượu']
};

const normalizeLabel = value => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/\([^)]*\)/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

const slugCode = value => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/đ/g, 'd')
  .replace(/Đ/g, 'D')
  .replace(/[^a-zA-Z0-9]+/g, '')
  .toUpperCase()
  .slice(0, 8) || 'STD';

function getProductGroup(product) {
  const category = String(product.category_slug || '').toLowerCase();
  const name = String(product.name || '').toLowerCase();
  if (category === 'tui-xach') return 'bag';
  if (category === 'vest-blazer' || category === 'vay-dam' || category === 'ao-khoac') return 'apparel';
  if (category === 'giay-phu-kien' && /giày|giay|boots?|sandal|loafer|gót|got/.test(name)) return 'shoe';
  return 'accessory';
}

function getTargetSizes(product, group) {
  const name = String(product.name || '').toLowerCase();
  if (group === 'apparel') return ['S', 'M', 'L', 'XL'];
  if (group === 'bag') return ['Petite', 'Classic', 'Medium', 'Large'];
  if (group === 'shoe') return ['36', '37', '38', '39', '40', '41', '42'];
  if (/nhẫn|nhan/.test(name)) return ['7', '8', '9', '10'];
  if (/khăn|khan/.test(name)) return ['65x65 cm', '90x90 cm'];
  return ['Standard', 'Large'];
}

function getDefaultStock(group) {
  if (group === 'shoe') return 6;
  if (group === 'bag') return 5;
  if (group === 'accessory') return 5;
  return 8;
}

async function ensureVariant(product, variant, index) {
  const existing = await query(`
    SELECT TOP 1 id FROM product_variants
    WHERE product_id = @productId AND size = @size AND color = @color
  `, {
    productId: product.id,
    size: variant.size,
    color: variant.color
  });
  if (existing.recordset.length) return false;

  const sku = `AUR-${product.id}-${slugCode(variant.color)}-${slugCode(variant.size)}-${index + 1}`.slice(0, 50);
  await query(`
    INSERT INTO product_variants
      (product_id, size, color, stock_quantity, variant_price, sku)
    VALUES (@productId, @size, @color, @stock, @price, @sku)
  `, {
    productId: product.id,
    size: variant.size,
    color: variant.color,
    stock: variant.stock,
    price: Number(product.product_price || 0) + ({ S: 0, M: 20000, L: 40000, XL: 60000 }[String(variant.size).toUpperCase()] || 0),
    sku
  });
  return true;
}

async function normalizeAllProducts() {
  const productsResult = await query(`
    SELECT p.id, p.name,
      (SELECT MIN(pv.variant_price) FROM product_variants pv WHERE pv.product_id = p.id) AS product_price,
      c.slug AS category_slug
    FROM products p
    JOIN categories c ON c.id = p.category_id
    WHERE p.is_active = 1
    ORDER BY p.id
  `);

  let inserted = 0;
  for (const product of productsResult.recordset) {
    const variantsResult = await query(`
      SELECT id, size, color, stock_quantity
      FROM product_variants
      WHERE product_id = @productId
    `, { productId: product.id });

    const existingColors = [...new Set(variantsResult.recordset.map(variant => variant.color).filter(Boolean))];
    const group = getProductGroup(product);
    const palette = palettes[group];
    const colors = [...existingColors];
    for (const candidate of palette) {
      if (colors.length >= 2) break;
      if (!colors.some(color => normalizeLabel(color) === normalizeLabel(candidate))) colors.push(candidate);
    }
    while (colors.length < 2) colors.push(`Màu ${colors.length + 1}`);

    const sizes = getTargetSizes(product, group);
    const defaultStock = getDefaultStock(group);
    let productInserted = 0;
    let variantIndex = 0;

    for (const color of colors) {
      for (const size of sizes) {
        const added = await ensureVariant(product, { color, size, stock: defaultStock }, variantIndex++);
        if (added) {
          inserted += 1;
          productInserted += 1;
        }
      }
    }
    console.log(`[${product.id}] ${product.name}: ${colors.length} màu, ${sizes.length} size mục tiêu, thêm ${productInserted} biến thể`);
  }

  console.log(`\nĐã thêm tổng cộng ${inserted} biến thể mới cho ${productsResult.recordset.length} sản phẩm.`);
}

normalizeAllProducts()
  .then(() => process.exit(0))
  .catch(error => {
    console.error('[!] Không thể chuẩn hóa biến thể:', error.message);
    process.exit(1);
  });
