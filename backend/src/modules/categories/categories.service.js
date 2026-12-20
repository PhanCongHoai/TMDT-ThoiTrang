const { query } = require('../../config/db');
const { generateSlug } = require('../../utils/slug');
const { parsePagination, buildPaginationMeta } = require('../../utils/pagination');

class CategoryService {
  static _attributeOptions(value) {
    if (!value) return [];
    if (Array.isArray(value)) return value.map(item => String(item).trim()).filter(Boolean).slice(0, 100);
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map(item => String(item).trim()).filter(Boolean).slice(0, 100) : [];
    } catch {
      return [];
    }
  }

  static _mapAttribute(row) {
    return {
      ...row,
      is_active: Boolean(row.is_active),
      is_required: Boolean(row.is_required),
      is_filterable: Boolean(row.is_filterable),
      is_system: Boolean(row.is_system),
      options: this._attributeOptions(row.options_json)
    };
  }

  /**
   * Lấy danh sách danh mục kèm số lượng sản phẩm.
   * Công khai mặc định chỉ trả danh mục đang bật (is_active = 1) và còn sản phẩm hoạt động.
   */
  static async getAll({ includeEmpty = false, includeInactive = false } = {}) {
    const res = await query(`
      SELECT c.id, c.name, c.slug, c.description, CAST(COALESCE(c.is_active, 1) AS BIT) AS is_active,
             COUNT(p.id) AS product_count
      FROM categories c
      LEFT JOIN products p ON c.id = p.category_id ${includeInactive ? '' : 'AND p.is_active = 1'}
      ${includeInactive ? '' : 'WHERE COALESCE(c.is_active, 1) = 1'}
      GROUP BY c.id, c.name, c.slug, c.description, c.is_active
      ${includeEmpty ? '' : 'HAVING COUNT(p.id) > 0'}
      ORDER BY c.id ASC
    `);
    return res.recordset;
  }

  static async getAdminPaginated({ page = 1, limit = 10 } = {}) {
    const pg = parsePagination({ page, limit }, 10, 100);
    const countRes = await query(`SELECT COUNT(*) AS total FROM categories`);
    const total = Number(countRes.recordset[0]?.total || 0);
    const res = await query(`
      SELECT c.id, c.name, c.slug, c.description, CAST(COALESCE(c.is_active, 1) AS BIT) AS is_active,
             COUNT(p.id) AS product_count
      FROM categories c
      LEFT JOIN products p ON c.id = p.category_id
      GROUP BY c.id, c.name, c.slug, c.description, c.is_active
      ORDER BY c.id ASC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
    `, { offset: pg.offset, limit: pg.limit });
    return {
      items: res.recordset,
      pagination: buildPaginationMeta(total, pg.page, pg.limit)
    };
  }

  /**
   * Lấy chi tiết 1 danh mục theo ID
   */
  static async getById(id) {
    const res = await query(`
      SELECT c.id, c.name, c.slug, c.description, CAST(COALESCE(c.is_active, 1) AS BIT) AS is_active,
             COUNT(p.id) AS product_count
      FROM categories c
      LEFT JOIN products p ON c.id = p.category_id
      WHERE c.id = @id
      GROUP BY c.id, c.name, c.slug, c.description, c.is_active
    `, { id });
    return res.recordset[0] || null;
  }

  static async getAttributes(categoryId, { includeInactive = false, includeSystem = true } = {}) {
    const result = await query(`
      SELECT id, category_id, attribute_code, attribute_name, data_type, options_json,
             is_required, is_filterable, is_system, sort_order, is_active, created_at, updated_at
      FROM category_attributes
      WHERE category_id = @categoryId
        ${includeInactive ? '' : 'AND is_active = 1'}
        ${includeSystem ? '' : 'AND is_system = 0'}
      ORDER BY sort_order ASC, id ASC
    `, { categoryId });
    return result.recordset.map(row => this._mapAttribute(row));
  }

  static async createAttribute(categoryId, { code, name, dataType = 'text', options = [], isRequired = false, isFilterable = false, sortOrder = 0 }) {
    const category = await this.getById(categoryId);
    if (!category) throw Object.assign(new Error('Không tìm thấy danh mục.'), { statusCode: 404 });

    const cleanName = typeof name === 'string' ? name.trim() : '';
    if (!cleanName || cleanName.length > 150) {
      throw Object.assign(new Error('Tên thuộc tính phải từ 1 đến 150 ký tự.'), { statusCode: 400 });
    }
    const cleanCode = (generateSlug(typeof code === 'string' && code.trim() ? code : cleanName) || '')
      .replace(/-/g, '_').slice(0, 100);
    const allowedTypes = new Set(['text', 'number', 'select', 'textarea', 'boolean']);
    const cleanType = String(dataType || 'text').toLowerCase();
    if (!allowedTypes.has(cleanType)) {
      throw Object.assign(new Error('Kiểu dữ liệu thuộc tính không hợp lệ.'), { statusCode: 400 });
    }
    const cleanOptions = this._attributeOptions(options);
    if (cleanType === 'select' && cleanOptions.length === 0) {
      throw Object.assign(new Error('Thuộc tính dạng danh sách phải có ít nhất một lựa chọn.'), { statusCode: 400 });
    }
    const duplicate = await query(
      'SELECT id FROM category_attributes WHERE category_id = @categoryId AND attribute_code = @attributeCode',
      { categoryId, attributeCode: cleanCode }
    );
    if (duplicate.recordset.length) {
      throw Object.assign(new Error(`Mã thuộc tính "${cleanCode}" đã tồn tại trong danh mục.`), { statusCode: 409 });
    }

    const result = await query(`
      INSERT INTO category_attributes
        (category_id, attribute_code, attribute_name, data_type, options_json, is_required, is_filterable, is_system, sort_order, is_active)
      OUTPUT INSERTED.id, INSERTED.category_id, INSERTED.attribute_code, INSERTED.attribute_name,
             INSERTED.data_type, INSERTED.options_json, INSERTED.is_required, INSERTED.is_filterable,
             INSERTED.is_system, INSERTED.sort_order, INSERTED.is_active, INSERTED.created_at, INSERTED.updated_at
      VALUES (@categoryId, @attributeCode, @attributeName, @dataType, @optionsJson,
              @isRequired, @isFilterable, 0, @sortOrder, 1)
    `, {
      categoryId,
      attributeCode: cleanCode,
      attributeName: cleanName,
      dataType: cleanType,
      optionsJson: cleanOptions.length ? JSON.stringify(cleanOptions) : null,
      isRequired: isRequired ? 1 : 0,
      isFilterable: isFilterable ? 1 : 0,
      sortOrder: Number.isInteger(Number(sortOrder)) ? Number(sortOrder) : 0
    });
    return this._mapAttribute(result.recordset[0]);
  }

  static async updateAttribute(categoryId, attributeId, { name, dataType, options, isRequired, isFilterable, sortOrder, isActive }) {
    const current = (await this.getAttributes(categoryId, { includeInactive: true, includeSystem: true }))
      .find(item => Number(item.id) === Number(attributeId));
    if (!current) throw Object.assign(new Error('Không tìm thấy thuộc tính.'), { statusCode: 404 });
    if (current.is_system && isActive === false) {
      throw Object.assign(new Error('Không thể tắt thuộc tính hệ thống.'), { statusCode: 400 });
    }
    const cleanName = name === undefined ? current.attribute_name : String(name).trim();
    const cleanType = String(dataType === undefined ? current.data_type : dataType).toLowerCase();
    const cleanOptions = options === undefined ? current.options : this._attributeOptions(options);
    if (!cleanName || cleanName.length > 150) throw Object.assign(new Error('Tên thuộc tính không hợp lệ.'), { statusCode: 400 });
    if (!['text', 'number', 'select', 'textarea', 'boolean'].includes(cleanType)) {
      throw Object.assign(new Error('Kiểu dữ liệu thuộc tính không hợp lệ.'), { statusCode: 400 });
    }
    if (cleanType === 'select' && !cleanOptions.length) {
      throw Object.assign(new Error('Thuộc tính dạng danh sách phải có lựa chọn.'), { statusCode: 400 });
    }
    const result = await query(`
      UPDATE category_attributes
      SET attribute_name = @attributeName,
          data_type = @dataType,
          options_json = @optionsJson,
          is_required = @isRequired,
          is_filterable = @isFilterable,
          sort_order = @sortOrder,
          is_active = @isActive,
          updated_at = SYSUTCDATETIME()
      OUTPUT INSERTED.id, INSERTED.category_id, INSERTED.attribute_code, INSERTED.attribute_name,
             INSERTED.data_type, INSERTED.options_json, INSERTED.is_required, INSERTED.is_filterable,
             INSERTED.is_system, INSERTED.sort_order, INSERTED.is_active, INSERTED.created_at, INSERTED.updated_at
      WHERE id = @attributeId AND category_id = @categoryId
    `, {
      categoryId,
      attributeId,
      attributeName: cleanName,
      dataType: cleanType,
      optionsJson: cleanOptions.length ? JSON.stringify(cleanOptions) : null,
      isRequired: isRequired === undefined ? (current.is_required ? 1 : 0) : (isRequired ? 1 : 0),
      isFilterable: isFilterable === undefined ? (current.is_filterable ? 1 : 0) : (isFilterable ? 1 : 0),
      sortOrder: Number.isInteger(Number(sortOrder)) ? Number(sortOrder) : current.sort_order,
      isActive: isActive === undefined ? (current.is_active ? 1 : 0) : (isActive ? 1 : 0)
    });
    return this._mapAttribute(result.recordset[0]);
  }

  static async toggleAttribute(categoryId, attributeId, isActive) {
    return this.updateAttribute(categoryId, attributeId, { isActive });
  }

  /**
   * Thêm mới danh mục sản phẩm (Dành riêng cho ADMIN)
   */
  static async create({ name, slug, description, isActive = true }) {
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      const err = new Error('Tên danh mục không được để trống.');
      err.statusCode = 400;
      throw err;
    }
    if (name.trim().length > 100) {
      const err = new Error('Tên danh mục không được vượt quá 100 ký tự.');
      err.statusCode = 400;
      throw err;
    }

    const cleanName = name.trim();
    const finalSlug = (slug && slug.trim().length > 0) ? generateSlug(slug) : generateSlug(cleanName);

    if (!finalSlug) {
      const err = new Error('Slug danh mục không hợp lệ.');
      err.statusCode = 400;
      throw err;
    }

    // Kiểm tra trùng slug
    const checkSlug = await query('SELECT id FROM categories WHERE slug = @slug', { slug: finalSlug });
    if (checkSlug.recordset.length > 0) {
      const err = new Error(`Mã định danh slug "${finalSlug}" đã tồn tại. Vui lòng chọn slug khác.`);
      err.statusCode = 409;
      throw err;
    }

    const insertRes = await query(`
      INSERT INTO categories (name, slug, description, is_active)
      OUTPUT INSERTED.id, INSERTED.name, INSERTED.slug, INSERTED.description, INSERTED.is_active
      VALUES (@name, @slug, @description, @isActive)
    `, {
      name: cleanName,
      slug: finalSlug,
      description: (description && typeof description === 'string') ? description.trim() : '',
      isActive: isActive === false || isActive === 0 ? 0 : 1
    });

    return insertRes.recordset[0];
  }

  /**
   * Chỉnh sửa thông tin danh mục (Dành riêng cho ADMIN)
   */
  static async update(id, { name, slug, description, isActive }) {
    const existing = await this.getById(id);
    if (!existing) {
      const err = new Error('Không tìm thấy danh mục yêu cầu.');
      err.statusCode = 404;
      throw err;
    }

    const newName = (name && typeof name === 'string' && name.trim().length > 0) ? name.trim() : existing.name;
    if (name !== undefined && (typeof name !== 'string' || !name.trim() || name.trim().length > 100)) {
      throw Object.assign(new Error('Tên danh mục phải từ 1 đến 100 ký tự.'), { statusCode: 400 });
    }
    let newSlug = existing.slug;
    if (slug && typeof slug === 'string' && slug.trim().length > 0) {
      newSlug = generateSlug(slug);
    }
    if (!newSlug) throw Object.assign(new Error('Mã danh mục không hợp lệ.'), { statusCode: 400 });

    // Kiểm tra trùng slug với danh mục khác
    const checkSlug = await query('SELECT id FROM categories WHERE slug = @slug AND id <> @id', { slug: newSlug, id });
    if (checkSlug.recordset.length > 0) {
      const err = new Error(`Mã định danh slug "${newSlug}" đã được sử dụng bởi danh mục khác.`);
      err.statusCode = 409;
      throw err;
    }

    const newDesc = description !== undefined ? String(description).trim() : existing.description;
    const nextActive = isActive === undefined ? (existing.is_active ? 1 : 0) : (isActive ? 1 : 0);

    const updateRes = await query(`
      UPDATE categories
      SET name = @name, slug = @slug, description = @description, is_active = @isActive
      OUTPUT INSERTED.id, INSERTED.name, INSERTED.slug, INSERTED.description, INSERTED.is_active
      WHERE id = @id
    `, {
      id,
      name: newName,
      slug: newSlug,
      description: newDesc,
      isActive: nextActive
    });

    return updateRes.recordset[0];
  }

  /**
   * Ẩn hoặc hiện danh mục trên storefront (thay thế cho thao tác xóa).
   */
  static async toggleStatus(id, isActive) {
    const existing = await this.getById(id);
    if (!existing) {
      throw Object.assign(new Error('Không tìm thấy danh mục yêu cầu.'), { statusCode: 404 });
    }

    const nextActive = isActive === undefined
      ? (existing.is_active ? 0 : 1)
      : (isActive ? 1 : 0);

    const updateRes = await query(`
      UPDATE categories
      SET is_active = @isActive
      OUTPUT INSERTED.id, INSERTED.name, INSERTED.slug, INSERTED.description, INSERTED.is_active
      WHERE id = @id
    `, { id, isActive: nextActive });

    return updateRes.recordset[0];
  }

  /**
   * Khóa thao tác xóa danh mục để bảo toàn dữ liệu sản phẩm và lịch sử đơn hàng.
   */
  static async delete() {
    const err = new Error('Hệ thống cấm xóa danh mục để bảo toàn dữ liệu sản phẩm và lịch sử đơn hàng. Vui lòng sử dụng nút Ẩn/Hiện danh mục.');
    err.statusCode = 403;
    throw err;
  }
}

module.exports = CategoryService;
