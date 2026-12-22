(() => {
  const esc = value => Commerce.escape(value ?? '');
  const money = value => Number(value || 0).toLocaleString('en-US') + ' ₫';
  const date = value => value ? Commerce.formatVietnamDateTime(value) : '—';
  const api = (path, options = {}) => AdminDashboard.request(path, options);
  const padDatePart = value => String(value).padStart(2, '0');
  const toLocalDateTimeValue = value => {
    if (!value) return '';
    const parsed = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(parsed.getTime())) return '';
    return `${parsed.getFullYear()}-${padDatePart(parsed.getMonth() + 1)}-${padDatePart(parsed.getDate())}T${padDatePart(parsed.getHours())}:${padDatePart(parsed.getMinutes())}`;
  };
  const currentLocalDateTimeValue = () => {
    const nextMinute = new Date();
    nextMinute.setSeconds(0, 0);
    nextMinute.setMinutes(nextMinute.getMinutes() + 1);
    return toLocalDateTimeValue(nextMinute);
  };
  let templates = [];
  let selectedCustomers = new Set();
  let manualPreview = null;
  let manualPreviewSignature = '';

  function page(view) {
    return document.getElementById(`tab-sec-${view}`) || document.querySelector(`[data-voucher-view="${view}"]`);
  }
  function header(title, description, actions = '') {
    return `<div class="voucher-section-header"><div class="voucher-section-heading"><span class="voucher-section-kicker">AURALIE VOUCHER MANAGEMENT</span><h2>${esc(title)}</h2><p>${esc(description)}</p></div><div class="admin-card-header-actions">${actions}</div></div>`;
  }
  function statusBadge(value) {
    const label = { ACTIVE: 'Đang hoạt động', AVAILABLE: 'Có thể dùng', USED: 'Đã sử dụng', EXPIRED: 'Hết hạn', REVOKED: 'Đã thu hồi', COMPLETED: 'Hoàn tất', PARTIAL: 'Một phần', FAILED: 'Thất bại', DRAFT: 'Nháp', SCHEDULED: 'Đã lên lịch', PAUSED: 'Tạm dừng' }[value] || value || '—';
    return `<span class="status-badge ${['ACTIVE','AVAILABLE','COMPLETED'].includes(value) ? 'active' : ['FAILED','REVOKED','EXPIRED','CANCELLED'].includes(value) ? 'pending' : 'gold'}">${esc(label)}</span>`;
  }
  function templateOptions(includeEmpty = true) {
    const available = templates.filter(t => t.status === 'ACTIVE' && Number(t.is_active) === 1 && (t.remaining_count === null || Number(t.remaining_count) > 0) && (!t.expiry_date || new Date(t.expiry_date) > new Date()));
    return `${includeEmpty ? '<option value="">Chọn mẫu voucher</option>' : ''}${available.map(t => `<option value="${Number(t.id)}">${esc(t.name)} · ${esc(t.voucher_type)} · còn ${t.remaining_count === null ? 'không giới hạn' : Number(t.remaining_count).toLocaleString('en-US')}</option>`).join('')}`;
  }
  async function loadTemplates() {
    const data = await api('/api/v1/admin/vouchers/templates?all=1&limit=100');
    templates = data.items || [];
    return templates;
  }
  function showTemplateDetails(template) {
    const type = String(template.voucher_type || '').toUpperCase();
    const discount = type.includes('PERCENT') ? `${Number(template.discount_value || 0)}%` : money(template.discount_value);
    const remaining = template.remaining_count === null ? 'Không giới hạn' : Number(template.remaining_count || 0).toLocaleString('en-US');
    const conditionParts = [];
    if (Number(template.min_order_amount || 0) > 0) conditionParts.push(`Đơn tối thiểu ${money(template.min_order_amount)}`);
    if (Number(template.max_discount_amount || 0) > 0) conditionParts.push(`Giảm tối đa ${money(template.max_discount_amount)}`);
    if (template.category_name) conditionParts.push(`Danh mục: ${esc(template.category_name)}`);
    if (template.member_tier) conditionParts.push(`Cấp thành viên: ${esc(template.member_tier)}`);
    const field = (label, value) => `<div class="voucher-template-detail-field"><span>${esc(label)}</span><strong>${value}</strong></div>`;
    const content = `<div class="voucher-template-detail-grid">
      ${field('Tên mẫu', esc(template.name || '—'))}
      ${field('Trạng thái', statusBadge(template.status))}
      ${field('Loại ưu đãi', type === 'PERCENT' ? 'Giảm theo phần trăm toàn đơn' : type === 'FIXED' ? 'Giảm tiền cố định' : esc(type || '—'))}
      ${field('Giá trị giảm', esc(discount))}
      ${field('Số lượng đã phát', Number(template.issued_count || 0).toLocaleString('en-US'))}
      ${field('Số lượng còn lại', esc(remaining))}
      ${field('Hiệu lực sau khi phát', `${Number(template.valid_days || 0).toLocaleString('en-US')} ngày`)}
      ${field('Hạn của mẫu', esc(date(template.expiry_date)))}
      ${field('Điều kiện sử dụng', esc(conditionParts.length ? conditionParts.join(' · ') : 'Không có điều kiện bổ sung'))}
      ${field('Cập nhật lần cuối', esc(date(template.updated_at || template.created_at)))}
    </div><div class="voucher-template-detail-description"><span>Mô tả</span><p>${esc(template.description || 'Chưa có mô tả cho mẫu voucher này.')}</p></div>`;
    void Commerce.dialog(`Chi tiết mẫu voucher: ${template.name || '—'}`, content, 'Đóng', () => {}, '');
  }
  async function loadOverview() {
    const target = page('voucher-overview');
    if (!target) return;
    target.innerHTML = '<p>Đang tải tổng quan voucher…</p>';
    try {
      const [stats, list] = await Promise.all([api('/api/v1/admin/vouchers/stats'), loadTemplates().then(() => api('/api/v1/admin/vouchers/templates?all=1&limit=100'))]);
      target.innerHTML = `${header('Tổng quan voucher', 'Theo dõi tồn voucher, chiến dịch và mẫu ưu đãi đã được cấp vào Ví khách hàng.', '<button type="button" class="btn-primary-luxury" data-create-template><i class="fa-solid fa-plus"></i> Tạo mẫu voucher</button>')}
        <div class="kpi-grid" style="margin:1.25rem 0"><div class="kpi-card"><span class="kpi-title">Mẫu đang hoạt động</span><span class="kpi-value">${Number(stats.active_templates || 0).toLocaleString('en-US')}</span></div><div class="kpi-card"><span class="kpi-title">Chiến dịch đang mở</span><span class="kpi-value">${Number(stats.active_campaigns || 0).toLocaleString('en-US')}</span></div><div class="kpi-card"><span class="kpi-title">Voucher có thể dùng</span><span class="kpi-value">${Number(stats.available_vouchers || 0).toLocaleString('en-US')}</span></div><div class="kpi-card"><span class="kpi-title">Đã dùng</span><span class="kpi-value">${Number(stats.used_vouchers || 0).toLocaleString('en-US')}</span></div></div>
         <h3>Mẫu voucher <small class="voucher-table-hint">Nhấn vào một dòng để xem chi tiết</small></h3><div class="table-responsive-wrapper"><table class="admin-table"><thead><tr><th>Tên</th><th>Loại</th><th>Giá trị</th><th>Còn lại</th><th>Hạn mẫu</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>${(list.items || []).length ? list.items.map(t => `<tr class="voucher-template-row" data-template-detail-row="${Number(t.id)}" tabindex="0" aria-label="Xem chi tiết mẫu voucher ${esc(t.name)}"><td><strong>${esc(t.name)}</strong><small style="display:block;color:var(--text-muted)">${esc(t.description || '')}</small></td><td>${esc(t.voucher_type)}</td><td>${t.voucher_type === 'FREE_SHIPPING' ? 'Miễn phí vận chuyển' : t.voucher_type.includes('PERCENT') ? `${Number(t.discount_value)}%` : money(t.discount_value)}</td><td>${t.remaining_count === null ? 'Không giới hạn' : Number(t.remaining_count).toLocaleString('en-US')}</td><td>${date(t.expiry_date)}</td><td>${statusBadge(t.status)}</td><td><button class="admin-action-btn btn-edit" data-template-status="${Number(t.id)}" data-next-status="${t.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE'}">${t.status === 'ACTIVE' ? 'Khóa' : 'Kích hoạt'}</button></td></tr>`).join('') : '<tr><td colspan="7" style="text-align:center;padding:2rem">Chưa có mẫu voucher.</td></tr>'}</tbody></table></div>`;
       target.querySelectorAll('[data-template-detail-row]').forEach(row => {
         const openDetails = () => {
           const template = (list.items || []).find(item => Number(item.id) === Number(row.dataset.templateDetailRow));
           if (template) showTemplateDetails(template);
         };
         row.addEventListener('click', event => { if (!event.target.closest('button,a,input,select,textarea')) openDetails(); });
         row.addEventListener('keydown', event => { if ((event.key === 'Enter' || event.key === ' ') && !event.target.closest('button,a,input,select,textarea')) { event.preventDefault(); openDetails(); } });
       });
      target.querySelector('[data-create-template]').onclick = () => void createTemplate();
      target.querySelectorAll('[data-template-status]').forEach(button => { button.onclick = async () => { await api(`/api/v1/admin/vouchers/templates/${button.dataset.templateStatus}/status`, { method: 'PATCH', body: JSON.stringify({ status: button.dataset.nextStatus }) }); await loadOverview(); }; });
    } catch (error) { target.innerHTML = `<p class="inventory-error">${esc(error.message)}</p>`; }
  }
  async function createTemplate() {
    const result = await Commerce.dialog('Tạo mẫu voucher', `
      <div class="admin-form-grid voucher-template-form">
        <label>Tên mẫu<input name="name" required maxlength="150"></label>
        <label>Loại ưu đãi<select name="voucherType">
          <option value="PERCENT">Giảm theo phần trăm toàn đơn</option>
          <option value="FIXED">Giảm tiền cố định</option>
        </select></label>
        <label data-discount-group><span data-discount-label>Phần trăm giảm (%)</span><input name="discountValue" data-discount-input type="number" min="0" max="100" step="0.01" value="10"></label>
        <label data-max-discount-group><span>Mức giảm tối đa (VNĐ)</span><input name="maxDiscountAmount" type="text" inputmode="numeric" data-format-number="thousands" min="0" step="1000" placeholder="Không giới hạn"></label>
        <label>Đơn tối thiểu (VNĐ)<input name="minOrderAmount" type="text" inputmode="numeric" data-format-number="thousands" min="0" step="1000" value="0"></label>
        <label>Số lượng voucher<input name="issuanceLimit" type="number" min="1" placeholder="Để trống = không giới hạn"></label>
        <label>Hiệu lực sau khi phát (ngày)<input name="validDays" type="number" min="1" value="30"></label>
        <label>Ngày hết hạn mẫu<input name="expiryDate" type="datetime-local"></label>
        <label class="admin-form-full">Mô tả<textarea name="description" maxlength="1000"></textarea></label>
        <p class="admin-form-full voucher-type-help" data-type-help></p>
      </div>`,
      'Tạo mẫu',
      form => {
        const type = form.querySelector('[name="voucherType"]');
        const discount = form.querySelector('[data-discount-input]');
        const discountGroup = form.querySelector('[data-discount-group]');
        const discountLabel = form.querySelector('[data-discount-label]');
        const maxGroup = form.querySelector('[data-max-discount-group]');
        const maxDiscountInput = form.querySelector('[name="maxDiscountAmount"]');
        const help = form.querySelector('[data-type-help]');
        const sync = () => {
          const value = type.value;
          const isPercent = value === 'PERCENT';
          const wasMoneyFormatted = discount.matches('[data-format-number="thousands"]');
          if (isPercent) {
            if (wasMoneyFormatted) {
              const numericValue = Commerce.parseFormattedNumber(discount.value);
              discount.value = Number.isFinite(numericValue) ? String(numericValue) : '';
            }
            discount.removeAttribute('data-format-number');
            discount.type = 'number';
            discount.inputMode = 'decimal';
            discount.step = '0.01';
          } else {
            discount.type = 'text';
            discount.inputMode = 'numeric';
            discount.setAttribute('data-format-number', 'thousands');
            discount.step = '1';
            Commerce.initFormattedNumberInputs(discount);
          }
          discountLabel.textContent = isPercent ? 'Phần trăm giảm (%)' : 'Số tiền giảm (VNĐ)';
          discount.disabled = false;
          discountGroup.hidden = false;
          discount.required = true;
          discount.min = '0';
          discount.max = isPercent ? '100' : '';
          const currentValue = isPercent ? Number(discount.value) : Commerce.parseFormattedNumber(discount.value);
          if (!Number.isFinite(currentValue) || currentValue <= 0) discount.value = isPercent ? '10' : '50000';
          maxGroup.hidden = !isPercent;
          maxDiscountInput.disabled = !isPercent;
          help.textContent = value === 'FIXED'
            ? 'Giảm một số tiền cố định nhưng không vượt quá giá trị đơn hàng.'
            : 'Giảm theo phần trăm trên giá trị đơn hàng; có thể đặt mức giảm tối đa.';
        };
        type.addEventListener('change', sync);
        sync();
      });
    if (!result) return;
    await api('/api/v1/admin/vouchers/templates', { method: 'POST', body: JSON.stringify(result) });
    await loadOverview();
  }

  async function loadCustomersTable(target, filters = {}, pageNumber = 1) {
    const params = new URLSearchParams({ page: String(pageNumber), limit: '25' });
    Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, value); });
    const data = await api(`/api/v1/admin/vouchers/customers?${params.toString()}`);
    const rows = data.items || [];
    const table = target.querySelector('[data-customer-table]');
    if (!table) return;
    table.innerHTML = rows.length ? rows.map(row => `<tr><td><input type="checkbox" data-customer-id="${Number(row.id)}" ${selectedCustomers.has(Number(row.id)) ? 'checked' : ''}></td><td>#${Number(row.id)}</td><td><strong>${esc(row.full_name)}</strong><small style="display:block;color:var(--text-muted)">${esc(row.email)}</small></td><td>${esc(row.phone || '—')}</td><td>${esc(row.vip_tier)}</td><td>${money(row.total_spent)}</td><td>${Number(row.completed_order_count || 0)}</td><td>${Number(row.is_active) ? statusBadge('ACTIVE') : statusBadge('LOCKED')}</td></tr>`).join('') : '<tr><td colspan="8" style="text-align:center;padding:1.5rem">Không có khách hàng phù hợp.</td></tr>';
    table.querySelectorAll('[data-customer-id]').forEach(input => input.onchange = () => { const id = Number(input.dataset.customerId); if (input.checked) selectedCustomers.add(id); else selectedCustomers.delete(id); updateSelectedCount(target); invalidateManualPreview(target); });
    const pagination = target.querySelector('[data-customer-pagination]');
    const reloadPage = pageNumber => loadCustomersTable(target, filters, pageNumber).catch(error => showManualError(target, error, 'Không thể tải danh sách khách hàng'));
    if (pagination) Commerce.renderPagination(pagination, data.pagination, reloadPage, 'khách hàng');
  }
  function updateSelectedCount(target) {
    target.querySelectorAll('[data-selected-count]').forEach(node => { node.textContent = selectedCustomers.size; });
    target.querySelectorAll('[data-selected-summary]').forEach(node => { node.textContent = `${selectedCustomers.size} khách hàng`; });
  }
  function clearManualFeedback(target) {
    target?.querySelectorAll('[data-voucher-feedback]').forEach(node => node.remove());
  }
  function showManualError(target, error, title = 'Không thể phát voucher') {
    if (!target) return;
    clearManualFeedback(target);
    const host = target.querySelector('[data-preview-output]') || target;
    const box = document.createElement('div');
    box.className = 'voucher-error-box';
    box.dataset.voucherFeedback = 'error';
    box.setAttribute('role', 'alert');
    box.setAttribute('aria-live', 'assertive');
    const status = error?.status ? `Mã HTTP: ${error.status}` : 'Vui lòng kiểm tra lại dữ liệu và kết nối máy chủ.';
    box.innerHTML = `<div class="voucher-error-icon"><i class="fa-solid fa-triangle-exclamation"></i></div><div class="voucher-error-content"><strong>${esc(title)}</strong><p>${esc(error?.message || 'Hành động không thể hoàn tất.')}</p><small>${esc(status)}</small></div><button type="button" class="voucher-error-close" data-close-voucher-error aria-label="Đóng thông báo">×</button>`;
    if (host !== target) host.replaceChildren(box);
    else target.prepend(box);
    box.querySelector('[data-close-voucher-error]').onclick = () => box.remove();
  }
  function createIdempotencyKey() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    if (globalThis.crypto?.getRandomValues) {
      const bytes = new Uint8Array(16);
      globalThis.crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      return [...bytes].map((value, index) => `${value.toString(16).padStart(2, '0')}${[3, 5, 7, 9].includes(index) ? '-' : ''}`).join('').replace(/-$/, '');
    }
    return `manual-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  }
  function manualFormState(target) {
    const templateId = Number(target.querySelector('[data-template]')?.value || 0);
    const userIds = [...selectedCustomers].map(Number).filter(id => Number.isSafeInteger(id) && id > 0);
    const perCustomerValue = String(target.querySelector('[data-per-customer]')?.value || '').trim();
    const perCustomer = Number(perCustomerValue);
    const expiresAtValue = String(target.querySelector('[data-expires-at]')?.value || '').trim();
    const errors = [];
    if (!templateId) errors.push('Vui lòng chọn mẫu voucher.');
    if (!userIds.length) errors.push('Vui lòng chọn ít nhất một khách hàng.');
    if (!perCustomerValue || !Number.isInteger(perCustomer) || perCustomer < 1 || perCustomer > 20) {
      errors.push('Số voucher mỗi khách phải là số nguyên từ 1 đến 20.');
    }
    if (expiresAtValue) {
      const expiresAt = new Date(expiresAtValue);
      if (Number.isNaN(expiresAt.getTime())) errors.push('Ngày hết hạn không hợp lệ.');
      else if (expiresAt <= new Date()) errors.push('Ngày hết hạn phải ở tương lai.');
    }
    return { templateId, userIds, perCustomer, expiresAtValue, errors, valid: errors.length === 0 };
  }
  function manualFormSignature(state) {
    return `${state.templateId}|${state.perCustomer}|${state.expiresAtValue}|${[...state.userIds].sort((a, b) => a - b).join(',')}`;
  }
  function invalidateManualPreview(target) {
    manualPreview = null;
    manualPreviewSignature = '';
    const issue = target?.querySelector('[data-issue]');
    if (issue && !issue.dataset.busy) issue.disabled = true;
  }
  function setManualBusy(button, busy, label) {
    if (!button) return () => {};
    const original = button.innerHTML;
    button.disabled = busy;
    if (busy) {
      button.dataset.busy = '1';
      button.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> ${esc(label)}`;
    } else {
      delete button.dataset.busy;
      button.innerHTML = original;
    }
    return () => {
      if (!button.isConnected) return;
      delete button.dataset.busy;
      button.innerHTML = original;
      button.disabled = false;
    };
  }
  function showManualSuccess(target, result) {
    if (!target) return;
    const batch = result?.batch || {};
    const preview = result?.preview || {};
    const successCount = Number(batch.success_count || 0);
    const failureCount = Number(batch.failure_count || 0);
    const box = document.createElement('div');
    box.className = 'voucher-success-box';
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    const skippedHtml = Array.isArray(preview.skipped) && preview.skipped.length
      ? `<details class="voucher-skipped-details"><summary>Xem điều kiện chưa đạt của ${preview.skipped.length} khách</summary><ul>${preview.skipped.map(row => `<li><strong>${esc(row.full_name || `Khách hàng #${row.id}`)}</strong><div>${esc(row.reason || 'Không xác định được lý do.')}</div>${Array.isArray(row.failedConditions) && row.failedConditions.length ? `<small>Điều kiện chưa đạt: ${row.failedConditions.map(condition => esc(condition)).join(' · ')}</small>` : ''}</li>`).join('')}</ul></details>`
      : '';
    box.innerHTML = `<div class="voucher-success-icon"><i class="fa-solid fa-check"></i></div><div class="voucher-success-content"><strong>Đã hoàn tất xử lý phát voucher</strong><p>Hệ thống đã ghi nhận kết quả phát vào Ví ưu đãi và hiển thị rõ các điều kiện chưa đạt nếu có.</p><div class="voucher-success-stats"><span><b>${successCount || Number(preview.eligibleCount || 0)}</b> cấp thành công</span><span><b>${failureCount || Number(preview.skippedCount || 0)}</b> lỗi/bỏ qua</span><span>Batch <b>${esc(batch.batch_code || '—')}</b></span></div>${skippedHtml}</div><button type="button" class="voucher-success-close" data-close-success aria-label="Đóng thông báo">×</button><button type="button" class="voucher-success-history" data-success-history>Xem lịch sử phát</button>`;
    target.prepend(box);
    box.querySelector('[data-close-success]').onclick = () => box.remove();
    box.querySelector('[data-success-history]').onclick = () => { window.location.href = 'admin.html?view=voucher-history'; };
  }
  async function loadManual() {
    const target = page('voucher-manual');
    if (!target) return;
    manualPreview = null;
    manualPreviewSignature = '';
    try {
      await loadTemplates();
    } catch (error) {
      showManualError(target, error, 'Không thể tải mẫu voucher');
      return;
    }
    target.innerHTML = `${header('Phát voucher thủ công', 'Chọn khách hàng, kiểm tra điều kiện và xác nhận phát voucher vào Ví ưu đãi.', '<span class="voucher-page-badge"><i class="fa-solid fa-shield-heart"></i> Phát có kiểm soát</span>')}
      <div class="voucher-manual-layout">
        <section class="voucher-manual-panel voucher-customer-panel">
          <div class="voucher-manual-panel-header"><span class="voucher-step">1</span><div><h3>Chọn khách hàng</h3><p>Lọc theo hạng thành viên hoặc nhóm hành vi, sau đó chọn một hoặc nhiều khách hàng.</p></div><span class="voucher-panel-status"><i class="fa-solid fa-users"></i> <span data-selected-count>0</span> đã chọn</span></div>
          <div class="admin-voucher-toolbar voucher-manual-filters"><select data-template required>${templateOptions()}</select><input data-search placeholder="Tìm tên, email, số điện thoại"><select data-tier><option value="">Tất cả cấp độ</option><option>STANDARD</option><option>SILVER</option><option>GOLD</option><option>PLATINUM</option><option>VIP</option></select><select data-segment><option value="">Tất cả nhóm</option><option value="NEW">Khách hàng mới</option><option value="OLD">Khách hàng cũ</option><option value="VIP">Khách VIP</option><option value="NO_PURCHASE">Chưa từng mua</option><option value="COMPLETED_ORDER">Có đơn hoàn tất</option></select><button type="button" class="review-pill" data-clear><i class="fa-solid fa-rotate-left"></i> Bỏ chọn</button></div>
          <div class="table-responsive-wrapper voucher-customer-table-wrapper"><table class="admin-table"><thead><tr><th><input type="checkbox" data-select-page aria-label="Chọn toàn bộ khách hàng trong trang"></th><th>Mã KH</th><th>Khách hàng</th><th>Số điện thoại</th><th>Cấp độ</th><th>Tổng chi tiêu</th><th>Đơn hoàn tất</th><th>Trạng thái</th></tr></thead><tbody data-customer-table><tr><td colspan="8">Đang tải…</td></tr></tbody></table></div>
          <div class="store-pagination-bar" data-customer-pagination hidden></div>
        </section>
        <aside class="voucher-manual-panel voucher-manual-confirm">
          <div class="voucher-manual-panel-header"><span class="voucher-step">2</span><div><h3>Xác nhận phát</h3><p>Thiết lập thời hạn, lý do và nội dung gửi đến khách hàng.</p></div></div>
          <div class="voucher-selection-summary"><span>Khách hàng được chọn</span><strong data-selected-summary>0 khách hàng</strong></div>
          <div class="admin-form-grid"><label>Số voucher / khách<input data-per-customer type="number" min="1" max="20" value="1"></label><label>Ngày hết hạn cụ thể<input data-expires-at type="datetime-local"></label><label class="admin-form-full">Lý do phát<input data-reason maxlength="500" placeholder="Ví dụ: Tri ân khách hàng VIP"></label><label class="admin-form-full">Nội dung thông báo<textarea data-notification-content maxlength="1000" placeholder="Voucher đã được thêm vào Ví ưu đãi của bạn."></textarea></label></div>
          <div data-preview-output class="voucher-preview-output voucher-manual-preview"><div class="voucher-preview-placeholder"><i class="fa-solid fa-eye"></i><span>Chưa có bản xem trước. Hãy chọn khách hàng và mẫu voucher.</span></div></div>
          <div class="voucher-manual-actions"><button type="button" class="review-pill" data-preview><i class="fa-solid fa-magnifying-glass-chart"></i> Xem trước phát</button><button type="button" class="btn-primary-luxury" data-issue disabled><i class="fa-solid fa-paper-plane"></i> Xác nhận và phát</button></div>
          <p class="voucher-manual-note"><i class="fa-solid fa-circle-info"></i> Hệ thống sẽ kiểm tra quota, điều kiện voucher và chống phát trùng trước khi cấp.</p>
        </aside>
      </div>`;
    const filters = () => ({ search: target.querySelector('[data-search]').value.trim(), memberTier: target.querySelector('[data-tier]').value, segment: target.querySelector('[data-segment]').value });
    const reload = () => loadCustomersTable(target, filters()).catch(error => showManualError(target, error, 'Không thể tải danh sách khách hàng'));
    target.querySelectorAll('[data-search],[data-tier],[data-segment]').forEach(node => node.addEventListener(node.matches('input') ? 'input' : 'change', () => void reload()));
    target.querySelectorAll('[data-template],[data-per-customer],[data-expires-at]').forEach(node => {
      node.addEventListener(node.matches('input') ? 'input' : 'change', () => invalidateManualPreview(target));
    });
    target.querySelector('[data-clear]').onclick = () => { selectedCustomers.clear(); target.querySelectorAll('[data-customer-id]').forEach(node => { node.checked = false; }); updateSelectedCount(target); invalidateManualPreview(target); };
    target.querySelector('[data-select-page]').onchange = event => { target.querySelectorAll('[data-customer-id]').forEach(node => { node.checked = event.target.checked; const id = Number(node.dataset.customerId); if (event.target.checked) selectedCustomers.add(id); else selectedCustomers.delete(id); }); updateSelectedCount(target); invalidateManualPreview(target); };
    target.querySelector('[data-preview]').onclick = async () => {
      clearManualFeedback(target);
      const state = manualFormState(target);
      if (!state.valid) {
        showManualError(target, new Error(state.errors.join(' ')), 'Chưa đủ dữ liệu để xem trước');
        return;
      }
      const releasePreviewBusy = setManualBusy(target.querySelector('[data-preview]'), true, 'Đang kiểm tra');
      try {
        manualPreview = await api('/api/v1/admin/vouchers/preview', { method: 'POST', body: JSON.stringify({ templateId: state.templateId, userIds: state.userIds, perCustomer: state.perCustomer }) });
        manualPreviewSignature = manualFormSignature(state);
        target.querySelector('[data-preview-output]').innerHTML = `<p>Khách chọn: <strong>${manualPreview.selectedCount}</strong> · Đủ điều kiện: <strong>${manualPreview.eligibleCount}</strong> · Không đủ điều kiện: <strong>${manualPreview.skippedCount}</strong> · Dự kiến phát: <strong>${manualPreview.voucherCount}</strong></p>${manualPreview.skipped?.length ? `<details open><summary>Xem điều kiện chưa đạt của ${manualPreview.skipped.length} khách</summary><ul>${manualPreview.skipped.map(row => `<li><strong>${esc(row.full_name || `Khách hàng #${row.id}`)}</strong><div>${esc(row.reason || 'Không xác định được lý do.')}</div>${Array.isArray(row.failedConditions) && row.failedConditions.length ? `<small>Điều kiện chưa đạt: ${row.failedConditions.map(condition => esc(condition)).join(' · ')}</small>` : ''}</li>`).join('')}</ul></details>` : ''}`;
        target.querySelector('[data-issue]').disabled = !manualPreview.eligibleCount;
        if (!manualPreview.eligibleCount) {
          const reasons = (manualPreview.skipped || []).map(row => row.reason).filter(Boolean).slice(0, 3).join(' ');
          showManualError(target, new Error(`Không có khách hàng đủ điều kiện để phát voucher. ${reasons}`.trim()), 'Không thể phát voucher');
        }
      } catch (error) {
        invalidateManualPreview(target);
        showManualError(target, error, 'Không thể xem trước phát voucher');
      } finally {
        releasePreviewBusy();
      }
    };
    target.querySelector('[data-issue]').onclick = async () => {
      const issueButton = target.querySelector('[data-issue]');
      const state = manualFormState(target);
      let releaseIssueBusy = () => {};
      try {
        clearManualFeedback(target);
        if (!state.valid) throw new Error(state.errors.join(' '));
        if (!manualPreview?.eligibleCount) throw new Error('Chưa có khách hàng đủ điều kiện. Hãy xem trước lại trước khi phát.');
        if (manualPreviewSignature !== manualFormSignature(state)) throw new Error('Bản xem trước đã cũ vì mẫu, khách hàng, số lượng hoặc ngày hết hạn đã thay đổi. Hãy xem trước lại.');
        releaseIssueBusy = setManualBusy(issueButton, true, 'Đang phát');
        const key = createIdempotencyKey();
        const result = await api('/api/v1/admin/vouchers/issue', { method: 'POST', headers: { 'Idempotency-Key': key }, body: JSON.stringify({ templateId: Number(target.querySelector('[data-template]').value), userIds: manualPreview.eligible.map(row => Number(row.id)), perCustomer: Number(target.querySelector('[data-per-customer]').value || 1), expiresAt: target.querySelector('[data-expires-at]').value || undefined, reason: target.querySelector('[data-reason]').value.trim(), notificationContent: target.querySelector('[data-notification-content]').value.trim(), idempotencyKey: key }) });
        const batchStatus = String(result?.batch?.status || '').toUpperCase();
        selectedCustomers.clear();
        manualPreview = null;
        await loadManual();
        if (['FAILED', 'CANCELLED'].includes(batchStatus)) {
          showManualError(page('voucher-manual'), new Error(`Batch ${result?.batch?.batch_code || 'phát voucher'} ở trạng thái ${batchStatus}: không có voucher nào được phát.`), 'Phát voucher thất bại');
        } else if (batchStatus === 'PARTIAL') {
          showManualError(page('voucher-manual'), new Error(`Batch ${result?.batch?.batch_code || 'phát voucher'} chỉ phát được ${Number(result?.batch?.success_count || 0)} khách, ${Number(result?.batch?.failure_count || 0)} khách bị lỗi/bỏ qua.`), 'Phát voucher chưa hoàn tất');
        } else {
          showManualSuccess(page('voucher-manual'), result);
        }
        releaseIssueBusy();
      } catch (error) {
        releaseIssueBusy();
        if (issueButton?.isConnected) issueButton.disabled = !manualPreview?.eligibleCount;
        showManualError(page('voucher-manual') || target, error, 'Không thể phát voucher');
      }
    };
    await loadCustomersTable(target, filters()).catch(error => showManualError(target, error, 'Không thể tải danh sách khách hàng'));
  }

  async function loadCampaigns() {
    const target = page('voucher-campaigns');
    if (!target) return;
    await loadTemplates();
    const data = await api('/api/v1/admin/vouchers/campaigns?limit=50');
    target.innerHTML = `${header('Quản lý chiến dịch', 'Tạo nhóm khách hàng mục tiêu và lên lịch mở nhận voucher theo cơ chế ai nhận trước được trước.', '<button type="button" class="btn-primary-luxury" data-create-campaign><i class="fa-solid fa-plus"></i> Tạo chiến dịch</button>')}<div class="table-responsive-wrapper"><table class="admin-table"><thead><tr><th>Chiến dịch</th><th>Mẫu voucher</th><th>Trạng thái</th><th>Giới hạn nhận</th><th>Đã nhận</th><th>Thời gian</th><th>Thao tác</th></tr></thead><tbody>${(data.items || []).length ? data.items.map(c => `<tr><td><strong>${esc(c.name)}</strong><small style="display:block;color:var(--text-muted)">${esc(c.campaign_code)}</small></td><td>${esc(c.template_name)}</td><td>${statusBadge(c.status)}</td><td>${Number(c.display_target_count ?? (c.issuance_mode === 'FIRST_COME' ? c.max_recipients : c.total_target_count) ?? 0).toLocaleString('en-US')}</td><td>${Number(c.issued_count || 0).toLocaleString('en-US')}</td><td>${date(c.claim_starts_at)}</td><td>${c.status === 'ACTIVE' ? `<button class="admin-action-btn btn-edit" data-pause-campaign="${Number(c.id)}">Tạm dừng</button>` : ''}</td></tr>`).join('') : '<tr><td colspan="7" style="text-align:center;padding:2rem">Chưa có chiến dịch.</td></tr>'}</tbody></table></div>`;
    target.querySelectorAll('tbody tr').forEach((row, index) => {
      const campaign = (data.items || [])[index];
      if (!campaign || Number(campaign.issued_count || 0) > 0 || Number(campaign.batch_count || 0) > 0 || ['COMPLETED', 'CANCELLED'].includes(campaign.status)) return;
      const actionCell = row.lastElementChild;
      if (!actionCell) return;
      const editButton = document.createElement('button');
      editButton.type = 'button';
      editButton.className = 'admin-action-btn btn-edit';
      editButton.dataset.editCampaign = String(campaign.id);
      editButton.textContent = 'Sửa';
      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'admin-action-btn btn-delete';
      deleteButton.dataset.deleteCampaign = String(campaign.id);
      deleteButton.textContent = 'Xóa';
      actionCell.append(editButton, deleteButton);
    });
    target.querySelectorAll('[data-execute-campaign]').forEach(button => button.remove());
    target.querySelectorAll('[data-execute-campaign]').forEach(button => {
      const campaign = (data.items || []).find(row => Number(row.id) === Number(button.dataset.executeCampaign));
      if (campaign?.issuance_mode === 'FIRST_COME') {
        button.removeAttribute('data-execute-campaign');
        button.textContent = 'Khách tự nhận';
        button.title = 'Chiến dịch đang dùng cơ chế ai nhận trước được trước.';
      }
    });
    target.querySelector('[data-create-campaign]').onclick = () => void createCampaign();
    target.querySelectorAll('[data-execute-campaign]').forEach(button => {
      button.onclick = async () => {
        const confirmed = await Commerce.dialog(
          'Xác nhận phát voucher',
          '<div class="voucher-confirm-box"><strong>Thực thi chiến dịch và cấp voucher?</strong><p>Hệ thống sẽ phát voucher cho nhóm khách hàng đủ điều kiện theo cấu hình hiện tại.</p><small>Hành động này sẽ tạo batch phát và không thể hoàn tác tự động.</small></div>',
          'Phát voucher',
          () => {},
          'Hủy'
        );
        if (!confirmed) return;
        try {
          await api(`/api/v1/admin/vouchers/campaigns/${button.dataset.executeCampaign}/execute`, { method: 'POST', body: '{}' });
          await loadCampaigns();
        } catch (error) { await Commerce.notify(error.message); }
      };
    });
    target.querySelectorAll('[data-pause-campaign]').forEach(button => button.onclick = async () => { await api(`/api/v1/admin/vouchers/campaigns/${button.dataset.pauseCampaign}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'PAUSED' }) }); await loadCampaigns(); });
    target.querySelectorAll('[data-edit-campaign]').forEach(button => {
      button.onclick = () => {
        const campaign = (data.items || []).find(row => Number(row.id) === Number(button.dataset.editCampaign));
        if (campaign) void createCampaign(campaign).catch(error => void Commerce.notify(error.message));
      };
    });
    target.querySelectorAll('[data-delete-campaign]').forEach(button => {
      button.onclick = async () => {
        const confirmed = await Commerce.dialog(
          'Xác nhận xóa chiến dịch',
          '<div class="voucher-confirm-box"><strong>Xóa chiến dịch chưa phát này?</strong><p>Chiến dịch sẽ bị xóa khỏi danh sách quản lý và không thể khôi phục.</p></div>',
          'Xóa chiến dịch',
          () => {},
          'Hủy'
        );
        if (!confirmed) return;
        try {
          await api(`/api/v1/admin/vouchers/campaigns/${button.dataset.deleteCampaign}`, { method: 'DELETE' });
          await loadCampaigns();
        } catch (error) { await Commerce.notify(error.message); }
      };
    });
  }
  async function createCampaignLegacy() {
    const result = await Commerce.dialog('Tạo chiến dịch voucher', `<div class="admin-form-grid"><label>Tên chiến dịch<input name="name" required maxlength="180"></label><label>Mã chiến dịch<input name="campaignCode" maxlength="50" placeholder="Tự sinh nếu bỏ trống"></label><label>Mẫu voucher<select name="templateId" required>${templateOptions()}</select></label><label>Nhóm khách hàng<select name="segment"><option value="">Tất cả khách đủ điều kiện</option><option value="VIP">Khách VIP</option><option value="NEW">Khách hàng mới</option><option value="NO_PURCHASE">Chưa từng mua</option><option value="COMPLETED_ORDER">Có đơn hoàn tất</option></select></label><label>Số khách tối đa nhận<input name="maxRecipients" type="number" min="1" placeholder="Ví dụ: 100 khách"></label><label>Voucher / khách<input name="perCustomer" type="number" min="1" max="20" value="1"></label><label>Bắt đầu<input name="claimStartsAt" type="datetime-local"></label><label>Hết hạn voucher<input name="useExpiryDate" type="datetime-local"></label><label class="admin-form-full">Mô tả<textarea name="description" maxlength="1500"></textarea></label></div>`, 'Tạo chiến dịch');
    if (!result) return;
    const { segment, ...payload } = result;
    payload.templateId = Number(payload.templateId); payload.targetRules = segment ? { segment } : {};
    await api('/api/v1/admin/vouchers/campaigns', { method: 'POST', body: JSON.stringify(payload) });
    await loadCampaigns();
  }

  async function createCampaign(existingCampaign = null) {
    const editing = Boolean(existingCampaign);
    let currentRules = {};
    try { currentRules = existingCampaign?.target_rules_json ? JSON.parse(existingCampaign.target_rules_json) : {}; } catch { currentRules = {}; }
    const dateInput = value => toLocalDateTimeValue(value);
    const valueOf = (value, fallback = '') => Commerce.escape(value ?? fallback);
    const result = await Commerce.dialog(editing ? 'Sửa chiến dịch voucher' : 'Tạo chiến dịch voucher', `
      <div class="admin-form-grid voucher-campaign-form">
        <label>Tên chiến dịch<input name="name" value="${valueOf(existingCampaign?.name)}" required maxlength="180"></label>
        <label>Mã chiến dịch<input name="campaignCode" value="${valueOf(existingCampaign?.campaign_code)}" maxlength="50" placeholder="Tự sinh nếu bỏ trống"></label>
        <label>Mẫu voucher<select name="templateId" data-campaign-template required>${templateOptions()}</select></label>
        <label>Nhóm khách hàng<select name="segment"><option value="">Tất cả khách đủ điều kiện</option><option value="VIP" ${currentRules.segment === 'VIP' ? 'selected' : ''}>Khách VIP</option><option value="NEW" ${currentRules.segment === 'NEW' ? 'selected' : ''}>Khách hàng mới</option><option value="NO_PURCHASE" ${currentRules.segment === 'NO_PURCHASE' ? 'selected' : ''}>Chưa từng mua</option><option value="COMPLETED_ORDER" ${currentRules.segment === 'COMPLETED_ORDER' ? 'selected' : ''}>Có đơn hoàn tất</option></select></label>
        <label>Số khách tối đa nhận<input name="maxRecipients" value="${valueOf(existingCampaign?.max_recipients)}" data-max-recipients type="number" min="1" required placeholder="Ví dụ: 100 khách"></label>
        <label>Voucher / khách<input name="perCustomer" value="${valueOf(existingCampaign?.per_customer, 1)}" type="number" min="1" max="20" required></label>
        <label>Bắt đầu nhận<input name="claimStartsAt" value="${dateInput(existingCampaign?.claim_starts_at)}" data-claim-starts-at type="datetime-local" step="60"></label>
        <label>Kết thúc nhận<input name="claimEndsAt" value="${dateInput(existingCampaign?.claim_ends_at)}" data-claim-ends-at type="datetime-local" step="60"></label>
        <label>Hạn dùng voucher<input name="useExpiryDate" value="${dateInput(existingCampaign?.use_expiry_date)}" data-use-expiry-date type="datetime-local" step="60"></label>
        <p class="admin-form-full voucher-date-help" data-campaign-date-help role="status" aria-live="polite"></p>
        <p class="admin-form-full voucher-type-help" data-campaign-help></p>
        <p class="admin-form-full voucher-type-help" data-campaign-capacity-help></p>
        <label class="admin-form-full">Mô tả<textarea name="description" maxlength="1500">${valueOf(existingCampaign?.description)}</textarea></label>
      </div>`, editing ? 'Lưu thay đổi' : 'Tạo chiến dịch', form => {
        const maxRecipients = form.querySelector('[data-max-recipients]');
        const template = form.querySelector('[data-campaign-template]');
        const perCustomer = form.querySelector('[name="perCustomer"]');
         const claimStartsAt = form.querySelector('[data-claim-starts-at]');
        const claimEndsAt = form.querySelector('[data-claim-ends-at]');
         const useExpiryDate = form.querySelector('[data-use-expiry-date]');
        const help = form.querySelector('[data-campaign-help]');
        const capacityHelp = form.querySelector('[data-campaign-capacity-help]');
         const dateHelp = form.querySelector('[data-campaign-date-help]');
        const submitButton = form.querySelector('button[type="submit"]');
        if (existingCampaign?.template_id) template.value = String(existingCampaign.template_id);
         const dateFields = [claimStartsAt, claimEndsAt, useExpiryDate].filter(Boolean);
         const existingStartValue = claimStartsAt?.value || '';
         const existingStartDate = existingStartValue ? new Date(existingStartValue) : null;
         const startAlreadyPassed = editing && existingStartDate && !Number.isNaN(existingStartDate.getTime()) && existingStartDate <= new Date();
         if (startAlreadyPassed) {
           claimStartsAt.disabled = true;
           claimStartsAt.title = 'Chiến dịch đã bắt đầu nên không thể lùi hoặc đổi lại thời gian bắt đầu.';
         }
        const markInvalidField = field => {
          const invalid = !field.validity.valid;
          field.classList.toggle('is-invalid', invalid);
          field.setAttribute('aria-invalid', String(invalid));
        };
         const setDateError = (field, message) => {
           if (!field || field.disabled) return;
           field.setCustomValidity(message || '');
           field.classList.toggle('is-invalid', Boolean(message) || !field.validity.valid);
           field.setAttribute('aria-invalid', String(Boolean(message) || !field.validity.valid));
         };
         const syncDateConstraints = () => {
           const nowValue = currentLocalDateTimeValue();
           const selected = templates.find(row => Number(row.id) === Number(template.value));
           const templateExpiryValue = toLocalDateTimeValue(selected?.expiry_date);
           const startValue = claimStartsAt?.value || '';
           const endValue = claimEndsAt?.value || '';
           const startMin = startAlreadyPassed ? '' : nowValue;
           if (claimStartsAt) {
             claimStartsAt.min = startMin;
             claimStartsAt.max = templateExpiryValue;
           }
           if (claimEndsAt) {
             claimEndsAt.min = startValue && (!startAlreadyPassed || startValue > nowValue) ? startValue : nowValue;
             claimEndsAt.max = templateExpiryValue;
           }
           if (useExpiryDate) {
             const expiryMin = [nowValue, startValue, endValue].filter(Boolean).sort().at(-1) || nowValue;
             useExpiryDate.min = expiryMin;
             useExpiryDate.max = templateExpiryValue;
           }
           dateFields.forEach(field => field.setCustomValidity(''));
           const errors = [];
           const now = new Date();
           const starts = claimStartsAt?.value ? new Date(claimStartsAt.value) : null;
           const ends = claimEndsAt?.value ? new Date(claimEndsAt.value) : null;
           const expires = useExpiryDate?.value ? new Date(useExpiryDate.value) : null;
           const valid = value => !value || !Number.isNaN(value.getTime());
           if (claimStartsAt?.value && !valid(starts)) { setDateError(claimStartsAt, 'Thời gian bắt đầu không hợp lệ.'); errors.push('Thời gian bắt đầu không hợp lệ.'); }
           else if (!startAlreadyPassed && starts && starts <= now) { setDateError(claimStartsAt, 'Thời gian bắt đầu phải từ hiện tại trở đi.'); errors.push('Thời gian bắt đầu phải từ hiện tại trở đi.'); }
           if (claimEndsAt?.value && !valid(ends)) { setDateError(claimEndsAt, 'Thời gian kết thúc nhận không hợp lệ.'); errors.push('Thời gian kết thúc nhận không hợp lệ.'); }
           else if (ends && ends <= now) { setDateError(claimEndsAt, 'Thời gian kết thúc nhận phải ở tương lai.'); errors.push('Thời gian kết thúc nhận phải ở tương lai.'); }
           if (useExpiryDate?.value && !valid(expires)) { setDateError(useExpiryDate, 'Hạn dùng voucher không hợp lệ.'); errors.push('Hạn dùng voucher không hợp lệ.'); }
           else if (expires && expires <= now) { setDateError(useExpiryDate, 'Hạn dùng voucher phải ở tương lai.'); errors.push('Hạn dùng voucher phải ở tương lai.'); }
           if (starts && ends && ends <= starts) {
             setDateError(claimEndsAt, 'Thời gian kết thúc nhận phải sau thời gian bắt đầu.');
             errors.push('Kết thúc nhận phải sau bắt đầu nhận.');
           }
           if (starts && expires && expires <= starts) {
             setDateError(useExpiryDate, 'Hạn dùng voucher phải sau thời gian bắt đầu nhận.');
             errors.push('Hạn dùng voucher phải sau bắt đầu nhận.');
           }
           if (ends && expires && expires <= ends) {
             setDateError(useExpiryDate, 'Hạn dùng voucher phải sau thời gian kết thúc nhận.');
             errors.push('Hạn dùng voucher phải sau kết thúc nhận.');
           }
           if (templateExpiryValue) {
             const templateExpiry = new Date(templateExpiryValue);
             if (starts && starts >= templateExpiry) {
               setDateError(claimStartsAt, 'Thời gian bắt đầu phải trước hạn của mẫu voucher.');
               errors.push('Các mốc thời gian phải nằm trước hạn của mẫu voucher.');
             }
             if (ends && ends > templateExpiry) {
               setDateError(claimEndsAt, 'Thời gian kết thúc không được sau hạn của mẫu voucher.');
               errors.push('Các mốc thời gian phải nằm trước hạn của mẫu voucher.');
             }
             if (expires && expires > templateExpiry) {
               setDateError(useExpiryDate, 'Hạn dùng không được sau hạn của mẫu voucher.');
               errors.push('Các mốc thời gian phải nằm trước hạn của mẫu voucher.');
             }
           }
           dateFields.forEach(field => {
             const invalid = !field.disabled && !field.validity.valid;
             field.classList.toggle('is-invalid', invalid);
             field.setAttribute('aria-invalid', String(invalid));
           });
           const dateLabels = new Map([[claimStartsAt, 'Bắt đầu nhận'], [claimEndsAt, 'Kết thúc nhận'], [useExpiryDate, 'Hạn dùng voucher']]);
           dateFields.forEach(field => {
             if (!field.disabled && !field.validity.valid && !errors.some(message => message.includes(dateLabels.get(field)))) {
               errors.push(`${dateLabels.get(field)} không nằm trong khoảng thời gian được phép.`);
             }
           });
           if (dateHelp) {
             dateHelp.textContent = [...new Set(errors)].join(' ');
             dateHelp.hidden = errors.length === 0;
           }
           return errors.length > 0 || dateFields.some(field => !field.disabled && !field.validity.valid);
         };
        const sync = () => {
          maxRecipients.required = true;
          maxRecipients.placeholder = 'Ví dụ: 100 khách';
          claimEndsAt.required = false;
          const selected = templates.find(row => Number(row.id) === Number(template.value));
          const remaining = selected?.remaining_count === null || selected?.remaining_count === undefined ? null : Number(selected.remaining_count);
          const recipients = Number(maxRecipients.value || 0);
          const each = Number(perCustomer.value || 0);
          const requested = recipients * each;
          const claimRule = recipients > 0
            ? `${recipients.toLocaleString('en-US')} khách đầu tiên đủ điều kiện sẽ nhận được voucher.`
            : 'Khách hàng đủ điều kiện sẽ nhận theo quota còn lại.';
          const requestedText = recipients > 0 && each > 0
            ? `${each.toLocaleString('en-US')} voucher/khách × ${recipients.toLocaleString('en-US')} khách = ${requested.toLocaleString('en-US')} voucher tối đa.`
            : 'Nhập số khách và số voucher/khách để tính quota.';
          help.textContent = `Khách hàng tự bấm Nhận voucher. ${requestedText} ${claimRule}`;
          const overCapacity = remaining !== null && recipients > 0 && each > 0 && requested > remaining;
          maxRecipients.setCustomValidity(overCapacity ? `Mẫu voucher chỉ còn ${remaining} voucher nhưng chiến dịch cần ${requested}.` : '');
          maxRecipients.classList.toggle('is-invalid', overCapacity);
          maxRecipients.setAttribute('aria-invalid', String(overCapacity));
           const hasDateError = syncDateConstraints();
           if (submitButton) submitButton.disabled = overCapacity || hasDateError;
          if (!selected) capacityHelp.textContent = 'Chọn mẫu voucher để kiểm tra quota còn lại.';
          else if (remaining === null) capacityHelp.textContent = 'Mẫu này không giới hạn tổng số voucher.';
          else if (recipients > 0 && each > 0 && requested > remaining) capacityHelp.textContent = `Không đủ quota: mẫu chỉ còn ${remaining.toLocaleString('en-US')} voucher nhưng cấu hình cần ${requested.toLocaleString('en-US')}.`;
          else if (remaining >= 0) {
            const maxCustomers = each > 0 ? Math.floor(remaining / each) : remaining;
            capacityHelp.textContent = `Mẫu còn ${remaining.toLocaleString('en-US')} voucher${each > 0 ? ` · với ${each.toLocaleString('en-US')} voucher/khách thì tối đa ${maxCustomers.toLocaleString('en-US')} khách` : ''}${recipients > 0 && each > 0 ? ` · chiến dịch dự kiến dùng ${requested.toLocaleString('en-US')} voucher` : ''}.`;
          }
          else capacityHelp.textContent = '';
        };
        template.addEventListener('change', sync);
        maxRecipients.addEventListener('input', sync);
        perCustomer.addEventListener('input', sync);
        form.querySelectorAll('input, select, textarea').forEach(field => {
           field.addEventListener('input', () => { markInvalidField(field); if (dateFields.includes(field)) sync(); });
           field.addEventListener('change', () => { markInvalidField(field); if (dateFields.includes(field)) sync(); });
          field.addEventListener('blur', () => markInvalidField(field));
          field.addEventListener('invalid', () => markInvalidField(field), true);
        });
        sync();
      });
    if (!result) return;
    const { segment, ...payload } = result;
    payload.issuanceMode = 'FIRST_COME';
    payload.templateId = Number(payload.templateId);
    payload.maxRecipients = payload.maxRecipients ? Number(payload.maxRecipients) : null;
    payload.perCustomer = Number(payload.perCustomer || 1);
    payload.targetRules = segment ? { segment } : {};
    const endpoint = editing
      ? `/api/v1/admin/vouchers/campaigns/${Number(existingCampaign.id)}`
      : '/api/v1/admin/vouchers/campaigns';
    await api(endpoint, { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(payload) });
    await loadCampaigns();
  }

  async function loadHistory() {
    const target = page('voucher-history');
    if (!target) return;
    const data = await api('/api/v1/admin/vouchers/history?limit=100');
    target.innerHTML = `${header('Lịch sử phát voucher', 'Theo dõi batch, khách nhận, trạng thái cấp và thao tác thu hồi có truy vết.', '')}<div class="table-responsive-wrapper"><table class="admin-table"><thead><tr><th>Thời gian</th><th>Batch</th><th>Khách hàng</th><th>Mẫu / chiến dịch</th><th>Trạng thái cấp</th><th>Voucher</th><th>Thao tác</th></tr></thead><tbody>${(data.items || []).length ? data.items.map(row => `<tr><td>${date(row.issued_at || row.batch_created_at)}</td><td>${esc(row.batch_code)}<small style="display:block;color:var(--text-muted)">${esc(row.source_type)}</small></td><td><strong>${esc(row.full_name)}</strong><small style="display:block;color:var(--text-muted)">${esc(row.email)}</small></td><td>${esc(row.template_name)}<small style="display:block;color:var(--text-muted)">${esc(row.campaign_name || '')}</small></td><td>${statusBadge(row.status)}${row.failure_reason ? `<small style="display:block;color:#a33">${esc(row.failure_reason)}</small>` : ''}</td><td>${statusBadge(row.voucher_status || '')}</td><td>${row.voucher_status === 'AVAILABLE' ? `<button class="admin-action-btn btn-delete" data-revoke="${Number(row.customer_voucher_id)}">Thu hồi</button>` : '—'}</td></tr>`).join('') : '<tr><td colspan="7" style="text-align:center;padding:2rem">Chưa có lịch sử phát voucher.</td></tr>'}</tbody></table></div>`;
    target.querySelectorAll('[data-revoke]').forEach(button => button.onclick = async () => { const reason = prompt('Lý do thu hồi voucher:'); if (!reason) return; await api(`/api/v1/admin/vouchers/customer-vouchers/${button.dataset.revoke}/revoke`, { method: 'POST', body: JSON.stringify({ reason }) }); await loadHistory(); });
  }
  async function loadCustomers() {
    const target = page('voucher-customers');
    if (!target) return;
    target.innerHTML = `${header('Khách hàng nhận voucher', 'Tra cứu và lọc nhóm khách hàng trước khi cấp voucher hoặc đối chiếu lịch sử nhận.', '')}<div class="admin-voucher-toolbar"><input data-customer-search placeholder="Tìm tên, email, số điện thoại"><select data-customer-tier><option value="">Tất cả cấp độ</option><option>STANDARD</option><option>SILVER</option><option>GOLD</option><option>PLATINUM</option><option>VIP</option></select></div><div class="table-responsive-wrapper"><table class="admin-table"><thead><tr><th>Mã KH</th><th>Khách hàng</th><th>Số điện thoại</th><th>Cấp độ</th><th>Tổng chi tiêu</th><th>Đơn hoàn tất</th><th>Trạng thái</th></tr></thead><tbody data-customer-list><tr><td colspan="7">Đang tải…</td></tr></tbody></table></div>`;
    const load = async () => { const query = new URLSearchParams({ limit: '100', search: target.querySelector('[data-customer-search]').value, memberTier: target.querySelector('[data-customer-tier]').value }); const data = await api(`/api/v1/admin/vouchers/customers?${query}`); target.querySelector('[data-customer-list]').innerHTML = (data.items || []).map(row => `<tr><td>#${Number(row.id)}</td><td><strong>${esc(row.full_name)}</strong><small style="display:block;color:var(--text-muted)">${esc(row.email)}</small></td><td>${esc(row.phone || '—')}</td><td>${esc(row.vip_tier)}</td><td>${money(row.total_spent)}</td><td>${Number(row.completed_order_count || 0)}</td><td>${Number(row.is_active) ? statusBadge('ACTIVE') : statusBadge('LOCKED')}</td></tr>`).join('') || '<tr><td colspan="7">Không có dữ liệu.</td></tr>'; };
    target.querySelector('[data-customer-search]').oninput = load; target.querySelector('[data-customer-tier]').onchange = load; await load();
  }
  async function loadManagement() {
    const target = page('voucher-management');
    if (!target) return;
    const sections = [
      ['voucher-overview', 'Tổng quan', 'fa-chart-pie'],
      ['voucher-campaigns', 'Chiến dịch', 'fa-bullhorn'],
      ['voucher-manual', 'Phát thủ công', 'fa-gift'],
      ['voucher-history', 'Lịch sử phát', 'fa-clock-rotate-left']
    ];
    target.innerHTML = `${header('Quản lý Voucher', 'Tập trung toàn bộ thao tác tạo, phát, theo dõi và thu hồi voucher trong một trang.')}
      <div class="voucher-management-nav" role="tablist" aria-label="Các chức năng quản lý voucher">
        ${sections.map(([id, label, icon]) => `<button type="button" class="voucher-inner-tab" data-voucher-section="${id}" role="tab"><i class="fa-solid ${icon}"></i><span>${label}</span></button>`).join('')}
      </div>
      <div class="voucher-management-content">
        ${sections.map(([id]) => `<section class="voucher-inner-section" data-voucher-view="${id}" role="tabpanel" hidden></section>`).join('')}
      </div>`;
    const loaders = { 'voucher-overview': loadOverview, 'voucher-campaigns': loadCampaigns, 'voucher-manual': loadManual, 'voucher-history': loadHistory };
    const activate = async sectionId => {
      target.querySelectorAll('[data-voucher-section]').forEach(button => {
        const active = button.dataset.voucherSection === sectionId;
        button.classList.toggle('active', active);
        button.setAttribute('aria-selected', String(active));
      });
      target.querySelectorAll('[data-voucher-view]').forEach(section => { section.hidden = section.dataset.voucherView !== sectionId; });
      await loaders[sectionId]?.();
    };
    target.querySelectorAll('[data-voucher-section]').forEach(button => { button.onclick = () => void activate(button.dataset.voucherSection); });
    await activate(sections.some(([id]) => id === window.__initialVoucherSection) ? window.__initialVoucherSection : 'voucher-overview');
  }
  async function load(view) {
    if (view === 'voucher-management') return loadManagement();
    if (view === 'voucher-overview') return loadOverview();
    if (view === 'voucher-manual') return loadManual();
    if (view === 'voucher-campaigns') return loadCampaigns();
    if (view === 'voucher-history') return loadHistory();
  }
  window.AdminVouchers = { load };
})();
