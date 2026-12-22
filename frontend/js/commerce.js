// Checkout helpers. Addresses and recipient snapshots stay in this browser; no DB migration.
(() => {
  const VIETNAM_TIME_ZONE = 'Asia/Ho_Chi_Minh';
  const asValidDate = value => {
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  };
  const formatVietnamDateTime = (value, options = {}) => {
    const date = asValidDate(value);
    return date ? date.toLocaleString('vi-VN', { ...options, timeZone: VIETNAM_TIME_ZONE }) : '';
  };
  const formatVietnamDateKey = value => {
    const date = asValidDate(value);
    if (!date) return '';
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
      timeZone: VIETNAM_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(date).filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  };
  const formatVietnamDate = value => formatVietnamDateTime(value, { year: 'numeric', month: '2-digit', day: '2-digit' });
  const formatVietnamTime = value => formatVietnamDateTime(value, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const formattedNumberSelector = '[data-format-number="thousands"]';
  const parseFormattedNumber = value => {
    if (typeof value === 'number') return value;
    const text = String(value ?? '').trim();
    if (!text) return NaN;
    const negative = text.startsWith('-');
    const digits = text.replace(/\D/g, '');
    if (!digits) return NaN;
    const number = Number(digits);
    return negative ? -number : number;
  };
  const formatThousands = value => {
    const number = parseFormattedNumber(value);
    return Number.isFinite(number) ? number.toLocaleString('en-US') : '';
  };
  const validateFormattedNumberInput = input => {
    if (!input.matches(formattedNumberSelector)) return;
    const value = String(input.value || '').trim();
    if (!value) {
      input.setCustomValidity(input.required ? 'Vui lòng nhập số tiền.' : '');
      return;
    }
    const number = parseFormattedNumber(value);
    if (!Number.isFinite(number)) {
      input.setCustomValidity('Vui lòng nhập số hợp lệ.');
      return;
    }
    const minAttr = input.getAttribute('min');
    const maxAttr = input.getAttribute('max');
    const min = minAttr === null || minAttr.trim() === '' ? NaN : Number(minAttr);
    const max = maxAttr === null || maxAttr.trim() === '' ? NaN : Number(maxAttr);
    if (Number.isFinite(min) && number < min) {
      input.setCustomValidity(`Giá trị tối thiểu là ${min.toLocaleString('en-US')}.`);
    } else if (Number.isFinite(max) && number > max) {
      input.setCustomValidity(`Giá trị tối đa là ${max.toLocaleString('en-US')}.`);
    } else {
      input.setCustomValidity('');
    }
  };
  const formatNumberInput = input => {
    if (!input.matches(formattedNumberSelector)) return;
    input.value = formatThousands(input.value);
    input.dataset.rawNumber = input.value.replace(/\D/g, '');
    validateFormattedNumberInput(input);
  };
  const normalizeFormattedNumberInputs = root => {
    const scope = root && typeof root.querySelectorAll === 'function' ? root : document;
    const inputs = scope.matches?.(formattedNumberSelector)
      ? [scope]
      : [...scope.querySelectorAll(formattedNumberSelector)];
    inputs.forEach(input => {
      const number = parseFormattedNumber(input.value);
      input.value = Number.isFinite(number) ? String(number) : '';
      input.dataset.rawNumber = input.value;
      validateFormattedNumberInput(input);
    });
  };
  const initFormattedNumberInputs = root => {
    const scope = root && typeof root.querySelectorAll === 'function' ? root : document;
    const inputs = scope.matches?.(formattedNumberSelector)
      ? [scope]
      : [...scope.querySelectorAll(formattedNumberSelector)];
    inputs.forEach(input => {
      input.type = 'text';
      input.inputMode = 'numeric';
      input.autocomplete = 'off';
      input.classList.add('formatted-number-input');
      if (!input.dataset.formattedNumberReady) {
        input.dataset.formattedNumberReady = '1';
        input.addEventListener('focus', () => {
          if (!input.matches(formattedNumberSelector)) return;
          input.value = input.value.replace(/\D/g, '');
        });
        input.addEventListener('input', () => {
          if (!input.matches(formattedNumberSelector)) return;
          input.value = input.value.replace(/\D/g, '');
          input.dataset.rawNumber = input.value;
          validateFormattedNumberInput(input);
        });
        input.addEventListener('blur', () => formatNumberInput(input));
        input.addEventListener('invalid', () => validateFormattedNumberInput(input));
      }
      formatNumberInput(input);
    });
  };
  document.addEventListener('submit', event => normalizeFormattedNumberInputs(event.target), true);
  const token = () => sessionStorage.getItem('auralie_token');
  async function request(url, { responseEnvelope = false, _retried = false, timeoutMs = 0, signal, ...options } = {}) {
    const timeout = Number(timeoutMs);
    const controller = !signal && Number.isFinite(timeout) && timeout > 0 && typeof AbortController !== 'undefined'
      ? new AbortController()
      : null;
    let timedOut = false;
    const timeoutId = controller ? setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeout) : null;
    let response;
    try {
      response = await fetch(url, {
        ...options,
        ...(signal || controller ? { signal: signal || controller.signal } : {}),
        headers: { 'Content-Type': 'application/json', ...(token() ? { Authorization: `Bearer ${token()}` } : {}), ...options.headers }
      });
    } catch (error) {
      if (timedOut) {
        const timeoutError = new Error('Yêu cầu mất quá nhiều thời gian. Vui lòng thử lại sau ít giây.');
        timeoutError.code = 'REQUEST_TIMEOUT';
        timeoutError.status = 408;
        throw timeoutError;
      }
      throw error;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
    const rawText = await response.text();
    let result = null;
    if (rawText) {
      try {
        result = JSON.parse(rawText);
      } catch {
        result = null;
      }
    }
    if (!result && !_retried && [502, 503, 504].includes(response.status)) {
      await new Promise(resolve => setTimeout(resolve, 700));
      return request(url, { responseEnvelope, _retried: true, timeoutMs, ...options });
    }
    if (!response.ok || !result || result.status !== 'success') {
      const error = new Error(result?.message || (response.status >= 500 ? 'Máy chủ đang khởi động lại, vui lòng thử lại sau giây lát.' : 'Không thể thực hiện yêu cầu.'));
      error.status = response.status;
      throw error;
    }
    return responseEnvelope ? result : result.data;
  }
  function dialog(title, content, confirmText = 'Tiếp tục', setup = () => {}, cancelText = 'Quay lại') {
    return new Promise(resolve => {
      const previous = document.activeElement;
      const overlay = document.createElement('div');
      overlay.className = 'commerce-overlay';
      const dialogModifier = `${String(content).includes('refund-request-form') ? ' refund-request-dialog' : ''}${String(content).includes('batch-import-list') ? ' batch-import-dialog' : ''}${String(content).includes('inventory-history-detail') ? ' inventory-history-dialog' : ''}`;
      const cancelBtnHtml = cancelText ? `<button type="button" class="commerce-cancel">${escape(cancelText)}</button>` : '';
      const confirmBtnHtml = confirmText ? `<button type="submit" class="btn-primary-luxury">${escape(confirmText)}</button>` : '';
      overlay.innerHTML = `<section class="commerce-dialog${dialogModifier}" role="dialog" aria-modal="true" aria-labelledby="commerce-title" tabindex="-1"><button type="button" class="commerce-close" aria-label="Đóng">×</button><h2 id="commerce-title">${escape(title)}</h2><form>${content}<div class="commerce-actions">${cancelBtnHtml}${confirmBtnHtml}</div></form></section>`;
      const oldOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      document.body.append(overlay);
      const form = overlay.querySelector('form');
      const close = value => {
        document.removeEventListener('keydown', onKey);
        overlay.remove();
        document.body.style.overflow = oldOverflow;
        previous?.focus();
        resolve(value);
      };
      const onKey = event => {
        if (event.key === 'Escape') close(null);
        if (event.key === 'Tab') {
          const nodes = [...overlay.querySelectorAll('button,input,select,textarea,a[href]')].filter(el => !el.disabled && el.offsetParent !== null);
          const first = nodes[0], last = nodes.at(-1);
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }
      };
      overlay.querySelector('.commerce-close').onclick = () => close(null);
      const cancelBtn = overlay.querySelector('.commerce-cancel');
      if (cancelBtn) cancelBtn.onclick = () => close(null);
      overlay.onclick = event => { if (event.target === overlay) close(null); };
      form.onsubmit = event => { event.preventDefault(); normalizeFormattedNumberInputs(form); if (form.reportValidity()) close(Object.fromEntries(new FormData(form))); };
      document.addEventListener('keydown', onKey);
      initFormattedNumberInputs(form);
      setup(form, close);
      (form.querySelector('input,select,textarea') || overlay.querySelector('.commerce-dialog')).focus();
    });
  }
  const notify = (message, title = 'Thông báo') => dialog(title, `<p>${escape(message)}</p>`, 'Đã hiểu', () => {}, '');
  function redirectToLogin(returnTo) {
    sessionStorage.setItem('commerce_return', returnTo);
    location.href = 'login.html';
  }

  async function requireUser(returnTo = 'cart.html', action = 'thêm sản phẩm vào giỏ hàng và thanh toán') {
    try { if (token()) return await request('/api/v1/auth/me'); } catch (error) { /* Request login again. */ }
    sessionStorage.removeItem('auralie_token');
    sessionStorage.removeItem('auralie_user');
    const answer = await dialog('Yêu cầu đăng nhập', `<p>Vui lòng đăng nhập để ${escape(action)}.</p>`, 'Đăng nhập');
    if (answer) redirectToLogin(returnTo);
    return null;
  }
  const key = user => `auralie_shipping_${user.id}`;
  const draftKey = 'auralie_checkout_draft';
  const currentUserId = () => {
    try { return String(JSON.parse(sessionStorage.getItem('auralie_user'))?.id || 'guest'); } catch { return 'guest'; }
  };
  function normalizeCart(cart) {
    return cart.map(item => ({ ...item, cartKey: item.cartKey || crypto.randomUUID(), selected: item.selected === true }));
  }
  const cartStockQuantity = item => {
    const raw = item?.stockQuantity ?? item?.stock_quantity;
    if (raw === undefined || raw === null || raw === '') return null;
    const value = Number(raw);
    return Number.isFinite(value) ? Math.max(0, value) : null;
  };
  const isCartItemStockUnavailable = item => {
    const stockQuantity = cartStockQuantity(item);
    if (stockQuantity === null) return false;
    return stockQuantity < Math.max(1, Number(item?.qty || 1));
  };
  const isCartItemUnavailable = item => item?.isActive === false
    || Number(item?.is_active) === 0
    || Boolean(item?.isStockUnavailable)
    || isCartItemStockUnavailable(item);
  const selectedItems = () => {
    let cart;
    try { cart = window.getCart ? window.getCart() : JSON.parse(localStorage.getItem('auralie_cart') || '[]'); } catch { cart = []; }
    return Array.isArray(cart)
      ? cart.filter(item => item.selected === true && !isCartItemUnavailable(item))
      : [];
  };
  async function refreshCartPrices() {
    if (typeof window.getCart !== 'function' || typeof window.saveCart !== 'function') return { changed: false };
    const cart = window.getCart();
    if (!Array.isArray(cart) || !cart.length) return { changed: false };

    const productRequests = new Map();
    const updates = new Map();
    let changed = false;
    await Promise.all(cart.map(async item => {
      const variantId = Number(item.variantId ?? item.variant_id);
      const productId = Number(item.productId ?? item.id);
      if (!Number.isInteger(productId) || productId <= 0) return;
      try {
        if (!productRequests.has(productId)) productRequests.set(productId, request(`/api/v1/products/${productId}`));
        const product = await productRequests.get(productId);
        const isActive = Number(product.is_active) !== 0;
        if (!isActive) {
          changed = true;
          updates.set(item.cartKey, { ...item, isActive: false, isStockUnavailable: false, selected: false });
          return;
        }
        if (!Number.isInteger(variantId) || variantId <= 0) return;
        const variant = (product.variants || []).find(entry => Number(entry.id) === variantId);
        if (!variant) {
          changed = true;
          updates.set(item.cartKey, { ...item, isStockUnavailable: true, selected: false });
          return;
        }
        const price = Number(variant.variant_price ?? product.price ?? 0);
        if (!Number.isFinite(price) || price <= 0) return;
        const stockQuantity = Math.max(0, Number(variant.stock_quantity ?? 0));
        const isStockUnavailable = stockQuantity < Math.max(1, Number(item.qty || 1));
        const photo = (product.images || []).find(image => Number(image.variant_id) === variantId)
          || (product.images || []).find(image => image.color && image.color === variant.color)
          || (product.images || [])[0];
        const fresh = {
          ...item,
          id: product.id,
          productId: product.id,
          variantId: variant.id,
          name: product.name,
          size: variant.size,
          color: variant.color,
          category: product.category_name || product.category || item.category,
          price,
          stockQuantity,
          isActive,
          isStockUnavailable,
          selected: isActive && !isStockUnavailable ? item.selected === true : false,
          img: photo?.image_url || item.img || ''
        };
        if (item.isActive === undefined
          || Number(item.price) !== price
          || Number(item.stockQuantity ?? item.stock_quantity) !== fresh.stockQuantity
          || (item.isActive !== undefined && Boolean(item.isActive) !== isActive)
          || (item.is_active !== undefined && Boolean(item.is_active) !== isActive)
          || Boolean(item.isStockUnavailable) !== isStockUnavailable
          || (isStockUnavailable && item.selected === true)
          || (!isActive && item.selected === true)) changed = true;
        updates.set(item.cartKey, fresh);
      } catch (_) {
        // Keep the local line when the catalog endpoint is temporarily unavailable.
      }
    }));

    if (changed) {
      const latest = window.getCart();
      window.saveCart(latest.map(item => updates.get(item.cartKey) || item));
    }
    return { changed };
  }
  const selectionSignature = (items = selectedItems()) => JSON.stringify(items.map(item => [item.cartKey, Number(item.qty || 1), Number(item.price)]));
  async function checkoutAttempt(userId, payload) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(payload)));
    const signature = [...new Uint8Array(bytes)].map(value => value.toString(16).padStart(2, '0')).join('');
    const storageKey = `auralie_checkout_attempt_${userId}_${signature}`;
    const allocate = () => {
      const saved = localStorage.getItem(storageKey);
      if (saved) return saved;
      const id = crypto.randomUUID();
      localStorage.setItem(storageKey, id);
      return id;
    };
    const key = navigator.locks ? await navigator.locks.request(storageKey, allocate) : allocate();
    return { key, clear: () => { if (localStorage.getItem(storageKey) === key) localStorage.removeItem(storageKey); } };
  }
  function readDraft() {
    try {
      const draft = JSON.parse(sessionStorage.getItem(draftKey));
      return draft && draft.userId === currentUserId() ? draft : {};
    } catch { return {}; }
  }
  function saveDraft(extra = {}) {
    const previous = readDraft();
    const draft = { ...previous, userId: currentUserId(), items: selectedItems(), couponCode: 'appliedCouponCode' in window ? window.appliedCouponCode || '' : previous.couponCode || '', customerVoucherId: 'appliedVoucherId' in window ? window.appliedVoucherId || null : previous.customerVoucherId || null, discount: 'appliedCouponDiscount' in window ? window.appliedCouponDiscount || 0 : previous.discount || 0, voucherDiscount: 'appliedVoucherDiscount' in window ? window.appliedVoucherDiscount || 0 : previous.voucherDiscount || 0, voucherFreeShipping: 'appliedVoucherFreeShipping' in window ? Boolean(window.appliedVoucherFreeShipping) : Boolean(previous.voucherFreeShipping), signature: selectionSignature(), ...extra };
    sessionStorage.setItem(draftKey, JSON.stringify(draft));
    return draft;
  }
  function restoreDraft() {
    const draft = readDraft();
    const manualCouponEnabled = Boolean(document.getElementById('coupon-code-input'));
    window.appliedCouponCode = manualCouponEnabled ? draft.couponCode || null : null;
    window.appliedCouponDiscount = manualCouponEnabled && draft.signature === selectionSignature() ? draft.discount || 0 : 0;
    window.appliedVoucherId = draft.signature === selectionSignature() ? draft.customerVoucherId || null : null;
    window.appliedVoucherDiscount = draft.signature === selectionSignature() ? draft.voucherDiscount || 0 : 0;
    window.appliedVoucherFreeShipping = draft.signature === selectionSignature() ? Boolean(draft.voucherFreeShipping) : false;
    const input = document.getElementById('coupon-code-input');
    if (input) input.value = draft.couponCode || '';
    return draft;
  }
  let couponRevision = 0;
  async function refreshCoupon(strict = false) {
    if (window.appliedVoucherId) return refreshVoucher(strict);
    const revision = ++couponRevision;
    const signature = selectionSignature();
    const items = selectedItems();
    const code = window.appliedCouponCode;
    window.appliedCouponDiscount = 0;
    if (!code || !items.length) { saveDraft(); window.renderCartPage?.(); return; }
    try {
      const subtotal = items.reduce((sum, item) => sum + Number(item.price) * Number(item.qty || 1), 0);
      const result = await request('/api/v1/coupons/apply', { method: 'POST', body: JSON.stringify({ code, orderAmount: subtotal }) });
      if (revision !== couponRevision || signature !== selectionSignature()) {
        if (strict) throw new Error('Giỏ hàng vừa thay đổi. Vui lòng kiểm tra lại sản phẩm đã chọn.');
        return;
      }
      window.appliedCouponDiscount = Math.min(subtotal, Math.max(0, Number(result.discountAmount) || 0));
      window.couponMessage = '';
      saveDraft();
    } catch (error) {
      if (revision === couponRevision) { window.couponMessage = error.message; saveDraft(); }
      if (strict) throw error;
    } finally { window.renderCartPage?.(); renderCheckoutSummary(); }
  }
  let voucherRevision = 0;
  async function refreshVoucher(strict = false) {
    const revision = ++voucherRevision;
    const signature = selectionSignature();
    const items = selectedItems();
    const voucherId = Number(window.appliedVoucherId || 0);
    window.appliedVoucherDiscount = 0;
    window.appliedVoucherFreeShipping = false;
    if (!voucherId || !items.length) { saveDraft(); window.renderCartPage?.(); renderCheckoutSummary(); return; }
    try {
      const subtotal = items.reduce((sum, item) => sum + Number(item.price) * Number(item.qty || 1), 0);
      const result = await request(`/api/v1/vouchers/wallet/${voucherId}/validate`, { method: 'POST', body: JSON.stringify({ subtotal, items: items.map(item => ({ productId: item.productId ?? item.id, variantId: item.variantId ?? item.variant_id, size: item.size, color: item.color, quantity: Number(item.qty || 1) })) }) });
      if (revision !== voucherRevision || signature !== selectionSignature()) { if (strict) throw new Error('Giỏ hàng vừa thay đổi. Vui lòng kiểm tra lại voucher.'); return; }
      window.appliedVoucherDiscount = Math.min(subtotal, Math.max(0, Number(result.discountAmount) || 0));
      window.appliedVoucherFreeShipping = Boolean(result.freeShipping);
      const voucherDiscountText = result.freeShipping
        ? 'được miễn phí vận chuyển'
        : `được giảm ${formatThousands(result.discountAmount)} ₫`;
      window.voucherMessage = `Đã áp dụng “${result.name || 'voucher'}”: ${voucherDiscountText}. Tổng tiền đã cập nhật.`;
      saveDraft();
    } catch (error) {
      if (revision === voucherRevision) { window.voucherMessage = error.message; window.appliedVoucherId = null; saveDraft(); }
      if (strict) throw error;
    } finally { window.renderCartPage?.(); renderCheckoutSummary(); }
  }
  function cartChanged() {
    window.appliedCouponDiscount = 0;
    window.appliedVoucherDiscount = 0;
    window.appliedVoucherFreeShipping = false;
    shippingQuote = null;
    shippingQuoteError = '';
    saveDraft();
    void refreshCoupon();
  }
  async function applyCoupon(value) {
    if (!selectedItems().length) { await notify('Vui lòng tick chọn sản phẩm trước khi áp dụng mã giảm giá.'); return; }
    window.appliedVoucherId = null;
    window.appliedVoucherDiscount = 0;
    window.appliedVoucherFreeShipping = false;
    window.appliedCouponCode = value.trim().toUpperCase() || null;
    window.couponMessage = '';
    const button = document.getElementById('apply-coupon-btn');
    if (button) button.disabled = true;
    try {
      await refreshCoupon(true);
      await notify(window.appliedCouponCode ? `Đã áp dụng mã ${window.appliedCouponCode} cho các sản phẩm đã chọn.` : 'Đã bỏ mã giảm giá.');
    } catch (error) { await notify(error.message); }
    finally { if (button) button.disabled = false; }
  }
  function completePurchase(items) {
    const bought = new Map(items.map(item => [item.cartKey, Number(item.qty || 1)]));
    const remaining = window.getCart().flatMap(item => {
      if (!bought.has(item.cartKey)) return [item];
      const quantity = Number(item.qty || 1) - bought.get(item.cartKey);
      return quantity > 0 ? [{ ...item, qty: quantity, selected: false }] : [];
    });
    window.appliedCouponCode = null;
    window.appliedCouponDiscount = 0;
    window.appliedVoucherId = null;
    window.appliedVoucherDiscount = 0;
    window.appliedVoucherFreeShipping = false;
    window.couponMessage = '';
    sessionStorage.removeItem(draftKey);
    window.saveCart(remaining);
  }
  const normalizeName = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
  let divisionsPromise;
  function loadDivisions() {
    if (!divisionsPromise) divisionsPromise = fetch('assets/vn-addresses.json').then(response => {
      if (!response.ok) throw new Error('Không tải được danh sách địa chỉ. Vui lòng tải lại trang.');
      return response.json();
    }).then(data => {
      if (!Array.isArray(data) || !data.length || !data.every(p => Array.isArray(p.wards))) throw new Error('Danh sách địa chỉ không hợp lệ.');
      return data;
    }).catch(error => { divisionsPromise = null; throw error; });
    return divisionsPromise;
  }
  function addressFields(current = {}) {
    const id = `address-${crypto.randomUUID()}`;
    return `<div class="address-picker" data-picker-id="${id}">
      <div class="address-suggestion-field"><label>Tỉnh / Thành phố<input name="province" autocomplete="shipping address-level1" required placeholder="Gõ để tìm tỉnh / thành phố" value="${escape(current.province || '')}"></label>
        <span class="address-province-error" id="${id}-province-error" role="status" hidden>Vui lòng chọn tỉnh/thành phố trước</span></div>
      <div class="address-suggestion-field"><label>Phường / Xã<input name="ward" autocomplete="shipping address-level2" required readonly aria-disabled="true" placeholder="Chọn tỉnh / thành phố trước" value="${escape(current.ward || '')}"></label></div>
      <div class="address-suggestion-field"><label>Đường<input name="street" autocomplete="shipping address-line1" required placeholder="Tìm đường đã lưu hoặc nhập tên đường" value="${escape(current.street || '')}"></label></div>
      <label>Số nhà / Tòa nhà / Căn hộ<input name="houseNumber" autocomplete="shipping address-line2" required placeholder="Ví dụ: Số 25, căn hộ A12" value="${escape(current.houseNumber || '')}"></label>
      <input type="hidden" name="provinceCode"><input type="hidden" name="wardCode"><input type="hidden" name="address">
      ${current.address && !current.provinceCode ? `<p class="address-legacy">Địa chỉ trước đây: ${escape(current.address)}. Vui lòng chọn lại tỉnh và phường/xã để lưu theo từng mục.</p>` : ''}
      <p class="address-picker-status" role="status">Đang tải danh sách tỉnh / thành phố…</p>
    </div>`;
  }
  function mountAddressSuggestions(input, id, getOptions) {
    const list = document.createElement('ul');
    list.id = id;
    list.className = 'address-suggestions';
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', input.closest('label').textContent.trim());
    input.closest('label').after(list);
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', id);
    let options = [];
    let activeIndex = -1;

    function close() {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      activeIndex = -1;
    }
    function render() {
      close();
      const term = normalizeName(input.value.trim());
      options = getOptions().filter(value => normalizeName(value).includes(term));
      if (!options.length || input.disabled || input.readOnly) return;
      list.replaceChildren(...options.map((value, index) => {
        const option = document.createElement('li');
        option.id = id + '-' + index;
        option.dataset.index = index;
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', 'false');
        option.textContent = value;
        return option;
      }));
      list.hidden = false;
      list.style.setProperty('--address-list-top', (input.offsetTop + input.offsetHeight + 4) + 'px');
      list.scrollTop = 0;
      input.setAttribute('aria-expanded', 'true');
    }
    function select(index) {
      input.value = options[index];
      input.dispatchEvent(new Event('input', { bubbles: true }));
      close();
    }
    close();
    for (const event of ['focus', 'click', 'input']) input.addEventListener(event, render);
    input.addEventListener('blur', close);
    list.addEventListener('mousedown', event => event.preventDefault());
    list.addEventListener('click', event => {
      const option = event.target.closest('[data-index]');
      if (option) select(Number(option.dataset.index));
    });
    input.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !list.hidden) {
        event.preventDefault();
        event.stopPropagation();
        close();
      } else if (event.key === 'Enter' && activeIndex >= 0) {
        event.preventDefault();
        select(activeIndex);
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (list.hidden) render();
        if (list.hidden) return;
        event.preventDefault();
        list.children[activeIndex]?.setAttribute('aria-selected', 'false');
        const direction = event.key === 'ArrowDown' ? 1 : -1;
        activeIndex = activeIndex === -1 && direction === -1 ? options.length - 1
          : (activeIndex + direction + options.length) % options.length;
        const option = list.children[activeIndex];
        option.setAttribute('aria-selected', 'true');
        input.setAttribute('aria-activedescendant', option.id);
        if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;
        if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight) {
          list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight;
        }
      }
    });
    if (document.activeElement === input) render();
  }

  async function mountAddressPicker(form, user, current = {}) {
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    const picker = form.querySelector('.address-picker');
    const status = picker.querySelector('.address-picker-status');
    const { province: provinceInput, ward: wardInput, street: streetInput } = form.elements;
    const provinceError = picker.querySelector('.address-province-error');
    provinceInput.setAttribute('aria-describedby', provinceError.id);
    wardInput.addEventListener('focus', () => {
      if (!wardInput.readOnly) return;
      provinceError.hidden = false;
      provinceInput.setAttribute('data-province-warning', '');
    });
    try {
      const provinces = await loadDivisions();
      let wards = [];
      let streets = [];
      let activeCode = null;
      const findProvince = () => provinces.find(p => normalizeName(p.name) === normalizeName(provinceInput.value.trim()));
      function update() {
        const province = findProvince();
        if (activeCode !== province?.code) {
          wardInput.value = province?.code === Number(current.provinceCode) ? current.ward || '' : '';
          activeCode = province?.code;
        }
        provinceInput.setCustomValidity(province ? '' : 'Vui lòng chọn tỉnh / thành phố trong danh sách gợi ý.');
        wardInput.readOnly = !province;
        wardInput.setAttribute('aria-disabled', String(!province));
        if (province && !provinceError.hidden) {
          provinceError.hidden = true;
          provinceInput.removeAttribute('data-province-warning');
        }
        wardInput.placeholder = province ? 'Gõ để tìm phường / xã' : 'Chọn tỉnh / thành phố trước';
        wards = province?.wards || [];
        const ward = wards.find(w => normalizeName(w.name) === normalizeName(wardInput.value.trim()));
        wardInput.setCustomValidity(ward ? '' : 'Vui lòng chọn phường / xã thuộc tỉnh / thành phố đã chọn.');
        form.elements.provinceCode.value = province?.code || '';
        form.elements.wardCode.value = ward?.code || '';
        streets = [...new Set(savedAddresses(user).filter(entry => Number(entry.provinceCode) === province?.code && Number(entry.wardCode) === ward?.code).map(entry => entry.street).filter(Boolean))];
        form.elements.address.value = province && ward ? [form.elements.houseNumber.value.trim(), form.elements.street.value.trim(), ward.name, province.name].filter(Boolean).join(', ') : '';
      }
      for (const field of ['province', 'ward', 'street', 'houseNumber']) form.elements[field].addEventListener('input', update);
      update();
      const id = picker.dataset.pickerId;
      mountAddressSuggestions(provinceInput, id + '-provinces', () => provinces.map(province => province.name));
      mountAddressSuggestions(wardInput, id + '-wards', () => wards.map(ward => ward.name));
      mountAddressSuggestions(streetInput, id + '-streets', () => streets);
      status.textContent = 'Chọn tỉnh, phường/xã từ gợi ý. Tên đường có thể nhập mới.';
      submit.disabled = false;
      return true;
    } catch (error) { status.textContent = error.message; return false; }
  }
  const normalizePhone = value => value?.replace(/[\s.-]/g, '');
  const validPhone = value => /^(0|\+84)[0-9]{8,11}$/.test(normalizePhone(value));
  const validShipping = value => Boolean(value && value.fullName?.trim() && value.fullName.length <= 100 && validPhone(value.phone) && value.address?.trim().length >= 5);

  function setupCheckoutShippingValidation(form) {
    const requirements = {
      fullName: 'Nhập họ tên người nhận, tối đa 100 ký tự.',
      phone: 'Nhập số điện thoại bắt đầu bằng 0 hoặc +84, theo sau là 8–11 chữ số.',
      province: 'Chọn tỉnh / thành phố trong danh sách gợi ý.',
      ward: 'Chọn phường / xã thuộc tỉnh / thành phố đã chọn.',
      street: 'Nhập tên đường hoặc chọn từ gợi ý.',
      houseNumber: 'Nhập số nhà, tên tòa nhà hoặc số căn hộ.'
    };
    const fields = Object.entries(requirements).map(([name, message]) => {
      const input = form.elements[name];
      const error = document.createElement('span');
      error.id = `checkout-error-${name}`;
      error.className = 'checkout-field-error';
      error.hidden = true;
      error.textContent = message;
      input.setAttribute('aria-describedby', [input.getAttribute('aria-describedby'), error.id].filter(Boolean).join(' '));
      input.closest('label').after(error);
      return { input, error };
    });

    function validateField(field, showError) {
      const { input, error } = field;
      const valid = input.disabled || input.readOnly || (input.validity.valid && input.value.trim() &&
        (input.name !== 'phone' || validPhone(input.value)));
      const invalid = !valid && showError;
      if (invalid) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
      error.hidden = !invalid;
      return Boolean(valid);
    }

    form.addEventListener('input', () => {
      fields.forEach(field => validateField(field, !field.error.hidden));
    });
    form.addEventListener('focusout', event => {
      const field = fields.find(({ input }) => input === event.target);
      if (field && (field.input.value || !field.error.hidden)) validateField(field, true);
    });
    return () => {
      const invalidFields = fields.filter(field => !validateField(field, true));
      if (invalidFields.length) invalidFields[0].input.focus();
      return invalidFields.length === 0;
    };
  }
  function savedAddresses(user) {
    try { const addresses = JSON.parse(localStorage.getItem(key(user)) || '[]'); return Array.isArray(addresses) ? addresses.filter(validShipping) : []; } catch { return []; }
  }
  async function addresses(user) {
    const saved = savedAddresses(user);
    if (!saved.length) {
      const profile = await request('/api/v1/users/shipping-info');
      const entry = { fullName: profile.fullName, phone: profile.phone, address: profile.address };
      if (validShipping(entry)) saved.push(entry);
    }
    return saved;
  }
  let checkoutReady = false;
  let validateShippingForm;
  let checkoutEntries = [];
  let checkoutAddressIndex = 0;
  let shippingQuote = null;
  let shippingQuoteError = '';
  let shippingQuoteRequest = 0;
  const addressKey = entry => JSON.stringify([entry.fullName, entry.phone, entry.address]);
  async function refreshShippingQuote(paymentMethod = readDraft().paymentMethod || 'SEPAY_QR', address = checkoutEntries[checkoutAddressIndex]) {
    const requestId = ++shippingQuoteRequest;
    const items = selectedItems();
    if (requestId !== shippingQuoteRequest) return null;
    shippingQuote = items.length ? 0 : null;
    shippingQuoteError = '';
    renderCheckoutSummary();
    return shippingQuote;
  }
  function renderDeliveryCard() {
    const entry = checkoutEntries[checkoutAddressIndex];
    if (!entry) return;
    document.getElementById('checkout-recipient').innerHTML = `<div class="delivery-card" id="checkout-address">
      <div class="delivery-person"><span class="delivery-label">Người nhận</span><strong>${escape(entry.fullName)}</strong><span>${escape(entry.phone)}</span></div>
      <div class="delivery-location"><span class="delivery-label">Địa chỉ giao hàng</span><p>${escape(entry.address)}</p></div>
      <div class="delivery-actions"><button type="button" id="change-delivery-address">Thay đổi</button><a class="checkout-edit-address" href="shipping.html?checkout=1&addressIndex=${checkoutAddressIndex}">Sửa địa chỉ</a></div>
    </div>`;
    void refreshShippingQuote(readDraft().paymentMethod || 'SEPAY_QR', entry);
    document.getElementById('change-delivery-address').onclick = async () => {
      const result = await dialog('Chọn địa chỉ nhận hàng', `<div class="address-book-list">${checkoutEntries.map((address, i) => `<label class="address-book-option"><input type="radio" name="addressIndex" value="${i}" ${i === checkoutAddressIndex ? 'checked' : ''} required><span class="address-book-content"><span class="address-book-person"><strong>${escape(address.fullName)}</strong><span>${escape(address.phone)}</span></span><span class="address-book-location">${escape(address.address)}</span>${i === checkoutAddressIndex ? '<span class="address-book-badge">Đang sử dụng</span>' : ''}</span></label>`).join('')}</div><a class="address-book-add" href="shipping.html?checkout=1&new=1"><span aria-hidden="true">＋</span> Thêm địa chỉ mới</a>`, 'Giao đến địa chỉ này');
      if (result && checkoutEntries[Number(result.addressIndex)]) {
        checkoutAddressIndex = Number(result.addressIndex);
        saveDraft({ addressKey: addressKey(checkoutEntries[checkoutAddressIndex]) });
        renderDeliveryCard();
      }
    };
  }
  function renderCheckoutButton() {
    const button = document.querySelector('#checkout-page #btn-proceed-checkout');
    if (!button || button.dataset.submitting === '1') return;
    const methods = {
      SEPAY_QR: ['fa-solid fa-qrcode', 'Thanh toán qua SePay'],
      COD: ['fa-solid fa-money-bill-wave', 'THANH TOÁN', 'KHI NHẬN HÀNG']
    };
    const method = readDraft().paymentMethod;
    const [icon, label, detail] = methods[Object.hasOwn(methods, method) ? method : 'SEPAY_QR'];
    button.classList.toggle('checkout-cod-button', method === 'COD');
    button.innerHTML = `<i class="${icon}" aria-hidden="true"></i><span class="checkout-payment-label">${label}${detail ? `<small>${detail}</small>` : ''}</span>`;
  }

  function renderCheckoutSummary() {
    const container = document.getElementById('checkout-items');
    if (!container || !window.getCart) return;
    const items = selectedItems();
    const money = amount => Number(amount).toLocaleString('en-US') + ' ₫';
    const subtotal = items.reduce((sum, item) => sum + Number(item.price) * Number(item.qty || 1), 0);
    const discount = Math.min(subtotal, window.appliedVoucherId ? window.appliedVoucherDiscount || 0 : window.appliedCouponDiscount || 0);
    const shippingFee = Number.isFinite(shippingQuote) ? shippingQuote : null;
    container.innerHTML = items.length ? items.map(item => `<div class="checkout-line">${item.img ? `<img src="${escape(item.img)}" alt="">` : '<span class="product-image-placeholder" aria-label="Chưa có ảnh sản phẩm"></span>'}<div><strong>${escape(item.name)}</strong><p>${escape(item.size || '')} / ${escape(item.color || '')} · Số lượng: ${Number(item.qty || 1)}</p><p>${money(Number(item.price) * Number(item.qty || 1))}</p></div></div>`).join('') : '<p>Chưa chọn sản phẩm để thanh toán. <a href="cart.html">Quay lại giỏ hàng</a></p>';
    document.getElementById('checkout-subtotal').textContent = money(subtotal);
    document.getElementById('checkout-discount').textContent = '-' + money(discount);
    const shippingElement = document.getElementById('checkout-shipping-fee');
    if (shippingElement) shippingElement.textContent = shippingFee === null
      ? 'Đang cập nhật'
      : 'Miễn phí vận chuyển';
    document.getElementById('checkout-total').textContent = shippingFee === null
      ? '—'
      : money(Math.max(0, subtotal - discount + (window.appliedVoucherFreeShipping ? 0 : shippingFee)));
    document.getElementById('coupon-status').textContent = window.voucherMessage || window.couponMessage || '';
    const button = document.getElementById('btn-proceed-checkout');
    if (button.dataset.submitting !== '1') {
      const addressForm = document.getElementById('checkout-shipping-form');
      button.disabled = !checkoutReady || !items.length;
      renderCheckoutButton();
    }
  }
  async function checkoutPage() {
    if (!document.getElementById('checkout-page')) return;
    const container = document.getElementById('checkout-recipient');
    try {
      const user = await requireUser('checkout.html');
      if (!user) return;
      const priceSync = await refreshCartPrices();
      if (priceSync.changed) renderCheckoutSummary();
      if (!selectedItems().length) { container.innerHTML = '<p>Vui lòng quay lại giỏ hàng và chọn sản phẩm cần mua.</p>'; renderCheckoutSummary(); return; }
      checkoutEntries = await addresses(user);
      if (checkoutEntries.length) {
        const savedIndex = checkoutEntries.findIndex(entry => addressKey(entry) === readDraft().addressKey);
        checkoutAddressIndex = savedIndex >= 0 ? savedIndex : 0;
        renderDeliveryCard();
      } else {
        container.innerHTML = `<p>Nhập thông tin người nhận để đặt hàng.</p><form id="checkout-shipping-form" novalidate>
          <label>Họ tên người nhận<input name="fullName" required maxlength="100" autocomplete="shipping name" placeholder="Nhập họ tên người nhận" value="${escape(user.fullName)}"></label>
          <label>Số điện thoại<input name="phone" type="tel" required autocomplete="shipping tel" placeholder="Ví dụ: 0912 345 678"></label>
          ${addressFields()}
          <button type="submit" hidden>Kiểm tra thông tin</button>
        </form>`;
        const form = document.getElementById('checkout-shipping-form');
        form.onsubmit = event => { event.preventDefault(); document.getElementById('btn-proceed-checkout').click(); };
        if (!await mountAddressPicker(form, user)) return;
        validateShippingForm = setupCheckoutShippingValidation(form);
      }
      checkoutReady = true;
      await loadVoucherWallet();
      await refreshCoupon();
      renderCheckoutSummary();
    } catch (error) { container.textContent = error.message; }
  }

  async function resolveLegacyCartItem(item) {
    const name = String(item.name || '').trim();
    const search = name || String(item.id || '').replace(/^prod-/, '');
    if (!search) throw new Error('Giỏ hàng có sản phẩm thiếu thông tin. Vui lòng chọn lại sản phẩm.');
    const candidates = await request(`/api/v1/products?search=${encodeURIComponent(search)}`);
    const matches = candidates.filter(product => name
      ? product.name.toLowerCase() === name.toLowerCase()
      : product.slug === search || String(product.id) === search);
    const match = matches.find(product => Number(product.id) === Number(item.productId ?? item.id))
      || (matches.length === 1 ? matches[0] : null);
    if (!match) throw new Error(`“${name}” không còn trong danh mục. Vui lòng cập nhật sản phẩm trong giỏ hàng.`);

    const product = await request(`/api/v1/products/${match.id}`);
    const available = product.variants.filter(variant => Number(variant.stock_quantity) >= Number(item.qty || 1));
    if (!available.length) throw new Error(`“${product.name}” không đủ tồn kho. Vui lòng cập nhật số lượng trong giỏ hàng.`);

    const exactMatches = available.filter(variant =>
      normalizeName(String(variant.size || '')) === normalizeName(String(item.size || '')) &&
      normalizeName(String(variant.color || '')) === normalizeName(String(item.color || '')));
    let variant = exactMatches.length === 1 ? exactMatches[0] : null;
    if (!variant) {
      const options = available.map(entry => `<option value="${Number(entry.id)}">${escape(entry.size)} / ${escape(entry.color)} — ${Number(entry.variant_price ?? product.price ?? 0).toLocaleString('en-US')} ₫</option>`).join('');
      const selection = await dialog('Chọn lại kích cỡ và màu', `
        <p>Biến thể đã lưu trong giỏ của <strong>${escape(product.name)}</strong> hiện không khả dụng.</p>
        <label>Kích cỡ và màu<select name="variant" required><option value="">Chọn biến thể còn hàng</option>${options}</select></label>`, 'Cập nhật giỏ hàng');
      if (!selection) return null;
      variant = available.find(entry => String(entry.id) === selection.variant);
      if (!variant) return null;
    }

    const photo = product.images.find(image => Number(image.variant_id) === Number(variant.id))
      || product.images.find(image => image.color && image.color === variant.color) || product.images[0];
    const updated = { ...item, id: product.id, productId: product.id, variantId: variant.id,
      name: product.name, size: variant.size, color: variant.color, category: product.category_name,
      price: Number(variant.variant_price ?? product.price ?? 0), img: photo?.image_url || '' };
    return { updated, needsConfirmation: exactMatches.length !== 1 || updated.price !== Number(item.price) };
  }

  async function prepareCheckout(paymentMethod) {
    const priceSync = await refreshCartPrices();
    if (priceSync.changed) {
      renderCheckoutSummary();
      await notify('Giá sản phẩm vừa thay đổi theo Database. Vui lòng kiểm tra lại giỏ hàng trước khi thanh toán.');
      return null;
    }
    let initialItems = selectedItems();
    if (!initialItems.length) throw new Error('Vui lòng tick chọn ít nhất một sản phẩm để thanh toán.');
    let initialSignature = selectionSignature(initialItems);
    saveDraft({ paymentMethod });
    const user = await requireUser('checkout.html');
    if (!user) return null;
    if (!document.getElementById('checkout-page')) { location.href = 'checkout.html'; return null; }
    if (!checkoutReady) throw new Error('Vui lòng chờ tải thông tin nhận hàng.');
    let shipping;
    const form = document.getElementById('checkout-shipping-form');
    if (form) {
      if (!validateShippingForm()) return null;
      shipping = Object.fromEntries(new FormData(form));
      for (const field of Object.keys(shipping)) shipping[field] = shipping[field].trim();
      shipping.phone = normalizePhone(shipping.phone);
      if (!validShipping(shipping)) throw new Error('Vui lòng nhập đầy đủ thông tin nhận hàng hợp lệ.');
      const remaining = savedAddresses(user).filter(entry => entry.address !== shipping.address || entry.phone !== shipping.phone);
      localStorage.setItem(key(user), JSON.stringify([shipping, ...remaining].slice(0, 10)));
    } else shipping = checkoutEntries[checkoutAddressIndex];
    if (!shipping) throw new Error('Vui lòng chọn địa chỉ nhận hàng.');
    const repaired = new Map();
    let needsConfirmation = false;
    for (const item of initialItems) {
      if (Number(item.variantId ?? item.variant_id) > 0) continue;
      const current = await resolveLegacyCartItem(item);
      if (!current) return null;
      repaired.set(item.cartKey, current.updated);
      needsConfirmation ||= current.needsConfirmation;
    }
    if (repaired.size) {
      if (initialSignature !== selectionSignature()) throw new Error('Giỏ hàng đã thay đổi. Vui lòng kiểm tra và xác nhận lại.');
      window.saveCart(window.getCart().map(item => repaired.get(item.cartKey) || item));
      initialItems = selectedItems();
      initialSignature = selectionSignature(initialItems);
    }
    await refreshCoupon(true);
    if (needsConfirmation) {
      renderCheckoutSummary();
      await notify('Giỏ hàng đã được cập nhật. Vui lòng kiểm tra sản phẩm và tổng tiền trước khi xác nhận lại.');
      return null;
    }
    if (initialSignature !== selectionSignature()) throw new Error('Giỏ hàng đã thay đổi. Vui lòng kiểm tra và xác nhận lại.');
    await refreshShippingQuote(paymentMethod, shipping);
    saveDraft({ paymentMethod });
    return { ...shipping, paymentMethod, userId: user.id, customerVoucherId: window.appliedVoucherId || undefined, cartItems: initialItems };
  }
  function rememberOrder(order, shipping) {
    if (order?.orderCode) {
      try { localStorage.setItem(`auralie_recipient_${shipping.userId}_${order.orderCode}`, JSON.stringify(shipping)); } catch { /* Order remains valid if browser storage is full. */ }
    }
  }
  async function trackOrder(code, phone = '') {
    try {
      const order = await request(`/api/v1/orders/track/${encodeURIComponent(code)}?phone=${encodeURIComponent(phone)}`);
      let recipient;
      try { recipient = JSON.parse(localStorage.getItem(`auralie_recipient_${order.userId}_${order.orderCode}`) || 'null'); } catch { /* No local snapshot. */ }
      const statuses = { PENDING: 'Đang chờ kho xác nhận', CONFIRMED: 'Đã xác nhận', PROCESSING: 'Kho đang xử lý', SHIPPED: 'Đang giao hàng', COMPLETED: 'Đã hoàn thành', CANCELLED: 'Đã hủy' };
      const name = order.isFullyVerified && recipient && recipient.phone === order.phoneNumber ? recipient.fullName : 'Chưa lưu tên người nhận riêng';
      await dialog(`Đơn hàng ${order.orderCode}`, `<dl class="commerce-details">
        <dt>Người nhận</dt><dd>${escape(name)}</dd><dt>Số điện thoại</dt><dd>${escape(order.phoneNumber || 'Chưa lưu')}</dd>
        <dt>Địa chỉ nhận hàng</dt><dd>${escape(order.shippingAddress || 'Chưa lưu')}</dd>
        <dt>Trạng thái</dt><dd>${escape(statuses[order.status] || order.status)}</dd>
        <dt>Thanh toán</dt><dd>${escape(order.paymentMethod)} — ${order.paymentStatus === 'PAID' ? 'Đã thanh toán' : 'Chưa thanh toán'}</dd>
        <dt>Mã vận đơn</dt><dd>${escape(order.trackingCode || 'Chưa có')}</dd>
        <dt>Tổng tiền</dt><dd>${Number(order.totalAmount).toLocaleString('en-US')} ₫</dd></dl>
        ${!order.isFullyVerified ? '<p>Cung cấp số điện thoại đặt hàng để xem đầy đủ thông tin nhận hàng.</p>' : ''}
        <h3>Sản phẩm trong đơn</h3><ul class="tracked-order-items">${order.items.map(item => `<li>${item.image ? `<img src="${escape(item.image)}" alt="">` : ''}<span>${escape(item.name || 'Sản phẩm trong đơn')}${item.categoryName ? ' · ' + escape(item.categoryName) : ''} — ${escape(item.size)} / ${escape(item.color)} × ${Number(item.quantity)}</span></li>`).join('')}</ul>`, 'Đóng');
    } catch (error) { await notify(error.message); }
  }
  async function openTracker() {
    const result = await dialog('Tra cứu đơn hàng', '<label>Mã đơn hàng<input name="code" required maxlength="50" placeholder="Nhập mã đơn hàng"></label><label>Số điện thoại đặt hàng<input name="phone" type="tel" placeholder="Nhập để xem đầy đủ thông tin"></label>', 'Tra cứu');
    if (result) await trackOrder(result.code.trim(), result.phone.trim());
  }
  const reordering = new Set();
  async function reorder(id) {
    if (reordering.has(id)) return;
    reordering.add(id);
    try {
      if (!await requireUser('profile.html#orders')) return;
      const order = await request(`/api/v1/orders/${id}`);
      if (!order.items.length || order.items.some(item => !Number.isInteger(Number(item.variantId)) || Number(item.variantId) <= 0 || !Number.isInteger(Number(item.quantity)) || Number(item.quantity) <= 0)) throw new Error('Một số sản phẩm trong đơn cũ không còn khả dụng. Vui lòng chọn lại sản phẩm.');
      // Sum duplicate lines only within the original order, never with the current cart.
      const orderedVariants = new Map();
      for (const item of order.items) {
        const variant = Number(item.variantId);
        const previous = orderedVariants.get(variant);
        orderedVariants.set(variant, { ...item, quantity: (previous?.quantity || 0) + Number(item.quantity) });
      }
      const sameVariant = (row, item) => {
        const variant = row.variantId || row.variant_id;
        if (variant) return Number(variant) === Number(item.variantId);
        return item.productId && Number(row.productId ?? row.id) === Number(item.productId)
          && String(row.size || '').trim() === String(item.size || '').trim()
          && String(row.color || '').trim() === String(item.color || '').trim();
      };
      const currentCart = window.getCart();
      const items = [...orderedVariants.values()];
      const remaining = currentCart.filter(row => !items.some(item => sameVariant(row, item))).map(row => ({ ...row, selected: false }));
      const reordered = items.map(item => {
        const existing = currentCart.find(row => sameVariant(row, item));
        const line = { ...existing, id: item.productId || `variant-${item.variantId}`, variantId: Number(item.variantId), name: item.productName, size: item.size, color: item.color, qty: item.quantity, price: item.price, selected: true, img: item.image || '' };
        delete line.quantity;
        return line;
      });
      window.saveCart([...remaining, ...reordered]);
      location.href = 'checkout.html';
    } catch (error) { await notify(error.message); }
    finally { reordering.delete(id); }
  }
  async function editAddress(isNew = false) {
    const user = await requireUser('profile.html#orders');
    if (!user) return;
    try {
      const entries = await addresses(user);
      const current = !isNew && entries[0] ? entries[0] : { fullName: user.fullName, phone: '', address: '' };
      const value = await dialog(isNew ? 'Thêm thông tin nhận hàng' : 'Sửa thông tin nhận hàng', `
        <label>Họ tên người nhận<input name="fullName" required maxlength="100" value="${escape(current.fullName)}"></label>
        <label>Số điện thoại<input name="phone" type="tel" required pattern="(0|\\+84)[0-9]{8,11}" value="${escape(current.phone)}"></label>
        ${addressFields(current)}
        <p>Thông tin được lưu theo tài khoản trên trình duyệt này.</p>`, 'Lưu thông tin', form => { void mountAddressPicker(form, user, current); });
      if (!value) return;
      for (const field of Object.keys(value)) value[field] = value[field].trim();
      if (!validShipping(value)) throw new Error('Vui lòng nhập đầy đủ thông tin nhận hàng hợp lệ.');
      const remaining = savedAddresses(user).filter(entry => !(entry.phone === value.phone && entry.address === value.address) && (isNew || addressKey(entry) !== addressKey(current)));
      localStorage.setItem(key(user), JSON.stringify([value, ...remaining].slice(0, 10)));
      document.getElementById('address-display-text').textContent = value.address;
      document.getElementById('address-phone-text').textContent = 'SĐT: ' + value.phone;
      await notify('Đã lưu thông tin nhận hàng trên trình duyệt này.');
    } catch (error) { await notify(error.message); }
  }
  async function shippingPage() {
    const form = document.getElementById('shipping-form');
    if (!form) return;
    form.onsubmit = event => event.preventDefault();
    const checkout = new URLSearchParams(location.search).has('checkout');
    const backLink = document.getElementById('shipping-back-link');
    if (backLink && !checkout) { backLink.href = 'profile.html#address'; backLink.textContent = '← Quay lại sổ địa chỉ'; }
    const user = await requireUser(checkout ? 'shipping.html?checkout=1' : 'shipping.html');
    if (!user) { form.querySelector('button[type="submit"]').disabled = true; return; }
    try {
      const entries = await addresses(user);
      const params = new URLSearchParams(location.search);
      const index = Number(params.get('addressIndex') || 0);
      const current = !params.has('new') && entries[index] ? entries[index] : { fullName: user.fullName, phone: user.phone || '', address: user.address || '' };
      for (const field of ['fullName', 'phone']) form.elements[field].value = current[field] || '';
      form.querySelector('[data-address-fields]').innerHTML = addressFields(current);
      if (!await mountAddressPicker(form, user, current)) return;
      form.onsubmit = event => {
        event.preventDefault();
        const value = Object.fromEntries(new FormData(form));
        for (const field of Object.keys(value)) value[field] = value[field].trim();
        value.phone = value.phone.replace(/[\s.-]/g, '');
        if (!validShipping(value)) { notify('Vui lòng nhập họ tên, số điện thoại hợp lệ và địa chỉ tối thiểu 5 ký tự.'); return; }
        const saved = savedAddresses(user).filter(entry => !(entry.phone === value.phone && entry.address === value.address) && (params.has('new') || addressKey(entry) !== addressKey(current)));
        try { localStorage.setItem(key(user), JSON.stringify([value, ...saved].slice(0, 10))); }
        catch { notify('Không thể lưu địa chỉ trong trình duyệt. Vui lòng cho phép lưu trữ và thử lại.'); return; }
        if (checkout) saveDraft({ addressKey: addressKey(value) });
        location.href = checkout ? 'checkout.html' : 'profile.html#address';
      };
      form.querySelector('button[type="submit"]').disabled = false;
    } catch (error) { await notify(error.message); }
  }
  function renderLegacyPagination(target, pagination, onPageChange, unitLabel = 'mục') {
    const el = typeof target === 'string' ? document.querySelector(target) : target;
    if (!el) return;
    if (!pagination || Number(pagination.total || 0) <= 0) {
      el.innerHTML = '';
      el.hidden = true;
      return;
    }
    const page = Math.max(1, Number(pagination.page) || 1);
    const limit = Math.max(1, Number(pagination.limit) || 10);
    const total = Math.max(0, Number(pagination.total) || 0);
    const totalPages = Math.max(1, Number(pagination.totalPages) || Math.ceil(total / limit));
    const start = (page - 1) * limit + 1;
    const end = Math.min(page * limit, total);
    el.hidden = false;
    el.innerHTML = `
      <span class="store-pagination-info">Hiển thị ${start}–${end} / ${total} ${escape(unitLabel)} · Trang <strong>${page}</strong>/${totalPages}</span>
      <div class="store-pagination-controls">
        <button type="button" class="store-pagination-btn" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>← Trước</button>
        <span class="store-pagination-page">${page} / ${totalPages}</span>
        <button type="button" class="store-pagination-btn" data-page="${page + 1}" ${page >= totalPages ? 'disabled' : ''}>Sau →</button>
      </div>
    `;
    el.querySelectorAll('button[data-page]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextPage = Number(btn.dataset.page);
        if (nextPage >= 1 && nextPage <= totalPages && nextPage !== page) {
          onPageChange(nextPage);
        }
      });
    });
  }

  function renderPagination(target, pagination, onPageChange, unitLabel = 'mục') {
    const el = typeof target === 'string' ? document.querySelector(target) : target;
    if (!el) return;
    if (!pagination || Number(pagination.total || 0) <= 0) {
      el.innerHTML = '';
      el.hidden = true;
      return;
    }

    const page = Math.max(1, Number(pagination.page) || 1);
    const limit = Math.max(1, Number(pagination.limit) || 10);
    const total = Math.max(0, Number(pagination.total) || 0);
    const totalPages = Math.max(1, Number(pagination.totalPages) || Math.ceil(total / limit));
    const itemLabel = escape(unitLabel || 'mục');
    const pageItems = totalPages <= 7
      ? Array.from({ length: totalPages }, (_, index) => index + 1)
      : page <= 2
        ? [1, 2, 3, 'ellipsis', totalPages]
        : page === 3
          ? [1, 2, 3, 4, 'ellipsis', totalPages]
          : page >= totalPages - 1
            ? [1, 'ellipsis', totalPages - 2, totalPages - 1, totalPages]
            : [1, 'ellipsis', page - 1, page, page + 1, 'ellipsis', totalPages];

    el.hidden = false;
    el.setAttribute('aria-label', `Phân trang ${itemLabel}`);
    el.innerHTML = `
      <div class="store-pagination-controls" role="navigation" aria-label="Điều hướng trang">
        <button type="button" class="store-pagination-btn store-pagination-arrow" data-page="${page - 1}" aria-label="Trang trước" ${page <= 1 ? 'disabled' : ''}>&larr;</button>
        <div class="store-pagination-pages">
          ${pageItems.map(item => item === 'ellipsis'
            ? '<span class="store-pagination-ellipsis" aria-hidden="true">&hellip;</span>'
            : `<button type="button" class="store-pagination-btn store-pagination-page${item === page ? ' active' : ''}" data-page="${item}" aria-label="Trang ${item}"${item === page ? ' aria-current="page"' : ''}>${item}</button>`).join('')}
        </div>
        <button type="button" class="store-pagination-btn store-pagination-arrow" data-page="${page + 1}" aria-label="Trang sau" ${page >= totalPages ? 'disabled' : ''}>&rarr;</button>
      </div>
    `;
    el.querySelectorAll('button[data-page]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextPage = Number(btn.dataset.page);
        if (nextPage >= 1 && nextPage <= totalPages && nextPage !== page) onPageChange(nextPage);
      });
    });
  }

  async function loadVoucherWallet({ containerId = 'checkout-voucher-wallet', selectId = 'checkout-voucher-select' } = {}) {
    const container = document.getElementById(containerId);
    if (!container) return;
    try {
      const wallet = await request('/api/v1/vouchers/wallet?status=AVAILABLE&limit=100');
      const vouchers = wallet.items || [];
      container.hidden = false;
      if (!vouchers.length) {
        container.innerHTML = `
          <div class="voucher-wallet-head">
            <div><strong>Ví ưu đãi điện tử</strong><small>Chọn voucher phù hợp để áp dụng cho đơn hàng.</small></div>
          </div>
          <p class="voucher-wallet-empty">Ví của bạn hiện chưa có voucher còn hiệu lực.</p>`;
        return;
      }
      const discountText = voucher => {
        const type = String(voucher.voucher_type || '').toUpperCase();
        if (type === 'FREE_SHIPPING') return 'Miễn phí vận chuyển';
        if (type.includes('PERCENT')) return `Giảm ${formatThousands(voucher.discount_value)}%`;
        return `Giảm ${formatThousands(voucher.discount_value)} ₫`;
      };
      const conditionText = voucher => {
        const conditions = [];
        if (Number(voucher.min_order_amount) > 0) conditions.push(`Đơn từ ${formatThousands(voucher.min_order_amount)} ₫`);
        if (Number(voucher.max_discount_amount) > 0) conditions.push(`Tối đa ${formatThousands(voucher.max_discount_amount)} ₫`);
        if (voucher.category_name) conditions.push(`Danh mục: ${escape(voucher.category_name)}`);
        if (voucher.member_tier) conditions.push(`Hạng ${escape(voucher.member_tier)}`);
        return conditions.length ? conditions.join(' · ') : 'Áp dụng cho đơn hàng đủ điều kiện';
      };
      const expiresText = voucher => {
        const date = new Date(voucher.expires_at);
        return Number.isNaN(date.getTime()) ? 'Không giới hạn' : `HSD ${date.toLocaleDateString('vi-VN')}`;
      };
      const activeId = Number(window.appliedVoucherId || 0);
      container.innerHTML = `
        <div class="voucher-wallet-head">
          <div>
            <strong>Ví ưu đãi điện tử</strong>
            <small>Chọn một voucher bên dưới. Hệ thống sẽ kiểm tra điều kiện và cập nhật tổng tiền ngay.</small>
          </div>
          <span class="voucher-wallet-count">${vouchers.length} voucher</span>
        </div>
        <div class="voucher-wallet-list">
          <label class="voucher-choice voucher-choice-none">
            <input type="radio" name="${escape(selectId)}" value="" data-voucher-choice ${activeId ? '' : 'checked'}>
            <span class="voucher-choice-radio" aria-hidden="true"></span>
            <span class="voucher-choice-body">
              <strong>Không dùng voucher</strong>
              <small>Thanh toán theo giá trị đơn hàng hiện tại</small>
            </span>
          </label>
          ${vouchers.map(voucher => `
            <label class="voucher-choice">
              <input type="radio" name="${escape(selectId)}" value="${Number(voucher.id)}" data-voucher-choice ${Number(voucher.id) === activeId ? 'checked' : ''}>
              <span class="voucher-choice-radio" aria-hidden="true"></span>
              <span class="voucher-choice-body">
                <span class="voucher-choice-topline"><strong>${escape(voucher.name)}</strong><b>${discountText(voucher)}</b></span>
                <small>${escape(voucher.description || 'Ưu đãi dành riêng cho tài khoản của bạn.')}</small>
                <span class="voucher-choice-meta"><span>${conditionText(voucher)}</span><span>${expiresText(voucher)}</span></span>
              </span>
              <span class="voucher-choice-status">Chọn</span>
            </label>`).join('')}
        </div>`;
      container.querySelectorAll('[data-voucher-choice]').forEach(choice => choice.addEventListener('change', async event => {
        const selected = event.currentTarget;
        window.appliedVoucherId = Number(selected.value) || null;
        window.appliedCouponCode = null;
        window.appliedCouponDiscount = 0;
        window.voucherMessage = '';
        try {
          await refreshVoucher(true);
        } catch (error) {
          container.querySelector('[data-voucher-choice][value=""]')?.click();
          await notify(error.message);
        }
      }));
    } catch {
      container.hidden = false;
      container.innerHTML = '<p class="voucher-wallet-empty">Đăng nhập để xem và sử dụng voucher điện tử trong Ví ưu đãi.</p>';
    }
  }
  function normalizeSiteFooter() {
    const footerMarkup = `
      <div class="footer-grid">
        <div class="footer-brand">
          <h2>AURALIÈ</h2>
          <p>Thương hiệu thời trang cao cấp định hình phong cách sống hiện đại và tinh tế. Thiết kế chuẩn Châu Âu cho trải nghiệm xa xỉ.</p>
          <div class="social-icons">
            <a href="#" aria-label="Instagram"><i class="fa-brands fa-instagram"></i></a>
            <a href="#" aria-label="Pinterest"><i class="fa-brands fa-pinterest-p"></i></a>
            <a href="#" aria-label="Facebook"><i class="fa-brands fa-facebook-f"></i></a>
            <a href="#" aria-label="TikTok"><i class="fa-brands fa-tiktok"></i></a>
          </div>
        </div>
        <div class="footer-col collapsible-footer">
          <h4 class="accordion-header">Chính Sách <i class="fa-solid fa-chevron-down accordion-icon"></i></h4>
          <div class="footer-policy-columns accordion-content">
            <section class="footer-policy-group">
              <h5>Mua sắm</h5>
              <ul class="footer-links">
                <li><a href="warranty-policy.html">Chính sách bảo hành</a></li>
                <li><a href="return-policy.html">Đổi trả trong 30 ngày</a></li>
                <li><a href="shipping-policy.html">Vận chuyển hỏa tốc</a></li>
              </ul>
            </section>
            <section class="footer-policy-group">
              <h5>Hướng dẫn thực thi</h5>
              <ul class="footer-links">
                <li><a href="privacy-policy.html">Bảo mật thông tin</a></li>
                <li><a href="refund.html">Hoàn tiền</a></li>
                <li><a href="unboxing-guide.html">Hướng dẫn mở hàng</a></li>
              </ul>
            </section>
          </div>
        </div>
        <div class="footer-col collapsible-footer">
          <h4 class="accordion-header">Thông Tin Liên Hệ <i class="fa-solid fa-chevron-down accordion-icon"></i></h4>
          <ul class="footer-links accordion-content">
            <li><a href="contact.html">Showroom: Đồng Khởi, Q.1, TP.HCM</a></li>
            <li><a href="contact.html">Hotline: 1900 8888</a></li>
            <li><a href="contact.html">Email: vip@auralie.fashion</a></li>
            <li><a href="contact.html">Giờ mở cửa: 09:00 - 22:00</a></li>
          </ul>
        </div>
        <div class="footer-col">
          <h4>Đăng Ký Nhận Tin</h4>
          <p style="font-size:0.85rem;color:#aaa;margin-bottom:1rem;">Nhận thông tin bộ sưu tập mới và ưu đãi đặc quyền VIP.</p>
          <div class="newsletter-box">
            <input type="email" placeholder="Email của bạn..." aria-label="Email nhận tin">
            <button class="btn-primary-luxury" style="padding:0.6rem 1rem;border-radius:20px;font-size:0.75rem;">Gửi</button>
          </div>
        </div>
      </div>
      <div class="footer-bottom">
        <p>© 2026 AURALIÈ HAUTE COUTURE. All Rights Reserved.</p>
        <p>Website Thương Mại Điện Tử Thời Trang Cao Cấp.</p>
      </div>`;

    document.querySelectorAll('.d-footer').forEach(footer => {
      if (footer.dataset.homeFooter === '1') return;
      footer.className = 'd-footer';
      footer.innerHTML = footerMarkup;
      footer.dataset.homeFooter = '1';
    });
  }

  function normalizeSiteHeader() {
    const currentPage = window.location.pathname.split('/').pop() || 'index.html';
    const activePage = currentPage === 'blog-detail.html' ? 'blog.html' : currentPage;
    const navItems = [
      ['index.html', 'Trang chủ'],
      ['index.html#catalog', 'Sản phẩm'],
      ['collections.html', 'Bộ sưu tập'],
      ['blog.html', 'Tạp chí'],
      ['about.html', 'Về chúng tôi'],
      ['contact.html', 'Liên hệ']
    ];

    document.querySelectorAll('.d-header').forEach(header => {
      const actions = header.querySelector('.d-user-actions');
      if (!actions) return;

      let searchBox = actions.querySelector('.d-search-box');
      if (!searchBox) {
        searchBox = document.createElement('div');
        searchBox.className = 'd-search-box';
        searchBox.innerHTML = '<i class="fa-solid fa-magnifying-glass"></i><input type="text" placeholder="Tìm tên, chất liệu, màu, size...">';
        actions.prepend(searchBox);
      } else {
        const input = searchBox.querySelector('input');
        if (input) input.placeholder = 'Tìm tên, chất liệu, màu, size...';
      }

      if (!actions.querySelector('.desktop-image-search-btn') && !searchBox.querySelector('.search-image-inline-btn')) {
        const imageButton = document.createElement('button');
        imageButton.type = 'button';
        imageButton.className = 'd-btn-icon desktop-image-search-btn';
        imageButton.title = 'Tìm kiếm bằng hình ảnh';
        imageButton.setAttribute('aria-label', 'Tìm kiếm bằng hình ảnh');
        imageButton.innerHTML = '<i class="fa-solid fa-camera" aria-hidden="true"></i>';
        imageButton.addEventListener('click', () => window.openAIImageSearchModal?.());
        searchBox.insertAdjacentElement('afterend', imageButton);
      }

      // Luôn gom nút tìm bằng hình ảnh vào trong ô tìm kiếm, kể cả header cũ
      // còn render nút .desktop-image-search-btn ở bên ngoài.
      const legacyImageButtons = [...actions.querySelectorAll('.desktop-image-search-btn')];
      let inlineImageButton = searchBox.querySelector('.search-image-inline-btn') || legacyImageButtons.shift();
      if (inlineImageButton) {
        inlineImageButton.classList.remove('desktop-image-search-btn', 'd-btn-icon');
        inlineImageButton.classList.add('search-image-inline-btn');
        inlineImageButton.removeAttribute('onclick');
        if (!inlineImageButton.dataset.imageSearchReady) {
          inlineImageButton.dataset.imageSearchReady = '1';
          inlineImageButton.addEventListener('click', () => window.openAIImageSearchModal?.());
        }
        searchBox.appendChild(inlineImageButton);
      }
      legacyImageButtons.forEach(button => button.remove());

      if (!actions.querySelector('.mobile-search-btn')) {
        const mobileButton = document.createElement('button');
        mobileButton.type = 'button';
        mobileButton.className = 'd-btn-icon mobile-search-btn';
        mobileButton.id = 'mobile-search-toggle';
        mobileButton.title = 'Tìm kiếm';
        mobileButton.innerHTML = '<i class="fa-solid fa-magnifying-glass"></i>';
        const imageButton = actions.querySelector('.desktop-image-search-btn');
        (imageButton || searchBox).insertAdjacentElement('afterend', mobileButton);
      }

      const wishlist = actions.querySelector('a[href="wishlist.html"]');
      if (wishlist && !wishlist.querySelector('.badge-count')) {
        const badge = document.createElement('span');
        badge.className = 'badge-count';
        badge.id = 'wishlist-count';
        badge.textContent = '0';
        wishlist.appendChild(badge);
      }

      let nav = header.querySelector('.d-nav');
      if (!nav) {
        const wrapper = document.createElement('nav');
        wrapper.className = 'desktop-nav-wrapper';
        nav = document.createElement('ul');
        nav.className = 'd-nav';
        wrapper.appendChild(nav);
        actions.parentNode.insertBefore(wrapper, actions);
      }
      nav.innerHTML = navItems.map(([href, label]) => `<li><a href="${href}"${activePage === href ? ' class="active"' : ''}>${label}</a></li>`).join('');
    });
  }

  normalizeSiteFooter();
  normalizeSiteHeader();
  window.Commerce = { escape, request, dialog, notify, redirectToLogin, requireUser, prepareCheckout, checkoutAttempt, rememberOrder, trackOrder, openTracker, reorder, shippingPage, savedAddresses, validShipping, editAddress, normalizeCart, selectedItems, refreshCartPrices, isCartItemUnavailable, cartStockQuantity, isCartItemStockUnavailable, readDraft, saveDraft, restoreDraft, refreshCoupon, refreshVoucher, loadVoucherWallet, refreshShippingQuote, cartChanged, completePurchase, applyCoupon, checkoutPage, renderCheckoutButton, renderCheckoutSummary, renderPagination, parseFormattedNumber, formatThousands, initFormattedNumberInputs, normalizeFormattedNumberInputs, formatVietnamDateTime, formatVietnamDateKey, formatVietnamDate, formatVietnamTime, VIETNAM_TIME_ZONE };
  document.addEventListener('DOMContentLoaded', () => { initFormattedNumberInputs(document); shippingPage(); });
})();
