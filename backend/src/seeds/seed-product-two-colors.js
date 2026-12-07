const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const { query } = require('../config/db');

const product = {
  slug: 'ao-blazer-tailored-hai-mau-nhieu-size',
  name: 'Áo Blazer Tailored Hai Màu',
  description: 'Áo blazer phom Tailored thanh lịch, phù hợp đi làm, gặp gỡ đối tác và các sự kiện trang trọng. Sản phẩm có hai màu, mỗi màu hỗ trợ đầy đủ size S, M, L và XL.',
  defaultPrice: 14800000,
  tag: 'NEW ARRIVAL',
  material: 'Len Wool Blend cao cấp',
  fit: 'Tailored Fit',
  lining: 'Lụa Cupro thoáng mát',
  hardware: 'Khuy sừng tự nhiên',
  origin: 'Atelier AURALIÈ Đồng Khởi',
  image: 'assets/products/vest_2_black_blazer.jpg',
  variants: [
    { size: 'S', color: 'Đen Tuyền', stock: 8, sku: 'AUR-TWOCOLOR-BLK-S' },
    { size: 'M', color: 'Đen Tuyền', stock: 12, sku: 'AUR-TWOCOLOR-BLK-M' },
    { size: 'L', color: 'Đen Tuyền', stock: 10, sku: 'AUR-TWOCOLOR-BLK-L' },
    { size: 'XL', color: 'Đen Tuyền', stock: 5, sku: 'AUR-TWOCOLOR-BLK-XL' },
    { size: 'S', color: 'Beige Sand', stock: 6, sku: 'AUR-TWOCOLOR-BEI-S' },
    { size: 'M', color: 'Beige Sand', stock: 10, sku: 'AUR-TWOCOLOR-BEI-M' },
    { size: 'L', color: 'Beige Sand', stock: 8, sku: 'AUR-TWOCOLOR-BEI-L' },
    { size: 'XL', color: 'Beige Sand', stock: 4, sku: 'AUR-TWOCOLOR-BEI-XL' }
  ]
};

async function seedProduct() {
  const categoryResult = await query(
    `SELECT TOP 1 id FROM categories WHERE slug = @slug AND COALESCE(is_active, 1) = 1`,
    { slug: 'vest-blazer' }
  );
  if (!categoryResult.recordset.length) {
    throw new Error('Không tìm thấy danh mục vest-blazer.');
  }
  const categoryId = categoryResult.recordset[0].id;

  const existingResult = await query(
    `SELECT TOP 1 id FROM products WHERE slug = @slug`,
    { slug: product.slug }
  );

  let productId;
  if (existingResult.recordset.length) {
    productId = existingResult.recordset[0].id;
    console.log(`[=] Sản phẩm đã tồn tại: ${productId} - ${product.name}`);
  } else {
    const inserted = await query(`
      INSERT INTO products
        (name, slug, description, category_id, tag, material, fit, lining, hardware, origin, is_active)
      OUTPUT INSERTED.id
      VALUES
        (@name, @slug, @description, @categoryId, @tag, @material, @fit, @lining, @hardware, @origin, 1)
    `, {
      name: product.name,
      slug: product.slug,
      description: product.description,
      categoryId,
      tag: product.tag,
      material: product.material,
      fit: product.fit,
      lining: product.lining,
      hardware: product.hardware,
      origin: product.origin
    });
    productId = inserted.recordset[0].id;
    console.log(`[+] Đã tạo sản phẩm: ${productId} - ${product.name}`);
  }

  const imageResult = await query(
    `SELECT TOP 1 id FROM product_images WHERE product_id = @productId AND is_thumbnail = 1`,
    { productId }
  );
  if (!imageResult.recordset.length) {
    await query(`
      INSERT INTO product_images (product_id, image_url, is_thumbnail)
      VALUES (@productId, @imageUrl, 1)
    `, { productId, imageUrl: product.image });
  }

  for (const variant of product.variants) {
    const existingVariant = await query(`
      SELECT TOP 1 id FROM product_variants
      WHERE product_id = @productId AND size = @size AND color = @color
    `, {
      productId,
      size: variant.size,
      color: variant.color
    });

    if (!existingVariant.recordset.length) {
      await query(`
        INSERT INTO product_variants
          (product_id, size, color, stock_quantity, variant_price, sku)
        VALUES (@productId, @size, @color, @stock, @price, @sku)
      `, {
        productId,
        size: variant.size,
        color: variant.color,
        stock: variant.stock,
        price: product.defaultPrice + ({ S: 0, M: 20000, L: 40000, XL: 60000 }[String(variant.size).toUpperCase()] || 0),
        sku: variant.sku
      });
      console.log(`[+] Variant ${variant.color} / ${variant.size}`);
    }
  }

  const verification = await query(`
    SELECT p.id, p.name, v.color, v.size, v.stock_quantity, v.sku
    FROM products p
    JOIN product_variants v ON v.product_id = p.id
    WHERE p.id = @productId
    ORDER BY v.color, CASE v.size WHEN 'S' THEN 1 WHEN 'M' THEN 2 WHEN 'L' THEN 3 WHEN 'XL' THEN 4 ELSE 5 END
  `, { productId });

  console.log('\n=== Kiểm tra sản phẩm và biến thể ===');
  console.table(verification.recordset);
  console.log(`Tổng biến thể: ${verification.recordset.length}`);
}

seedProduct()
  .then(() => process.exit(0))
  .catch(error => {
    console.error('[!] Không thể tạo sản phẩm:', error.message);
    process.exit(1);
  });
