// AURALIÈ Haute Couture - Official Website Logic

// HỘP THÔNG BÁO DẠNG BOX CAO CẤP (LUXURY MODAL BOX TOÀN HỆ THỐNG)
window.showLuxuryAlert = function({ title = 'Thông Báo', message = '', type = 'success', btnText = 'Đồng Ý', redirectUrl = null, autoCloseMs = 0, onConfirm = null }) {
  const old = document.querySelector('.luxury-alert-overlay');
  if (old) old.remove();

  let iconHtml = '<i class="fa-solid fa-circle-check"></i>';
  if (type === 'admin') iconHtml = '<i class="fa-solid fa-shield-halved"></i>';
  else if (type === 'customer') iconHtml = '<i class="fa-solid fa-crown"></i>';
  else if (type === 'warning') iconHtml = '<i class="fa-solid fa-triangle-exclamation"></i>';

  const overlay = document.createElement('div');
  overlay.className = 'luxury-alert-overlay';
  overlay.innerHTML = `
    <div class="luxury-alert-card">
      <div class="luxury-alert-icon-wrap ${type}">
        ${iconHtml}
      </div>
      <h3 class="luxury-alert-title">${title}</h3>
      <div class="luxury-alert-message">${message}</div>
      <button class="luxury-alert-btn" id="luxury-alert-confirm-btn">
        <span>${btnText}</span> <i class="fa-solid fa-arrow-right"></i>
      </button>
      ${autoCloseMs ? '<div class="luxury-alert-progress"><div class="luxury-alert-progress-bar" id="luxury-alert-bar"></div></div>' : ''}
    </div>
  `;
  document.body.appendChild(overlay);

  requestAnimationFrame(() => {
    overlay.classList.add('active');
  });

  let timer = null;
  const closeAndExecute = () => {
    if (timer) clearTimeout(timer);
    overlay.classList.remove('active');
    setTimeout(() => {
      overlay.remove();
      if (typeof onConfirm === 'function') onConfirm();
      if (redirectUrl) window.location.href = redirectUrl;
    }, 250);
  };

  overlay.querySelector('#luxury-alert-confirm-btn').addEventListener('click', closeAndExecute);

  if (autoCloseMs) {
    const bar = overlay.querySelector('#luxury-alert-bar');
    if (bar) {
      bar.style.transition = `transform ${autoCloseMs}ms linear`;
      requestAnimationFrame(() => {
        bar.style.transform = 'scaleX(0)';
      });
    }
    timer = setTimeout(closeAndExecute, autoCloseMs);
  }
};

// Tự động chuyển đổi các alert() mặc định trên mọi trang thành Luxury Modal Box
window.alert = function(msg) {
  let type = 'success';
  let title = 'Thông Báo AURALIÈ';
  if (typeof msg === 'string') {
    if (msg.includes('⚠️') || msg.includes('không hợp lệ') || msg.includes('Vui lòng')) {
      type = 'warning';
      title = 'Cảnh Báo & Lưu Ý';
    } else if (msg.includes('🎉') || msg.includes('thành công') || msg.includes('✅')) {
      type = 'success';
      title = 'Thao Tác Thành Công';
    }
  }
  window.showLuxuryAlert({
    title,
    message: msg,
    type,
    btnText: 'Đã Hiểu',
    autoCloseMs: 0
  });
};

document.addEventListener('DOMContentLoaded', () => {
  const mobileLayout = window.matchMedia('(max-width: 992px)');
  if (!sessionStorage.getItem('auralie_token') && location.pathname.endsWith('/cart.html')) {
    const returnTo = new URLSearchParams(location.search).has('checkout') ? 'cart.html?checkout=1' : 'cart.html';
    window.Commerce.redirectToLogin(returnTo);
    return;
  }
  // 1. Mobile Menu Drawer Toggle
  const mobileMenuToggles = document.querySelectorAll('#mobile-menu-toggle, .mobile-menu-btn');
  const mobileNavDrawer = document.getElementById('mobile-nav-drawer');
  const drawerOverlay = document.getElementById('drawer-overlay');

  if (mobileNavDrawer && drawerOverlay) {
    const openDrawer = () => {
      mobileNavDrawer.classList.add('open');
      drawerOverlay.classList.add('active');
      document.body.style.overflow = 'hidden';
    };

    const closeDrawer = () => {
      mobileNavDrawer.classList.remove('open');
      drawerOverlay.classList.remove('active');
      document.body.style.overflow = '';
    };

    mobileMenuToggles.forEach(btn => btn.addEventListener('click', openDrawer));
    mobileNavDrawer.querySelectorAll('#close-drawer-btn, #mobile-menu-close, .close-drawer-btn, .drawer-close-btn')
      .forEach(btn => btn.addEventListener('click', closeDrawer));
    drawerOverlay.addEventListener('click', closeDrawer);
    mobileLayout.addEventListener('change', (event) => {
      if (!event.matches && mobileNavDrawer.classList.contains('open')) closeDrawer();
    });

    // Also close drawer when clicking on internal hash links (e.g. #catalog)
    mobileNavDrawer.querySelectorAll('a[href^="#"], a[href*="#"]').forEach(link => {
      link.addEventListener('click', () => {
        closeDrawer();
      });
    });
  }

  // 2. Mobile Search Overlay Toggle
  const mobileSearchToggle = document.getElementById('mobile-search-toggle');
  const bottomSearchTrigger = document.getElementById('bottom-search-trigger');
  const closeSearchBtn = document.getElementById('close-search-btn');
  const mobileSearchOverlay = document.getElementById('mobile-search-overlay');
  const mobileSearchInput = document.getElementById('mobile-search-input');

  if (mobileSearchOverlay) {
    const openSearch = (e) => {
      if (e) e.preventDefault();
      mobileSearchOverlay.classList.add('active');
      if (mobileSearchInput) mobileSearchInput.focus();
    };

    const closeSearch = () => {
      mobileSearchOverlay.classList.remove('active');
    };

    if (mobileSearchToggle) mobileSearchToggle.addEventListener('click', openSearch);
    if (bottomSearchTrigger) bottomSearchTrigger.addEventListener('click', openSearch);
    if (closeSearchBtn) closeSearchBtn.addEventListener('click', closeSearch);
    mobileLayout.addEventListener('change', (event) => {
      if (!event.matches && mobileSearchOverlay.classList.contains('active')) {
        closeSearch();
        mobileSearchInput?.blur();
      }
    });
    mobileSearchOverlay.addEventListener('click', (e) => {
      if (e.target === mobileSearchOverlay) closeSearch();
    });
  }

  // 3. Mobile Filter Bottom Sheet Drawer Toggle
  const mobileFilterToggle = document.getElementById('mobile-filter-toggle');
  const closeFilterBtn = document.getElementById('close-filter-btn');
  const applyFilterBtn = document.getElementById('apply-filter-btn');
  const mobileFilterDrawer = document.getElementById('mobile-filter-drawer');
  const filterOverlay = document.getElementById('filter-overlay');

  if (mobileFilterToggle && mobileFilterDrawer && filterOverlay) {
    const openFilter = () => {
      mobileFilterDrawer.classList.add('open');
      filterOverlay.classList.add('active');
      document.body.style.overflow = 'hidden';
    };

    const closeFilter = () => {
      mobileFilterDrawer.classList.remove('open');
      filterOverlay.classList.remove('active');
      document.body.style.overflow = '';
    };

    mobileFilterToggle.addEventListener('click', openFilter);
    if (closeFilterBtn) closeFilterBtn.addEventListener('click', closeFilter);
    if (applyFilterBtn) applyFilterBtn.addEventListener('click', closeFilter);
    filterOverlay.addEventListener('click', closeFilter);
    mobileLayout.addEventListener('change', (event) => {
      if (!event.matches && mobileFilterDrawer.classList.contains('open')) closeFilter();
    });
  }

  // ====================================================================
  // GLOBAL CART STATE & INTERACTIVE CART MANAGER (PERSISTENT IN LOCALSTORAGE)
  // ====================================================================
  window.getCart = function() {
    try {
      const raw = localStorage.getItem('auralie_cart');
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const normalized = window.Commerce.normalizeCart(parsed);
          if (JSON.stringify(normalized) !== raw) localStorage.setItem('auralie_cart', JSON.stringify(normalized));
          return normalized;
        }
      }
    } catch (e) {}
    return [];
  };

  window.saveCart = function(cart) {
    localStorage.setItem('auralie_cart', JSON.stringify(window.Commerce.normalizeCart(cart)));
    window.Commerce.cartChanged();
    window.updateCartBadge();
    if (typeof window.renderCartPage === 'function') window.renderCartPage();
  };

  window.addToCart = async function(product) {
    if (!product) return;
    if (!await window.Commerce.requireUser('cart.html')) return;
    if (!product.variantId) {
      try {
        let productId = Number(product.id);
        if (!Number.isInteger(productId) || productId < 1) {
          const items = await Commerce.request(`/api/v1/products?search=${encodeURIComponent(product.name || '')}`);
          productId = items.find(item => item.name === product.name)?.id;
        }
        if (!productId) throw new Error('Sản phẩm này hiện không có trong danh mục.');
        const item = await Commerce.request(`/api/v1/products/${productId}`);
        if (product.name && item.name !== product.name) throw new Error('Thông tin sản phẩm đã thay đổi. Vui lòng chọn lại sản phẩm.');
        const variant = item.variants.find(value => value.stock_quantity > 0 &&
          (!product.size || value.size === product.size) && (!product.color || value.color === product.color));
        if (!variant) throw new Error('Kích cỡ hoặc màu đã chọn hiện không có sẵn.');
        product = { ...product, id: item.id, name: item.name, category: item.category_name,
          size: variant.size, color: variant.color, variantId: variant.id,
          price: variant.variant_price ?? item.base_price, img: item.images[0]?.image_url };
      } catch (error) {
        await Commerce.notify(error.message);
        return;
      }
    }
    const cart = window.getCart();
    const { id, variantId, name, size, color } = product;
    const qty = Number(product.qty) || 1;
    const price = Number(product.price);
    const img = product.img || product.image || '';
    const category = product.category || 'Haute Couture';

    const existing = cart.find(item => Number(item.variantId) === Number(variantId) ||
      (!item.variantId && Number(item.id) === Number(id) && item.name === name && item.size === size && item.color === color));
    if (existing) {
      Object.assign(existing, { id, variantId, name, size, color, price, img, category });
      existing.qty += qty;
    } else {
      cart.push({
        id,
        variantId,
        name,
        category,
        price,
        img,
        size,
        color,
        qty
      });
    }
    window.saveCart(cart);
    if (window.AuralieTracking) {
      window.AuralieTracking.track('add_to_cart', {
        productId: !isNaN(Number(id)) ? Number(id) : null,
        properties: { size, color, quantity: qty, unit_price: price }
      });
      window.AuralieTracking.syncCart(cart);
    }
    window.showLuxuryAlert({
      title: 'Đã Thêm Vào Giỏ Hàng',
      message: `Đã thêm <strong>${Commerce.escape(name)}</strong> (Cỡ ${Commerce.escape(size)}, SL: ${qty}) vào giỏ hàng thành công!`,
      type: 'success',
      btnText: 'Xem Giỏ Hàng',
      redirectUrl: 'cart.html',
      autoCloseMs: 3000
    });
  };

  // Delegated handler for any .btn-add-cart buttons without inline onclick
  document.addEventListener('click', (e) => {
    const addBtn = e.target.closest('.btn-add-cart');
    if (addBtn && !addBtn.getAttribute('onclick')) {
      // Bỏ qua nếu là Lookbook hoặc trang Lookbook
      if (addBtn.classList.contains('btn-explore-lookbook') || addBtn.closest('.lookbook-card') || (addBtn.textContent && addBtn.textContent.includes('Lookbook'))) {
        return;
      }
      e.preventDefault();
      const card = addBtn.closest('.fashion-card, .product-card, article');
      if (card) {
        if (card.classList.contains('product-clickable') && document.getElementById('product-detail-modal')) {
          openProductModal(card, 'tab-details');
          return;
        }
        const titleElem = card.querySelector('.card-title, h3, h4');
        const priceElem = card.querySelector('.card-price, .price');
        const imgElem = card.querySelector('img');
        const catElem = card.querySelector('.card-category');

        const name = titleElem ? titleElem.textContent.trim() : 'Thiết Kế Haute Couture AURALIÈ';
        let price = 12500000;
        if (priceElem) {
          const num = parseInt(priceElem.textContent.replace(/\D/g, ''), 10);
          if (!isNaN(num) && num > 0) price = num;
        }
        const img = imgElem ? imgElem.getAttribute('src') : 'assets/card_1.jpg';
        const category = catElem ? catElem.textContent.trim() : 'Haute Couture';

        window.addToCart({
          id: 'prod-' + name.toLowerCase().replace(/[^a-z0-9]/g, '-'),
          name,
          price,
          img,
          category,
          size: 'M',
          color: 'Đen Tuyền',
          qty: 1
        });
      }
    }
  });

  window.updateCartBadge = function() {
    const signedIn = Boolean(sessionStorage.getItem('auralie_token'));
    const cart = signedIn ? window.getCart() : [];
    const totalQty = cart.reduce((sum, item) => sum + (item.qty || 1), 0);
    document.documentElement.classList.toggle('has-cart-count', signedIn && totalQty > 0);
    document.querySelectorAll('#cart-count, .cart-count-badge').forEach(badge => {
      badge.textContent = totalQty;
    });
  };

  window.renderCartPage = function() {
    const container = document.getElementById('cart-items-container');
    if (!container) { window.Commerce.renderCheckoutSummary(); return; }

    const cart = window.getCart();
    const subtotalElem = document.getElementById('cart-subtotal-val');
    const discountRow = document.getElementById('cart-discount-row');
    const discountVal = document.getElementById('cart-discount-val');
    const finalTotalVal = document.getElementById('cart-final-total');
    const headerTitle = document.getElementById('cart-header-title');
    const summarySidebar = document.getElementById('order-summary-sidebar') || document.querySelector('.sidebar-widget');
    const gridLayout = container.parentElement;

    // KHI GIỎ HÀNG TRỐNG: ẨN TOÀN BỘ CỘT TÓM TẮT & NÚT THANH TOÁN (KHÔNG YÊU CẦU THANH TOÁN)
    if (cart.length === 0) {
      if (gridLayout) gridLayout.style.gridTemplateColumns = '1fr';
      if (summarySidebar) summarySidebar.style.display = 'none';

      container.innerHTML = `
        <div style="background: #ffffff; padding: 4.5rem 2rem; text-align: center; border-radius: 12px; border: 1px solid var(--border-light); box-shadow: var(--shadow-subtle);">
          <div style="width: 85px; height: 85px; border-radius: 50%; background: #faf8f5; border: 1px solid var(--border-light); display: flex; align-items: center; justify-content: center; margin: 0 auto 1.5rem;">
            <i class="fa-solid fa-bag-shopping" style="font-size: 2.8rem; color: var(--accent-gold);"></i>
          </div>
          <h2 style="font-family: var(--font-serif); font-size: 1.85rem; margin-bottom: 0.6rem; color: var(--primary-dark);">Giỏ Hàng Của Bạn Đang Trống</h2>
          <p style="color: var(--text-muted); font-size: 0.95rem; max-width: 520px; margin: 0 auto 2rem; line-height: 1.6;">
            Quý khách hiện chưa chọn sản phẩm nào vào giỏ hàng. Vì vậy hệ thống không yêu cầu thanh toán. Hãy khám phá bộ sưu tập độc bản để chọn trang phục may đo phù hợp.
          </p>
          <a href="index.html#catalog" class="btn-primary-luxury" style="padding: 0.85rem 2.2rem; text-decoration: none; display: inline-flex; font-size: 0.9rem;">
            Khám Phá Bộ Sưu Tập Ngay <i class="fa-solid fa-arrow-right" style="margin-left: 0.6rem;"></i>
          </a>
        </div>
      `;
      if (subtotalElem) subtotalElem.textContent = '0 ₫';
      if (finalTotalVal) finalTotalVal.textContent = '0 ₫';
      if (discountRow) discountRow.style.display = 'none';
      if (headerTitle) headerTitle.textContent = 'Giỏ Hàng Của Bạn (0 Sản Phẩm)';
      window.currentCartTotal = 0;
      return;
    }

    // KHI CÓ SẢN PHẨM: HIỂN THỊ LẠI CỘT TÓM TẮT ĐƠN HÀNG VÀ NÚT THANH TOÁN
    if (gridLayout) gridLayout.style.gridTemplateColumns = '1fr 380px';
    if (summarySidebar) summarySidebar.style.display = 'block';

    const totalQty = cart.reduce((sum, item) => sum + (item.qty || 1), 0);
    const selected = cart.filter(item => item.selected);
    const subtotal = selected.reduce((sum, item) => sum + (Number(item.price) * (item.qty || 1)), 0);

    if (headerTitle) headerTitle.textContent = `Giỏ Hàng Của Bạn (${totalQty} Sản Phẩm)`;

    container.innerHTML = `<label class="cart-select-all"><input type="checkbox" id="cart-select-all" ${selected.length === cart.length ? 'checked' : ''} onchange="window.selectAllCart(this.checked)"> Chọn tất cả <span>Đã chọn ${selected.length} / ${cart.length} sản phẩm</span></label>` + cart.map((item, idx) => `
      <div class="cart-item-card" style="display: flex; gap: 1.5rem; background: #ffffff; padding: 1.5rem; border-radius: 12px; border: 1px solid var(--border-light); align-items: center; justify-content: space-between; flex-wrap: wrap;">
        <div style="display: flex; gap: 1.25rem; align-items: center;">
          <input type="checkbox" class="cart-item-select" aria-label="Chọn ${window.Commerce.escape(item.name)}" ${item.selected ? 'checked' : ''} onchange="window.selectCartItem(${idx}, this.checked)">
          ${item.img ? `<img src="${Commerce.escape(item.img)}" alt="${Commerce.escape(item.name)}" style="width:90px;height:110px;object-fit:cover;border-radius:8px;">` : '<span class="product-image-placeholder" aria-label="Chưa có ảnh sản phẩm"></span>'}
          <div>
            <span class="card-category">${item.category || 'Haute Couture'}</span>
            <h3 style="font-family: var(--font-serif); font-size: 1.3rem; margin: 0.2rem 0;">${item.name}</h3>
            <p style="font-size: 0.85rem; color: var(--text-muted);">Size: <strong>${item.size || 'M'}</strong> | Màu: <strong>${item.color || 'Đen Lux'}</strong></p>
            <p style="font-size: 1.1rem; font-weight: 700; color: var(--primary-dark); margin-top: 0.4rem;">${Number(item.price).toLocaleString('vi-VN')} ₫</p>
          </div>
        </div>

        <div style="display: flex; align-items: center; gap: 1.5rem;">
          <div class="quantity-control" style="display: inline-flex; align-items: center; border: 1px solid var(--border-light); border-radius: 20px; padding: 0.15rem 0.4rem; background: #faf8f5;">
            <button onclick="window.changeCartQty(${idx}, -1)" style="background: none; border: none; cursor: pointer; width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; font-weight: bold; font-size: 1.1rem; line-height: 1; color: var(--primary-dark);">-</button>
            <span style="font-size: 0.9rem; font-weight: 600; min-width: 24px; text-align: center; display: inline-flex; align-items: center; justify-content: center; font-variant-numeric: tabular-nums lining-nums;">${item.qty || 1}</span>
            <button onclick="window.changeCartQty(${idx}, 1)" style="background: none; border: none; cursor: pointer; width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; font-weight: bold; font-size: 1.1rem; line-height: 1; color: var(--primary-dark);">+</button>
          </div>

          <button type="button" class="cart-delete-btn" onclick="window.removeCartItem(${idx})" aria-label="Xóa khỏi giỏ hàng" title="Xóa khỏi giỏ hàng">
            <i class="fa-regular fa-trash-can"></i>
          </button>
        </div>
      </div>
    `).join('') + `
      <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 1rem;">
        <a href="index.html#catalog" style="color: var(--primary-dark); text-decoration: none; font-weight: 600; font-size: 0.9rem;"><i class="fa-solid fa-arrow-left"></i> Tiếp Tục Mua Sắm</a>
        <button onclick="window.saveCart(window.getCart()); window.showLuxuryAlert({ title: 'Đã Cập Nhật', message: 'Giỏ hàng đã được đồng bộ thành công!', type: 'success', autoCloseMs: 2000 });" style="background: transparent; border: none; color: var(--text-muted); cursor: pointer; font-size: 0.85rem;"><i class="fa-solid fa-arrows-rotate"></i> Cập Nhật Giỏ Hàng</button>
      </div>
    `;

    if (subtotalElem) subtotalElem.textContent = subtotal.toLocaleString('vi-VN') + ' ₫';
    
    // Áp dụng giảm giá nếu có
    let discountAmount = 0;
    if (window.appliedCouponDiscount) {
      discountAmount = window.appliedCouponDiscount;
    }

    if (discountRow) discountRow.style.display = discountAmount > 0 ? 'flex' : 'none';
    if (discountVal) discountVal.textContent = '-' + discountAmount.toLocaleString('vi-VN') + ' ₫';
    const removeCouponBtnElem = document.getElementById('remove-coupon-btn');
    if (removeCouponBtnElem) removeCouponBtnElem.style.display = discountAmount > 0 ? 'inline-block' : 'none';
    
    const finalTotal = Math.max(0, subtotal - discountAmount);
    if (finalTotalVal) finalTotalVal.textContent = finalTotal.toLocaleString('vi-VN') + ' ₫';
    window.currentCartTotal = finalTotal;

    if (!window._trackedCartView && window.AuralieTracking) {
      window._trackedCartView = true;
      window.AuralieTracking.track('cart_view', {
        properties: { item_count: cart.length, total_qty: totalQty, subtotal },
        dedupeKey: 'cart-view'
      });
    }

    const checkout = document.getElementById('btn-proceed-checkout');
    if (checkout) {
      checkout.disabled = selected.length === 0;
      checkout.textContent = selected.length ? `Thanh toán (${selected.reduce((sum, item) => sum + Number(item.qty || 1), 0)} sản phẩm)` : 'Chọn sản phẩm để thanh toán';
    }
    const couponStatus = document.getElementById('coupon-status');
    if (couponStatus) couponStatus.textContent = window.couponMessage || '';
  };

  window.selectCartItem = function(index, checked) {
    const cart = window.getCart();
    if (cart[index]) { cart[index].selected = checked; window.saveCart(cart); }
  };
  window.selectAllCart = function(checked) {
    const cart = window.getCart();
    cart.forEach(item => { item.selected = checked; });
    window.saveCart(cart);
  };

  window.changeCartQty = function(index, delta) {
    const cart = window.getCart();
    if (cart[index]) {
      const prevQty = cart[index].qty || 1;
      const newQty = Math.max(1, prevQty + delta);
      cart[index].qty = newQty;
      window.saveCart(cart);
      if (window.AuralieTracking && newQty !== prevQty) {
        const pid = parseInt(String(cart[index].id || '').replace(/\D/g, ''), 10) || null;
        window.AuralieTracking.track('update_cart_quantity', {
          productId: pid,
          properties: {
            product_name: cart[index].name,
            old_qty: prevQty,
            new_qty: newQty,
            delta,
            size: cart[index].size,
            color: cart[index].color
          }
        });
      }
    }
  };

  window.removeCartItem = async function(index) {
    const cart = window.getCart();
    if (!cart[index]) return;
    const item = cart[index];

    const confirmed = await Commerce.dialog('Xác nhận xóa sản phẩm',
      `<p>Xóa <strong>${Commerce.escape(item.name)}</strong> (Size ${Commerce.escape(item.size || 'M')}, màu ${Commerce.escape(item.color || 'Đen')}) khỏi giỏ hàng?</p>`, 'Xóa ngay');
    if (!confirmed) return;
    const latestCart = window.getCart();
    const itemIndex = latestCart.findIndex(product => product.cartKey === item.cartKey);
    if (itemIndex === -1) return;
    latestCart.splice(itemIndex, 1);
    window.saveCart(latestCart);
    window.AuralieTracking?.track('remove_from_cart', {
      productId: parseInt(String(item.id || '').replace(/\D/g, ''), 10) || null,
      properties: { product_name: item.name, qty: item.qty || 1, price: Number(item.price || 0), size: item.size, color: item.color }
    });
    window.renderCartPage();
    window.updateCartBadge();
    window.showLuxuryAlert({
      title: 'Đã xóa sản phẩm',
      message: 'Sản phẩm đã được xóa khỏi giỏ hàng.',
      type: 'success',
      autoCloseMs: 2000
    });
  };

  // Khởi chạy cập nhật giỏ hàng
  window.Commerce.restoreDraft();
  window.updateCartBadge();
  window.renderCartPage();

  // ====================================================================
  // 4. DYNAMIC DATABASE PRODUCTS CATALOG LOADER (TRUY VẤN TRỰC TIẾP TỪ SQL SERVER)
  // ====================================================================
  // ====================================================================
  // 4. DYNAMIC DATABASE PRODUCTS CATALOG LOADER & CATEGORY-SPECIFIC FILTERS
  // ====================================================================
  const defaultCatalogFilters = {
    size: '',
    sizeGroup: '',
    color: '',
    fit: '',
    material: '',
    minPrice: '',
    maxPrice: ''
  };
  let catalogFilters = { ...defaultCatalogFilters };
  let appliedCatalogFilters = { ...catalogFilters };
  let catalogCategory = 'all';
  let catalogSearch = '';
  let catalogSort = 'newest';
  let catalogPage = 1;
  const CATALOG_PAGE_SIZE = 10;
  let catalogRequest;
  const catalogFacets = new Map();
  let filterRenderVersion = 0;
  const sizeLabels = { shoe: 'Cỡ giày', apparel: 'Cỡ quần áo', other: 'Cỡ phụ kiện' };
  const facetLabels = { color: 'Màu sắc', fit: 'Kiểu dáng', material: 'Chất liệu' };
  function getCatalogFacets(category) {
    if (!catalogFacets.has(category)) {
      const request = Commerce.request(`/api/v1/products/filters?category=${encodeURIComponent(category)}`);
      catalogFacets.set(category, request);
      request.catch(() => catalogFacets.delete(category));
    }
    return catalogFacets.get(category);
  }

  // CẤU HÌNH BỘ LỌC CHUYÊN BIỆT TỪNG DANH MỤC THỜI TRANG (CATEGORY-SPECIFIC FILTER CONFIG)
  const CATEGORY_FILTER_CONFIG = {
    'all': {
      title: 'Bộ Lọc Tổng Hợp',
      icon: 'fa-sliders',
      facets: [
        {
          key: 'color',
          label: 'Tông Màu Sắc',
          icon: 'fa-palette',
          type: 'color',
          options: [
            { label: 'Tất cả', value: '' },
            { label: 'Đen Tuyền', value: 'Đen' },
            { label: 'Trắng Sữa', value: 'Trắng' },
            { label: 'Đỏ Quý Tộc', value: 'Đỏ' },
            { label: 'Xanh Navy / Đêm', value: 'Xanh' },
            { label: 'Vàng Hoàng Gia', value: 'Vàng' },
            { label: 'Nâu Da / Camel', value: 'Nâu' },
            { label: 'Xám Khói / Than', value: 'Xám' },
            { label: 'Kem Yến Mạch', value: 'Kem' }
          ]
        },
      ]
    },
    'vest-blazer': {
      title: 'Bộ Lọc Âu Phục & May Đo',
      icon: 'fa-user-tie',
      facets: [
        {
          key: 'fit',
          label: 'Phom Dáng May Đo',
          icon: 'fa-scissors',
          type: 'pill',
          options: [
            { label: 'Tất cả phom', value: '' },
            { label: 'European Tailored', value: 'European' },
            { label: 'Slim Structured', value: 'Slim' },
            { label: 'Savile Row / Regular', value: 'Regular' },
            { label: 'Double-Breasted', value: 'Double-Breasted' },
            { label: 'Black Tie Tuxedo', value: 'Black Tie' }
          ]
        },
        {
          key: 'material',
          label: 'Chất Liệu Thượng Hạng',
          icon: 'fa-gem',
          type: 'pill',
          options: [
            { label: 'Tất cả chất liệu', value: '' },
            { label: 'Cashmere Lụa Ý', value: 'Cashmere' },
            { label: 'Len Cừu Merinos', value: 'Merino' },
            { label: 'Virgin Wool Ý', value: 'Virgin Wool' },
            { label: 'Nhung Velvet', value: 'Velvet' },
            { label: 'Lụa Tơ Tằm Jacquard', value: 'Jacquard' }
          ]
        },
        {
          key: 'color',
          label: 'Tông Màu Sắc',
          icon: 'fa-palette',
          type: 'color',
          options: [
            { label: 'Tất cả màu', value: '' },
            { label: 'Đen Tuyền (Jet Black)', value: 'Đen' },
            { label: 'Xanh Navy Ý', value: 'Navy' },
            { label: 'Đỏ Đô Burgundy', value: 'Đỏ' },
            { label: 'Vàng Hoàng Gia', value: 'Vàng' },
            { label: 'Xám Than Lịch Lãm', value: 'Xám' },
            { label: 'Nanh Sói (Houndstooth)', value: 'Nanh Sói' }
          ]
        }
      ]
    },
    'vay-dam': {
      title: 'Bộ Lọc Váy & Đầm Dạ Hội',
      icon: 'fa-person-dress',
      facets: [
        {
          key: 'fit',
          label: 'Kiểu Dáng Dạ Tiệc',
          icon: 'fa-wand-magic-sparkles',
          type: 'pill',
          options: [
            { label: 'Tất cả kiểu dáng', value: '' },
            { label: 'Đầm Dài Quét Sàn', value: 'Floor-Length' },
            { label: 'Đầm Đuôi Cá (Mermaid)', value: 'Mermaid' },
            { label: 'Đầm Xòe Chữ A (A-Line)', value: 'A-Line' },
            { label: 'Đầm Xẻ Tà Quyến Rũ', value: 'Slit' },
            { label: 'Cocktail Sang Trọng', value: 'Cocktail' }
          ]
        },
        {
          key: 'material',
          label: 'Chất Liệu Lụa & Gấm',
          icon: 'fa-gem',
          type: 'pill',
          options: [
            { label: 'Tất cả chất liệu', value: '' },
            { label: '100% Lụa Tơ Tằm', value: 'Lụa Tơ Tằm' },
            { label: 'Nhung Lụa Pháp', value: 'Nhung Lụa' },
            { label: 'Satin Duchesse', value: 'Satin' },
            { label: 'Chiffon Dập Ly', value: 'Chiffon' },
            { label: 'Lụa Mikado Ý', value: 'Mikado' }
          ]
        },
        {
          key: 'color',
          label: 'Tông Màu Dạ Tiệc',
          icon: 'fa-palette',
          type: 'color',
          options: [
            { label: 'Tất cả màu', value: '' },
            { label: 'Ngọc Lục Bảo', value: 'Lục Bảo' },
            { label: 'Đỏ Ruby Quý Phái', value: 'Ruby' },
            { label: 'Xanh Đêm Midnight', value: 'Xanh Đêm' },
            { label: 'Trắng Lụa / Ngọc Trai', value: 'Trắng' },
            { label: 'Hồng Phấn Nữ Tính', value: 'Hồng' }
          ]
        }
      ]
    },
    'ao-khoac': {
      title: 'Bộ Lọc Áo Khoác Thu Đông',
      icon: 'fa-snowflake',
      facets: [
        {
          key: 'fit',
          label: 'Kiểu Dáng Áo Khoác',
          icon: 'fa-vest',
          type: 'pill',
          options: [
            { label: 'Tất cả kiểu dáng', value: '' },
            { label: 'Dáng Dài Trench Coat', value: 'Trench' },
            { label: 'Áo Khoác Dạ Ép Dài', value: 'Long' },
            { label: 'Áo Lửng Cropped', value: 'Cropped' },
            { label: 'Form Rộng Oversized', value: 'Oversized' },
            { label: 'Áo Phao Lông Vũ', value: 'Puffer' }
          ]
        },
        {
          key: 'material',
          label: 'Chất Liệu Giữ Ấm',
          icon: 'fa-feather',
          type: 'pill',
          options: [
            { label: 'Tất cả chất liệu', value: '' },
            { label: '100% Cashmere Sợi Đôi', value: 'Cashmere' },
            { label: 'Dạ Len Lông Cừu', value: 'Lông Cừu' },
            { label: 'Len Hai Mặt Double-Faced', value: 'Hai Mặt' },
            { label: 'Lông Vũ Ngỗng 90/10', value: 'Lông Vũ' },
            { label: 'Da Cừu Nappa Tự Nhiên', value: 'Da Cừu' }
          ]
        },
        {
          key: 'color',
          label: 'Tông Màu Thu Đông',
          icon: 'fa-palette',
          type: 'color',
          options: [
            { label: 'Tất cả màu', value: '' },
            { label: 'Nâu Lạc Đà (Camel)', value: 'Camel' },
            { label: 'Kem Yến Mạch (Oatmeal)', value: 'Yến Mạch' },
            { label: 'Xám Khói / Heather Grey', value: 'Xám Khói' },
            { label: 'Xanh Navy Cổ Điển', value: 'Navy' },
            { label: 'Xám Than Charcoal', value: 'Xám Than' }
          ]
        }
      ]
    },
    'tui-xach': {
      title: 'Bộ Lọc Túi Xách Cao Cấp',
      icon: 'fa-bag-shopping',
      facets: [
        {
          key: 'fit',
          label: 'Dáng Túi & Công Năng',
          icon: 'fa-bag-shopping',
          type: 'pill',
          options: [
            { label: 'Tất cả dáng túi', value: '' },
            { label: 'Túi Xách Tay (Handbag / Kelly)', value: 'Handbag' },
            { label: 'Túi Đeo Chéo (Crossbody)', value: 'Crossbody' },
            { label: 'Túi Tote Cỡ Lớn', value: 'Tote' },
            { label: 'Ví / Clutch Dạ Tiệc', value: 'Clutch' },
            { label: 'Túi Yên Ngựa (Saddle)', value: 'Saddle' },
            { label: 'Túi Kẹp Nách (Baguette)', value: 'Baguette' }
          ]
        },
        {
          key: 'material',
          label: 'Dòng Da Thuộc Xa Xỉ',
          icon: 'fa-gem',
          type: 'pill',
          options: [
            { label: 'Tất cả dòng da', value: '' },
            { label: 'Da Bê Hạt Caviar', value: 'Caviar' },
            { label: 'Da Bò Nappa Ý', value: 'Nappa' },
            { label: 'Da Đà Điểu Nam Phi', value: 'Đà Điểu' },
            { label: 'Da Cừu Non Lambskin', value: 'Lambskin' },
            { label: 'Da Dập Vân Cá Sấu', value: 'Cá Sấu' },
            { label: 'Da Box Calf Thuộc Thảo Mộc', value: 'Box Calf' },
            { label: 'Da Dập Vân Thằn Lằn', value: 'Thằn Lằn' }
          ]
        },
        {
          key: 'color',
          label: 'Tông Màu Da Thuộc',
          icon: 'fa-palette',
          type: 'color',
          options: [
            { label: 'Tất cả màu da', value: '' },
            { label: 'Nâu Di Sản & Cognac', value: 'Nâu' },
            { label: 'Đen Tuyền & Caviar', value: 'Đen' },
            { label: 'Trắng Ngà Ivory', value: 'Trắng' },
            { label: 'Xanh Rêu & Lục Bảo', value: 'Lục Bảo' },
            { label: 'Đỏ Rượu Burgundy', value: 'Rượu' },
            { label: 'Xám Taupe Thanh Lịch', value: 'Taupe' },
            { label: 'Nâu Caramel Ấm Áp', value: 'Caramel' }
          ]
        }
      ]
    },
    'giay-phu-kien': {
      title: 'Bộ Lọc Giày & Phụ Kiện',
      icon: 'fa-shoe-prints',
      facets: [
        {
          key: 'fit',
          label: 'Phân Loại Dòng Sản Phẩm',
          icon: 'fa-crown',
          type: 'pill',
          options: [
            { label: 'Tất cả sản phẩm', value: '' },
            { label: 'Giày Cao Gót Stiletto', value: 'Stiletto' },
            { label: 'Giày Bốt Cổ Cao / Chelsea', value: 'Boot' },
            { label: 'Giày Lười Loafers Da Bê', value: 'Loafer' },
            { label: 'Sandals Dạ Hội Cao Gót', value: 'Sandal' },
            { label: 'Khăn Lụa Tơ Tằm Vuông', value: 'Khăn' },
            { label: 'Khuyên Khăn & Cufflinks Vàng 18K', value: 'Ring' }
          ]
        },
        {
          key: 'material',
          label: 'Chất Liệu Chế Tác',
          icon: 'fa-gem',
          type: 'pill',
          options: [
            { label: 'Tất cả chất liệu', value: '' },
            { label: 'Da Bê Ý Nhập Khẩu', value: 'Da Bê' },
            { label: 'Da Lộn Suede Ý', value: 'Suede' },
            { label: 'Da Bóng Patent Leather', value: 'Patent' },
            { label: 'Lụa Satin & Pha Lê', value: 'Pha Lê' },
            { label: 'Đồng Thau Mạ Vàng 18K', value: 'Vàng 18K' },
            { label: '100% Lụa Tơ Tằm Twill', value: 'Twill' }
          ]
        },
        {
          key: 'color',
          label: 'Tông Màu Sắc',
          icon: 'fa-palette',
          type: 'color',
          options: [
            { label: 'Tất cả màu', value: '' },
            { label: 'Đen Tuyền / Đen Bóng', value: 'Đen' },
            { label: 'Nâu Cognac Cổ Điển', value: 'Cognac' },
            { label: 'Đỏ Mận & Đế Đỏ Bóng', value: 'Đỏ' },
            { label: 'Trắng Sữa Milky White', value: 'Trắng' },
            { label: 'Vàng Hoàng Gia 18K', value: 'Vàng' }
          ]
        }
      ]
    }
  };

  // HÀM RENDER GIAO DIỆN BỘ LỌC ĐỘNG THEO DANH MỤC
  window.renderCategoryFilters = async function(catSlug = catalogCategory) {
    const desktopContainer = document.getElementById('dynamic-filter-container');
    const mobileContainer = document.getElementById('dynamic-mobile-filter-container');
    if (!desktopContainer && !mobileContainer) return;

    const version = ++filterRenderVersion;
    const data = await getCatalogFacets(catSlug).catch(() => ({}));
    if (version !== filterRenderVersion) return;
    const config = Object.hasOwn(CATEGORY_FILTER_CONFIG, catSlug) ? CATEGORY_FILTER_CONFIG[catSlug]
      : { title: 'Bộ lọc danh mục', icon: 'fa-sliders', facets: [] };
    const facets = config.facets.filter(facet => facet.key !== 'size' && facet.key !== 'price');
    if (!facets.length) {
      for (const [key, values] of [['color', data.colors], ['fit', data.fits], ['material', data.materials]]) {
        if (values?.length) facets.push({ key, icon: 'fa-tag', options: [{ label: 'Tất cả', value: '' }, ...values.map(value => ({ label: value, value }))] });
      }
    }
    for (const [group, label] of Object.entries(sizeLabels)) {
      const sizes = data.sizeGroups?.[group];
      if (!sizes?.length) continue;
      const order = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
      const rank = size => order.includes(size) ? order.indexOf(size) : order.length;
      sizes.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, 'vi', { numeric: true }));
      facets.push({ key: 'size', group, label, icon: 'fa-ruler-combined', type: 'size',
        options: [{ label: 'Tất cả', value: '' }, ...sizes.map(value => ({ label: value === 'FreeSize' ? 'Một cỡ' : value, value }))] });
    }
    const maxPrice = Math.ceil(Number(data.maxPrice || 0));
    if (maxPrice > 0) facets.push({ key: 'price', label: 'Khoảng giá', icon: 'fa-tag' });
    const priceMin = Number(catalogFilters.minPrice || 0);
    const priceMax = catalogFilters.maxPrice === '' ? maxPrice : Number(catalogFilters.maxPrice);
    const money = amount => Number(amount).toLocaleString('vi-VN') + ' ₫';

    // Danh sách các bộ lọc đang kích hoạt để hiển thị Chips
    const activeFiltersList = [];
    if (catalogFilters.color) activeFiltersList.push({ key: 'color', label: 'Màu', val: catalogFilters.color });
    if (catalogFilters.size) activeFiltersList.push({ key: 'size', label: sizeLabels[catalogFilters.sizeGroup] || 'Kích cỡ', val: catalogFilters.size === 'FreeSize' ? 'Một cỡ' : catalogFilters.size });
    if (catalogFilters.fit) activeFiltersList.push({ key: 'fit', label: 'Kiểu', val: catalogFilters.fit });
    if (catalogFilters.material) activeFiltersList.push({ key: 'material', label: 'Chất liệu', val: catalogFilters.material });
    if (catalogFilters.minPrice || catalogFilters.maxPrice) {
      activeFiltersList.push({ key: 'price', label: 'Giá', val: `${money(priceMin)} – ${money(priceMax)}` });
    }

    const buildHTML = (isMobile = false) => {
      let html = `
        <div class="dynamic-filter-header">
          <h3 class="dynamic-filter-title">
            <i class="fa-solid ${config.icon || 'fa-sliders'}"></i> ${config.title}
          </h3>
          ${activeFiltersList.length > 0 ? `
            <button type="button" class="clear-all-filters-btn" title="Xóa tất cả bộ lọc">
              <i class="fa-solid fa-rotate-left"></i> Xóa lọc
            </button>
          ` : ''}
        </div>
      `;

      if (activeFiltersList.length > 0) {
        html += `
          <div class="active-filter-chips">
            ${activeFiltersList.map(item => `
              <span class="filter-chip">
                ${item.label}: <strong>${Commerce.escape(item.val)}</strong>
                <i class="fa-solid fa-xmark chip-remove" data-clear-facet="${item.key}" title="Bỏ lọc"></i>
              </span>
            `).join('')}
          </div>
        `;
      }

      facets.forEach((facet, idx) => {
        const collapseId = `${isMobile ? 'm-' : ''}facet-col-${idx}`;
        let isFacetActive = false;
        if (facet.key === 'price') {
          isFacetActive = !!(catalogFilters.minPrice || catalogFilters.maxPrice);
        } else if (facet.key === 'size') {
          isFacetActive = catalogFilters.sizeGroup === facet.group;
        } else {
          isFacetActive = !!catalogFilters[facet.key];
        }

        html += `
          <div class="filter-group-accordion">
            <div class="widget-header-accordion" data-accordion="${collapseId}">
              <span class="filter-label-accordion">
                <i class="fa-solid ${facet.icon}"></i> ${facetLabels[facet.key] || facet.label}
                ${isFacetActive ? `<span class="facet-active-badge">1</span>` : ''}
              </span>
              <i class="fa-solid fa-chevron-down accordion-icon"></i>
            </div>
            <div class="accordion-content" id="${collapseId}">
              ${facet.key === 'price' ? `
                <div class="catalog-price-filter" data-max-price="${maxPrice}">
                  <div class="catalog-price-sliders">
                    <input type="range" min="0" max="${maxPrice}" step="1" value="${priceMin}" data-price-slider="min" aria-label="Điều chỉnh giá từ">
                    <input type="range" min="0" max="${maxPrice}" step="1" value="${priceMax}" data-price-slider="max" aria-label="Điều chỉnh giá đến">
                  </div>
                  <div class="catalog-price-inputs">
                    <label>Từ (₫)<input type="number" inputmode="numeric" min="0" max="${maxPrice}" step="1" value="${priceMin}" data-price-input="min"></label>
                    <label>Đến (₫)<input type="number" inputmode="numeric" min="0" max="${maxPrice}" step="1" value="${priceMax}" data-price-input="max"></label>
                  </div>
                </div>` : `<div class="${facet.type === 'size' ? 'size-options compact-pills' : 'color-options compact-swatches'}" data-facet-key="${facet.key}">
                ${facet.options.map(opt => {
                  const isSelected = opt.value === catalogFilters[facet.key] &&
                    (facet.key !== 'size' || !opt.value || facet.group === catalogFilters.sizeGroup);
                  return `
                    <button type="button" 
                      class="size-btn catalog-option ${isSelected ? 'active' : ''}" 
                      data-facet-key="${facet.key}"
                      data-facet-val="${Commerce.escape(opt.value)}"
                      data-size-group="${facet.group || ''}"
                      aria-pressed="${isSelected}"
                    >
                      ${Commerce.escape(opt.label)}
                    </button>
                  `;
                }).join('')}
              </div>`}
            </div>
          </div>
          ${idx < facets.length - 1 ? '<div class="filter-divider"></div>' : ''}
        `;
      });

      return html;
    };

    if (desktopContainer) desktopContainer.innerHTML = buildHTML(false);
    if (mobileContainer) mobileContainer.innerHTML = buildHTML(true);

    // Gán sự kiện Click cho các Accordion Header
    initSidebarAccordion();

    // Gán sự kiện Click cho nút Lọc (Option Buttons)
    const attachOptionHandlers = (container, isMobile = false) => {
      if (!container) return;

      container.querySelectorAll('.catalog-option').forEach(btn => {
        btn.addEventListener('click', () => {
          const key = btn.getAttribute('data-facet-key');
          const val = btn.dataset.facetVal;
          const group = btn.dataset.sizeGroup;
          const repeated = catalogFilters[key] === val && (key !== 'size' || catalogFilters.sizeGroup === group);
          if (key === 'size' && !val && catalogFilters.sizeGroup !== group) return;
          catalogFilters[key] = repeated ? '' : val;
          if (key === 'size') catalogFilters.sizeGroup = catalogFilters.size ? group : '';

          window.renderCategoryFilters(catSlug);
          if (!isMobile) {
            window.loadCatalogProducts();
          }
        });
      });

      const price = container.querySelector('.catalog-price-filter');
      if (price) {
        const clamps = (value, edge) => value === '' || !Number.isFinite(Number(value)) ? edge : Math.min(maxPrice, Math.max(0, Math.round(Number(value))));
        const low = price.querySelector('[data-price-input="min"]');
        const high = price.querySelector('[data-price-input="max"]');
        const from = price.querySelector('[data-price-slider="min"]');
        const to = price.querySelector('[data-price-slider="max"]');
        const syncPrice = () => {
          from.value = low.value;
          to.value = high.value;
          price.style.setProperty('--price-start', Number(from.value) / maxPrice * 100 + '%');
          price.style.setProperty('--price-end', Number(to.value) / maxPrice * 100 + '%');
          from.style.zIndex = Number(from.value) === maxPrice ? '3' : '1';
        };
        const commit = edge => {
          let min = clamps(low.value, 0), max = clamps(high.value, maxPrice);
          if (edge === 'min') min = Math.min(min, max);
          else max = Math.max(min, max);
          catalogFilters.minPrice = min === 0 ? '' : String(min);
          catalogFilters.maxPrice = max === maxPrice ? '' : String(max);
          window.renderCategoryFilters(catSlug);
          if (!isMobile) window.loadCatalogProducts();
        };
        from.addEventListener('input', () => { low.value = Math.min(Number(from.value), clamps(high.value, maxPrice)); syncPrice(); });
        to.addEventListener('input', () => { high.value = Math.max(Number(to.value), clamps(low.value, 0)); syncPrice(); });
        from.addEventListener('change', () => commit('min'));
        to.addEventListener('change', () => commit('max'));
        low.addEventListener('change', () => commit('min'));
        high.addEventListener('change', () => commit('max'));
        syncPrice();
      }

      // Nút Xóa tất cả bộ lọc
      container.querySelectorAll('.clear-all-filters-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          window.clearAllCatalogFilters();
        });
      });

      // Nút Xóa từng Chip
      container.querySelectorAll('.chip-remove').forEach(chip => {
        chip.addEventListener('click', (e) => {
          e.stopPropagation();
          const facetKey = chip.getAttribute('data-clear-facet');
          if (facetKey === 'price') {
            catalogFilters.minPrice = '';
            catalogFilters.maxPrice = '';
          } else if (facetKey) {
            catalogFilters[facetKey] = '';
            if (facetKey === 'size') catalogFilters.sizeGroup = '';
          }
          window.renderCategoryFilters(catSlug);
          if (!isMobile) {
            window.loadCatalogProducts();
          }
        });
      });
    };

    attachOptionHandlers(desktopContainer, false);
    attachOptionHandlers(mobileContainer, true);
  };

  // HÀM RESET TẤT CẢ BỘ LỌC CỦA DANH MỤC HIỆN TẠI
  window.clearAllCatalogFilters = function() {
    catalogFilters = { ...defaultCatalogFilters };
    window.renderCategoryFilters(catalogCategory);
    window.loadCatalogProducts();
  };

  window.loadCatalogProducts = async function(categorySlug = catalogCategory, searchQuery = catalogSearch, page = 1) {
    const grid = document.getElementById('product-grid-container');
    const paginationEl = document.getElementById('catalog-pagination');
    if (!grid) return;
    catalogCategory = categorySlug;
    catalogSearch = searchQuery;
    catalogPage = Math.max(1, Number(page) || 1);
    appliedCatalogFilters = { ...catalogFilters };
    catalogRequest?.abort();
    const request = new AbortController();
    catalogRequest = request;

    grid.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 4rem 1rem; color: var(--accent-gold);">
        <i class="fa-solid fa-spinner fa-spin" style="font-size: 2.2rem; margin-bottom: 1rem;"></i>
        <p style="font-size: 1rem; font-weight: 600; color: var(--primary-dark); font-family: var(--font-serif);">Đang truy vấn danh mục sản phẩm trực tiếp từ Cơ Sở Dữ Liệu SQL Server...</p>
      </div>
    `;
    if (paginationEl) paginationEl.hidden = true;

    try {
      const params = new URLSearchParams();
      params.set('page', String(catalogPage));
      params.set('limit', String(CATALOG_PAGE_SIZE));
      if (categorySlug) params.set('category', categorySlug);
      if (searchQuery) params.set('search', searchQuery);
      if (catalogFilters.size) params.set('size', catalogFilters.size);
      if (catalogFilters.sizeGroup) params.set('sizeGroup', catalogFilters.sizeGroup);
      if (catalogFilters.color) params.set('color', catalogFilters.color);
      if (catalogFilters.material) params.set('material', catalogFilters.material);
      if (catalogFilters.fit) params.set('fit', catalogFilters.fit);
      if (catalogFilters.minPrice) params.set('minPrice', catalogFilters.minPrice);
      if (catalogFilters.maxPrice) params.set('maxPrice', catalogFilters.maxPrice);
      if (catalogSort) params.set('sort', catalogSort);

      const res = await fetch(`/api/v1/products?${params}`, { signal: request.signal });
      const result = await res.json();
      if (request.signal.aborted) return;
      if (!res.ok || result.status !== 'success') throw new Error('Không thể tải danh mục.');

      if (result.status === 'success' && result.data) {
        const products = result.data;
        const pg = result.pagination || {
          page: catalogPage,
          limit: CATALOG_PAGE_SIZE,
          total: result.total ?? products.length,
          totalPages: Math.max(1, Math.ceil((result.total ?? products.length) / CATALOG_PAGE_SIZE))
        };
        if (searchQuery && window.AuralieTracking) {
          window.AuralieTracking.track(pg.total === 0 ? 'search_no_result' : 'search', {
            properties: { keyword: searchQuery, result_count: pg.total, filters: { category: categorySlug } }
          });
        } else if (categorySlug && categorySlug !== 'all' && window.AuralieTracking) {
          window.AuralieTracking.track('category_view', { properties: { category_slug: categorySlug } });
        }
        const catalogTitle = document.getElementById('catalog-title');
        const catalogSubtitle = document.getElementById('catalog-subtitle');
        const categoryName = document.querySelector('.category-list a[data-cat].active')?.firstChild?.textContent.trim();
        if (catalogTitle) {
          catalogTitle.textContent = categorySlug === 'all'
            ? 'Bộ Sưu Tập Nổi Bật'
            : `Danh Mục: ${products[0]?.category || categoryName || categorySlug}`;
        }

        const displayProducts = products;
        if (catalogSubtitle) {
          if (pg.total > 0) {
            const start = (pg.page - 1) * pg.limit + 1;
            const end = Math.min(pg.page * pg.limit, pg.total);
            catalogSubtitle.textContent = `Hiển thị ${start}–${end} / ${pg.total} sản phẩm (Trang ${pg.page}/${pg.totalPages})`;
          } else {
            catalogSubtitle.textContent = '0 sản phẩm phù hợp';
          }
        }
        if (displayProducts.length === 0) {
          grid.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 4rem 1rem;">
              <i class="fa-solid fa-box-open" style="font-size: 2.5rem; color: #888; margin-bottom: 1rem;"></i>
              <h3 style="font-family: var(--font-serif); font-size: 1.4rem;">Không tìm thấy sản phẩm phù hợp</h3>
              <p style="color: var(--text-muted); font-size: 0.9rem; margin-top: 0.5rem;">Hãy thử đổi tiêu chí bộ lọc, tông màu, kích cỡ hoặc bấm "Xóa lọc" để xem lại toàn bộ sản phẩm.</p>
              <button type="button" class="btn-primary-luxury" onclick="window.clearAllCatalogFilters()" style="margin-top: 1.25rem;">
                <i class="fa-solid fa-rotate-left"></i> Xóa Bộ Lọc
              </button>
            </div>
          `;
          window.Commerce?.renderPagination?.(paginationEl, null);
          return;
        }

        grid.innerHTML = displayProducts.map(p => `
          <article class="fashion-card product-clickable" 
            data-id="${p.id}" 
            data-cat="${p.catSlug || 'vest-blazer'}" 
            data-title="${p.name}" 
            data-category="${p.category || 'Haute Couture'}" 
            data-price="${Number(p.price).toLocaleString('vi-VN')} ₫" 
            data-price-raw="${p.price}"
            data-rating="${Number(p.rating || 5.0).toFixed(1)}" 
            data-reviews="${p.reviewCount || 0}"
            data-img="${p.img || 'assets/card_1.jpg'}" 
            data-desc="${p.description || ''}"
            data-tag="${p.tag || ''}"
            data-material="${p.material || 'Len Cashmere & Lụa Ý'}"
            data-fit="${p.fit || 'European Tailored'}"
            data-lining="${p.lining || 'Lụa Cupro Thượng Hạng'}"
            data-hardware="${window.Commerce.escape(p.hardware)}"
            data-origin="${p.origin || 'Atelier AURALIÈ Đồng Khởi'}"
          >
            <div class="card-img-wrap">
              <img src="${p.img || 'assets/card_1.jpg'}" alt="${p.name}">
              ${p.tag ? `<span class="card-tag">${p.tag}</span>` : ''}
              <div class="card-quick-actions">
                <button type="button" class="btn-add-cart">
                  <i class="fa-solid fa-bag-shopping"></i> Thêm Giỏ Hàng
                </button>
              </div>
            </div>
            <div class="card-body">
              <div>
                <span class="card-category">${p.category || 'Haute Couture'}</span>
                <h3 class="card-title">${p.name}</h3>
              </div>
              <div class="card-price-row">
                <span class="card-price">${Number(p.price).toLocaleString('vi-VN')} ₫</span>
                ${p.reviewCount > 0 ? `<span class="card-rating open-reviews-btn" title="Xem ${p.reviewCount} đánh giá"><i class="fa-solid fa-star"></i> ${Number(p.rating).toFixed(1)}</span>` : ''}
              </div>
            </div>
          </article>
        `).join('');

        // Gán sự kiện click vào thẻ sản phẩm để mở modal
        grid.querySelectorAll('.product-clickable').forEach(card => {
          card.addEventListener('click', (e) => {
            if (e.target.closest('.btn-add-cart')) return;
            const pid = Number(card.getAttribute('data-id'));
            if (pid && window.AuralieTracking) {
              window.AuralieTracking.track('product_view', {
                productId: pid,
                properties: { category: card.getAttribute('data-category'), title: card.getAttribute('data-title') },
                dedupeKey: `pview:${pid}`
              });
            }
            openProductModal(card, e.target.closest('.open-reviews-btn') ? 'tab-reviews' : 'tab-details');
          });
        });

        window.Commerce?.renderPagination?.(paginationEl, pg, nextPage => {
          void window.loadCatalogProducts(catalogCategory, catalogSearch, nextPage);
          document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 'sản phẩm');
      }
    } catch (err) {
      if (request.signal.aborted) return;
      console.error('Lỗi tải sản phẩm từ CSDL:', err);
      grid.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; color: red; padding: 3rem;">Lỗi kết nối tới cơ sở dữ liệu.</div>`;
      window.Commerce?.renderPagination?.(paginationEl, null);
    }
  };

  const categoryLists = [...document.querySelectorAll('.category-list')].filter(list => list.querySelector('a[data-cat="all"]'));
  const syncCategorySelection = selected => {
    for (const list of categoryLists) {
      for (const link of list.querySelectorAll('a[data-cat]')) link.classList.toggle('active', link.dataset.cat === selected);
    }
  };

  window.loadCategoryCounts = async function() {
    if (!categoryLists.length) return;
    try {
      const categories = await Commerce.request('/api/v1/categories');
      const total = categories.reduce((sum, category) => sum + Number(category.product_count || 0), 0);
      for (const list of categoryLists) {
        const all = list.querySelector('a[data-cat="all"]');
        all.querySelector('.category-count').textContent = total;
        const entries = categories.map(category => {
          const item = document.createElement('li');
          const link = document.createElement('a');
          const label = document.createElement('span');
          const badge = document.createElement('span');
          link.href = '#catalog';
          link.dataset.cat = category.slug;
          label.textContent = category.name;
          badge.className = 'category-count';
          badge.textContent = category.product_count;
          link.append(label, badge);
          item.append(link);
          return item;
        });
        list.replaceChildren(all.closest('li'), ...entries);
      }
      syncCategorySelection(catalogCategory);
    } catch (error) { console.error(error.message); }
  };

  for (const list of categoryLists) list.addEventListener('click', event => {
    const link = event.target.closest('a[data-cat]');
    if (!link) return;
    event.preventDefault();
    const selected = link.dataset.cat;
    syncCategorySelection(selected);
    catalogFilters = { ...defaultCatalogFilters };
    window.renderCategoryFilters(selected);
    window.loadCatalogProducts(selected, '');
  });

  // Gán sự kiện sắp xếp (Sort dropdown)
  const sortSelect = document.getElementById('catalog-sort-select') || document.querySelector('.content-sort select');
  if (sortSelect) {
    sortSelect.addEventListener('change', (e) => {
      catalogSort = e.target.value;
      window.loadCatalogProducts();
    });
  }

  // Khởi tạo bộ lọc ban đầu (Danh mục: all)
  window.renderCategoryFilters('all');

  // Gán sự kiện cho nút "Áp dụng bộ lọc" trên Mobile Drawer
  if (applyFilterBtn) applyFilterBtn.addEventListener('click', () => window.loadCatalogProducts());

  // Wire desktop & mobile search inputs to dynamic database query (hỗ trợ tìm kiếm từ mọi trang)
  const allSearchInputs = document.querySelectorAll('.d-search-box input, input[type="search"], .search-input, #mobile-search-input');
  allSearchInputs.forEach(input => {
    input.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const query = input.value.trim();
        if (!query) return;

        const isCatalogPresent = document.getElementById('product-grid-container');
        if (isCatalogPresent) {
          syncCategorySelection('all');
          window.loadCatalogProducts('all', query);
          const catalogSection = document.getElementById('catalog');
          if (catalogSection) catalogSection.scrollIntoView({ behavior: 'smooth' });
          const modalSearch = document.getElementById('mobile-search-overlay');
          if (modalSearch) modalSearch.classList.remove('active');
        } else {
          // Nếu đang ở trang khác (blog, collection, about,...), chuyển hướng về trang chủ kèm từ khóa
          window.location.href = `index.html?search=${encodeURIComponent(query)}#catalog`;
        }
      }
    });
  });

  // Tự động kiểm tra tham số URL search khi người dùng tìm kiếm từ trang khác chuyển về
  const urlParams = new URLSearchParams(window.location.search);
  const initialSearch = urlParams.get('search');
  if (initialSearch) {
    window.loadCatalogProducts('all', initialSearch);
    allSearchInputs.forEach(inp => inp.value = initialSearch);
  } else {
    window.loadCatalogProducts('all');
  }
  window.loadCategoryCounts();

  // ====================================================================
  // DYNAMIC JOURNAL & EDITORIAL BLOGS (TRUY VẤN TRỰC TIẾP TỪ DATABASE)
  // ====================================================================
  window.loadHomeJournal = async function() {
    const container = document.getElementById('home-journal-grid');
    if (!container) return;

    try {
      const res = await fetch('/api/v1/blogs?page=1&limit=3');
      const result = await res.json();
      if (result.status === 'success' && result.data) {
        const blogs = result.data.slice(0, 3);
        container.innerHTML = blogs.map(b => `
          <article class="fashion-card">
            <div class="card-img-wrap" style="height: 260px;">
              <img src="${b.cover_image || 'assets/card_1.jpg'}" alt="${b.title}">
              <span class="card-tag">${b.category || 'JOURNAL'}</span>
            </div>
            <div class="card-body">
              <div>
                <span class="card-category"><i class="fa-regular fa-calendar"></i> ${b.author_name || 'AURALIÈ'}</span>
                <h3 class="card-title" style="font-size: 1.15rem; margin-top: 0.3rem;">
                  <a href="blog-detail.html" style="color: inherit; text-decoration: none;">${b.title}</a>
                </h3>
                <p style="font-size: 0.85rem; color: var(--text-muted); margin-top: 0.5rem; line-height: 1.6;">${b.summary || ''}</p>
              </div>
              <a href="blog-detail.html" style="font-size: 0.8rem; font-weight: 700; color: var(--accent-gold); text-decoration: none; margin-top: 1rem; display: inline-block;">Đọc Tiếp <i class="fa-solid fa-chevron-right" style="font-size: 0.7rem;"></i></a>
            </div>
          </article>
        `).join('');
      }
    } catch (err) {
      console.error('Lỗi tải bài viết trang chủ:', err);
    }
  };

  let blogPage = 1;
  let blogCat = 'all';
  let blogSearch = '';

  window.loadBlogPage = async function(selectedCat = blogCat, page = 1, search = blogSearch) {
    const grid = document.getElementById('blog-articles-grid');
    const heroCard = document.getElementById('blog-featured-card');
    const paginationEl = document.getElementById('blog-pagination');
    if (!grid) return;

    blogCat = selectedCat || 'all';
    blogPage = Math.max(1, Number(page) || 1);
    blogSearch = typeof search === 'string' ? search : '';

    try {
      const params = new URLSearchParams({ page: String(blogPage), limit: '10' });
      if (blogCat !== 'all') params.set('category', blogCat);
      if (blogSearch.trim()) params.set('search', blogSearch.trim());

      const res = await fetch(`/api/v1/blogs?${params.toString()}`);
      const result = await res.json();
      if (result.status === 'success' && result.data) {
        const blogs = result.data;
        const pg = result.pagination || { page: blogPage, limit: 10, total: blogs.length, totalPages: 1 };

        if (blogs.length > 0 && heroCard && blogCat === 'all' && blogPage === 1 && !blogSearch.trim()) {
          const hero = blogs[0];
          const heroImg = heroCard.querySelector('img');
          const heroCat = heroCard.querySelector('.card-category');
          const heroTitle = heroCard.querySelector('h2 a');
          const heroP = heroCard.querySelector('p');

          if (heroImg) heroImg.src = hero.cover_image || 'assets/card_1.jpg';
          if (heroCat) heroCat.innerHTML = `<i class="fa-regular fa-calendar"></i> ${hero.author_name || 'Elena Vũ'}`;
          if (heroTitle) heroTitle.textContent = hero.title;
          if (heroP) heroP.textContent = hero.summary;
        }

        const gridBlogs = (blogCat === 'all' && blogPage === 1 && !blogSearch.trim() && blogs.length > 1) ? blogs.slice(1) : blogs;
        if (!gridBlogs.length) {
          grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:3rem 1rem;color:var(--text-muted);">Không tìm thấy bài viết nào phù hợp.</div>';
        } else {
          grid.innerHTML = gridBlogs.map(b => `
            <article class="fashion-card blog-post-item" data-category="${b.category}">
              <div class="card-img-wrap" style="height: 240px;">
                <img src="${b.cover_image || 'assets/card_2.jpg'}" alt="${b.title}">
                <span class="card-tag">${b.category || 'JOURNAL'}</span>
              </div>
              <div class="card-body">
                <div>
                  <span class="card-category"><i class="fa-regular fa-clock"></i> 5 phút đọc • ${b.author_name || 'AURALIÈ'}</span>
                  <h3 class="card-title" style="font-size: 1.1rem; margin-top: 0.3rem;"><a href="blog-detail.html" style="color: inherit; text-decoration: none;">${b.title}</a></h3>
                  <p style="font-size: 0.85rem; color: var(--text-muted); margin-top: 0.5rem; line-height: 1.6;">${b.summary}</p>
                </div>
                <a href="blog-detail.html" style="font-size: 0.8rem; font-weight: 700; color: var(--accent-gold); text-decoration: none; margin-top: 1rem; display: inline-block;">Đọc Tiếp <i class="fa-solid fa-chevron-right" style="font-size: 0.7rem;"></i></a>
              </div>
            </article>
          `).join('');
        }

        window.Commerce?.renderPagination?.(paginationEl, pg, nextPage => {
          void window.loadBlogPage(blogCat, nextPage, blogSearch);
          grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 'bài viết');
      }
    } catch (err) {
      console.error('Lỗi tải trang blog:', err);
    }
  };

  window.loadHomeJournal();
  window.loadBlogPage('all', 1, '');

  // ==============================================================
  // HYBRID RECOMMENDATION ENGINE (Content-based + Session + Popularity)
  // Gợi ý 4 sản phẩm hiển thị 1 hàng ngay dưới 4 thẻ giá trị thương hiệu
  // ==============================================================
  window.loadRecommendedProducts = async function() {
    const grid = document.getElementById('recommended-products-grid');
    if (!grid) return;

    grid.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 2.5rem 1rem; color: var(--accent-gold);">
        <i class="fa-solid fa-spinner fa-spin" style="font-size: 1.8rem; margin-bottom: 0.8rem;"></i>
        <p style="font-size: 0.95rem; font-weight: 600; color: var(--primary-dark); font-family: var(--font-serif);">Đang phân tích phong cách may đo và cá nhân hóa gợi ý...</p>
      </div>
    `;

    try {
      const sessionId = localStorage.getItem('auralie_session_id') || '';
      const anonymousId = localStorage.getItem('auralie_anonymous_id') || '';
      const token = sessionStorage.getItem('auralie_token') || '';

      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      if (sessionId) headers['X-Session-Id'] = sessionId;
      if (anonymousId) headers['X-Anonymous-Id'] = anonymousId;

      const params = new URLSearchParams({ limit: '4' });
      if (sessionId) params.set('sessionId', sessionId);
      if (anonymousId) params.set('anonymousId', anonymousId);

      const res = await fetch(`/api/v1/recommendations?${params}`, { headers });
      const result = await res.json();

      if (!res.ok || result.status !== 'success' || !result.data || result.data.length === 0) {
        grid.innerHTML = `
          <div style="grid-column: 1 / -1; text-align: center; padding: 2rem 1rem; color: var(--text-muted);">
            <p>Hệ thống đang cập nhật bộ sưu tập gợi ý độc quyền.</p>
          </div>
        `;
        return;
      }

      const products = result.data.slice(0, 4);
      const isPersonalized = result.mode === 'PERSONALIZED_HYBRID' || result.meta?.mode === 'PERSONALIZED_HYBRID';

      const badgeEl = document.getElementById('recommendation-badge');
      const descEl = document.getElementById('recommendation-desc');
      if (badgeEl) {
        badgeEl.innerHTML = isPersonalized
          ? '<i class="fa-solid fa-wand-magic-sparkles"></i> Dành Riêng Cho Quý Khách • Personalized Stylist'
          : '<i class="fa-solid fa-fire"></i> Bộ Sưu Tập Thịnh Hành Được Yêu Thích Nhất';
      }
      if (descEl) {
        descEl.textContent = isPersonalized
          ? 'Tuyển chọn 4 thiết kế Haute Couture đồng điệu nhất với gu thời trang và chất liệu bạn vừa quan tâm.'
          : 'Tuyển chọn 4 trang phục may đo cao cấp bán chạy nhất tại Atelier AURALIÈ.';
      }

      grid.innerHTML = products.map(p => `
        <article class="fashion-card product-clickable" 
          data-id="${p.id}" 
          data-cat="${p.catSlug || 'vest-blazer'}" 
          data-title="${p.name}" 
          data-category="${p.category || 'Haute Couture'}" 
          data-price="${Number(p.price).toLocaleString('vi-VN')} ₫" 
          data-price-raw="${p.price}"
          data-rating="${Number(p.rating || 5.0).toFixed(1)}" 
          data-reviews="${p.reviewCount || 0}"
          data-img="${p.img || 'assets/card_1.jpg'}" 
          data-desc="${p.description || ''}"
          data-tag="${p.tag || ''}"
          data-material="${p.material || 'Len Cashmere & Lụa Ý'}"
          data-fit="${p.fit || 'European Tailored'}"
          data-lining="${p.lining || 'Lụa Cupro Thượng Hạng'}"
          data-hardware="${window.Commerce.escape(p.hardware)}"
          data-origin="${p.origin || 'Atelier AURALIÈ Đồng Khởi'}"
        >
          <div class="card-img-wrap" style="position: relative;">
            <img src="${p.img || 'assets/card_1.jpg'}" alt="${p.name}">
            ${p.tag ? `<span class="card-tag">${p.tag}</span>` : ''}
            <div class="card-quick-actions">
              <button type="button" class="btn-add-cart">
                <i class="fa-solid fa-bag-shopping"></i> Thêm Giỏ Hàng
              </button>
            </div>
          </div>
          <div class="card-body">
            <div>
              <span class="card-category" style="color: var(--accent-gold); font-size: 0.75rem; font-weight: 700; text-transform: uppercase;">
                ${p.category || 'Haute Couture'}
              </span>
              <h3 class="card-title" style="font-size: 1.05rem; margin-top: 0.25rem;">${p.name}</h3>
              <p style="font-size: 0.8rem; color: #64748b; margin-top: 0.2rem; font-style: italic;">
                <i class="fa-solid fa-feather-pointed"></i> ${p.material || 'Chất liệu lụa tơ tằm thượng hạng'}
              </p>
            </div>
            <div class="card-price-row" style="margin-top: 0.8rem;">
              <span class="card-price" style="font-size: 1.1rem;">${Number(p.price).toLocaleString('vi-VN')} ₫</span>
              ${p.reviewCount > 0 ? `<span class="card-rating open-reviews-btn" title="Xem đánh giá"><i class="fa-solid fa-star"></i> ${Number(p.rating).toFixed(1)}</span>` : ''}
            </div>
          </div>
        </article>
      `).join('');

      // Gắn sự kiện click mở chi tiết sản phẩm
      grid.querySelectorAll('.product-clickable').forEach(card => {
        card.addEventListener('click', (e) => {
          if (e.target.closest('.btn-add-cart')) return;
          const pid = Number(card.getAttribute('data-id'));
          const prodTitle = card.getAttribute('data-title');
          if (window.AuralieTracking) {
            window.AuralieTracking.track('product_view', {
              productId: pid,
              properties: { name: prodTitle, source: 'recommendation_section' }
            });
          }
          if (typeof openProductModal === 'function') {
            openProductModal(card);
          }
        });
      });

    } catch (err) {
      console.warn('[Auralie Recommendation] Chưa thể tải gợi ý:', err);
    }
  };

  window.loadRecommendedProducts();

  const btnRefreshRec = document.getElementById('btn-refresh-recommendations');
  if (btnRefreshRec) {
    btnRefreshRec.addEventListener('click', () => {
      window.loadRecommendedProducts();
    });
  }

  // Binds category tabs and search on blog page
  const blogTabBtns = document.querySelectorAll('.blog-tab-btn');
  blogTabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      blogTabBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const cat = btn.getAttribute('data-blog-cat') || 'all';
      window.loadBlogPage(cat, 1, blogSearch);
    });
  });

  const blogSearchInput = document.querySelector('.widget-search-form input');
  const blogSearchBtn = document.querySelector('.widget-search-form button');
  if (blogSearchInput) {
    const runBlogSearch = () => window.loadBlogPage(blogCat, 1, blogSearchInput.value.trim());
    blogSearchInput.addEventListener('keypress', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runBlogSearch();
      }
    });
    blogSearchBtn?.addEventListener('click', runBlogSearch);
  }

  // Lookbook Collection Tabs Filtering (collections.html)
  const collectionTabBtns = document.querySelectorAll('.collection-tabs .tab-btn');
  if (collectionTabBtns.length > 0) {
    collectionTabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        collectionTabBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        const filterTab = btn.getAttribute('data-tab') || btn.textContent.trim().toLowerCase();
        const lookbookCards = document.querySelectorAll('main .fashion-card');

        lookbookCards.forEach(card => {
          if (filterTab === 'all' || filterTab.includes('tất cả')) {
            card.style.display = 'flex';
          } else {
            const cardTags = (card.getAttribute('data-tags') || '').toLowerCase();
            const cardCatText = card.textContent.toLowerCase();
            if (cardTags.includes(filterTab) || cardCatText.includes(filterTab)) {
              card.style.display = 'flex';
            } else {
              card.style.display = 'none';
            }
          }
        });
      });
    });
  }

  // ===================================================================
  // LOOKBOOK EDITORIAL SHOWCASE MODAL LOGIC (COLLECTIONS.HTML)
  // ===================================================================
  const lookbookData = [
    {
      id: 1,
      tag: 'BỘ SƯU TẬP #01',
      category: 'BỘ SƯU TẬP THU ĐÔNG',
      title: 'Tuyệt Tác May Đo Cashmere Thu Đông 2026',
      img: 'assets/products/vest_1_double_breasted.jpg',
      thumbs: ['assets/products/vest_1_double_breasted.jpg', 'assets/products/vest_2_black_blazer.jpg', 'assets/products/vest_3_velvet_tuxedo.jpg'],
      concept: 'Bản giao thoa tinh tế giữa phong cách may đo chuẩn quý tộc Châu Âu và chất liệu len Cashmere thượng hạng vùng Piedmont (Ý). Từng đường cắt cúp tạo phom dáng chuẩn mực, cân đối tỉ lệ cơ thể và toát lên khí chất quyền lực, đĩnh đạc của giới thượng lưu.',
      tailoring: 'Cắt cúp chuẩn 3D, đệm vai bán thủ công',
      fabric: '100% Len Cashmere Loro Piana Ý',
      palette: 'Than Đá Sẫm & Đen Tuyền',
      origin: 'Xưởng May Milan & Nhà Dệt Biella, Ý',
      stylist: 'Phối cùng áo sơ mi lụa Poplin trắng tinh khôi, cà vạt lụa dệt kim đen và giày Oxford da bê bóng bẩy cho các buổi dạ tiệc ngoại giao và hội nghị thượng đỉnh quốc tế.',
      shopLink: 'index.html?search=Vest#catalog'
    },
    {
      id: 2,
      tag: 'BỘ SƯU TẬP #02',
      category: 'SÀN DIỄN THỜI TRANG CAO CẤP',
      title: 'Đầm Lụa Dạ Hội Auralia Thượng Hạng',
      img: 'assets/products/dress_1_silk_minimalist.jpg',
      thumbs: ['assets/products/dress_1_silk_minimalist.jpg', 'assets/products/dress_2_emerald_velvet.jpg', 'assets/products/dress_3_midnight_satin.jpg'],
      concept: 'Tuyệt phẩm đầm dạ hội dệt từ lụa tơ tằm nguyên bản cao cấp, áp dụng kỹ thuật tạo nếp trực tiếp trên phom ma-nơ-canh Paris. Thiết kế đường xẻ tà sắc sảo cùng bờ vai quyến rũ tôn vinh đường cong tự nhiên và nét đẹp kiêu sa lộng lẫy dưới ánh đèn đêm.',
      tailoring: 'Tạo phom 3D Thời Trang Cao Cấp Paris',
      fabric: '100% Lụa Tơ Tằm Bảo Lộc & Lụa Taffeta Pháp',
      palette: 'Đen Huyền Bí & Ánh Kim Vàng 18K',
      origin: 'Tuần Lễ Thời Trang Paris',
      stylist: 'Hoàn hảo khi kết hợp cùng trang sức kim cương đơn giản, khuyên tai giọt nước và ví cầm tay đính đá ngọc lục bảo trong các đêm tiệc thảm đỏ.',
      shopLink: 'index.html?search=Đầm#catalog'
    },
    {
      id: 3,
      tag: 'BỘ SƯU TẬP #03',
      category: 'BỘ SƯU TẬP TỐI GIẢN',
      title: 'Len Dệt Kim Dáng Rộng Thanh Lịch',
      img: 'assets/products/coat_1_cashmere_sweater.jpg',
      thumbs: ['assets/products/coat_1_cashmere_sweater.jpg', 'assets/products/coat_3_cashmere_trench.jpg', 'assets/products/coat_4_double_faced_wool.jpg'],
      concept: 'Biểu tượng của phong cách sang trọng thầm lặng. Những chiếc áo len dệt kim sợi len cừu Merino chải kỹ mang phom dáng thả lỏng tinh tế, đem lại cảm giác ấm áp, thư thái và đẳng cấp vượt thời gian không cần phô trương.',
      tailoring: 'Dệt kim nguyên khối liền mạch',
      fabric: 'Len Lông Cừu Merino Siêu Mịn & Cashmere Pha Lụa',
      palette: 'Yến Mạch Ấm, Cát Tự Nhiên & Trắng Ngọc Trai',
      origin: 'Xưởng Dệt Biella, Ý',
      stylist: 'Phối cùng quần âu ống rộng lụa tơ tằm hoặc chân váy xếp ly ngang gối, kết hợp bốt da lộn cổ thấp cho những buổi gặp gỡ trà chiều hoặc kỳ nghỉ dưỡng cuối tuần.',
      shopLink: 'index.html?search=Len#catalog'
    },
    {
      id: 4,
      tag: 'BỘ SƯU TẬP #04',
      category: 'PHỤ KIỆN DA XA XỈ',
      title: 'Đồ Da Di Sản Chế Tác Thủ Công',
      img: 'assets/products/bag_1_heritage_tan_handbag.jpg',
      thumbs: ['assets/products/bag_1_heritage_tan_handbag.jpg', 'assets/products/bag_2_ostrich_tote.jpg', 'assets/products/bag_3_mini_flap_crossbody.jpg'],
      concept: 'Bộ sưu tập đồ da thủ công trường tồn với thời gian. Sử dụng dòng da bò nguyên tấm thuộc thảo mộc từ vùng Florence, kết hợp các chi tiết kim loại đúc đặc mạ vàng 18K bền màu vĩnh cửu.',
      tailoring: 'Khâu tay thủ công mũi yên ngựa truyền thống',
      fabric: 'Da Bò Nguyên Tấm Thuộc Thảo Mộc Tuscany',
      palette: 'Nâu Caramel Cognac & Khóa Mạ Vàng 18K',
      origin: 'Xưởng Chế Tác Thủ Công Florence, Ý',
      stylist: 'Điểm nhấn hoàn hảo cho cả trang phục công sở hiện đại lẫn phong cách dạo phố cuối tuần thanh lịch. Dễ dàng phối cùng áo măng tô dạ dáng dài.',
      shopLink: 'index.html?search=Túi#catalog'
    },
    {
      id: 5,
      tag: 'BỘ SƯU TẬP #05',
      category: 'THỜI TRANG NỮ MAY ĐO QUYỀN LỰC',
      title: 'Blazer & Vest Nữ Quyền Lực Hiện Đại',
      img: 'assets/products/vest_2_black_blazer.jpg',
      thumbs: ['assets/products/vest_2_black_blazer.jpg', 'assets/products/vest_4_wool_blazer.jpg', 'assets/products/vest_5_ivory_satin.jpg'],
      concept: 'Thiết kế bộ vest nữ tôn vinh khí chất và tầm vóc của các nữ lãnh đạo kiệt xuất. Đường vai sắc gọn kết hợp đường eo chiết lượn sóng tạo nên sự quyền lực tối thượng nhưng vẫn đầy nét mềm mại, quyến rũ.',
      tailoring: 'Cắt May Đo Riêng Chuẩn Phom Savile Row',
      fabric: 'Len Wool Crepe Ý & Lót Lụa Habotai',
      palette: 'Than Đá Cổ Điển & Trắng Ngà Tinh Khôi',
      origin: 'Cảm Hứng Savile Row, Luân Đôn',
      stylist: 'Kết hợp cùng áo ren tơ tằm cổ chữ V bên trong, giày cao gót mũi nhọn da bóng và đồng hồ mặt số vàng khối cho thần thái tự tin.',
      shopLink: 'index.html?search=Vest#catalog'
    },
    {
      id: 6,
      tag: 'BỘ SƯU TẬP #06',
      category: 'BỘ SƯU TẬP QUÝ ÔNG THƯỢNG LƯU',
      title: 'Suit May Đo Xanh Đêm Đẳng Cấp',
      img: 'assets/products/vest_6_navy_pinstripe.jpg',
      thumbs: ['assets/products/vest_6_navy_pinstripe.jpg', 'assets/products/vest_3_velvet_tuxedo.jpg', 'assets/products/vest_7_burgundy_tuxedo.jpg'],
      concept: 'Đỉnh cao của phong độ quý ông thượng lưu. Màu xanh đêm huyền bí dưới ánh đèn tiệc sang trọng, sử dụng vải dệt từ len cừu Úc nguyên lông cao cấp cho bề mặt óng ả và độ rủ hoàn mỹ.',
      tailoring: 'May Đo Độc Bản Chuẩn Phom Napoli',
      fabric: 'Len Lông Cừu Úc Thượng Hạng Super 160s',
      palette: 'Xanh Đêm Thẩm Thấu & Khuy Vỏ Trai Tự Nhiên',
      origin: 'Xưởng May Napoli, Ý',
      stylist: 'Đi kèm nơ dạ tiệc lụa Satin hoặc cà vạt lụa họa tiết chìm, khăn cài túi ngực lụa trắng và đồng hồ dây da cá sấu.',
      shopLink: 'index.html?search=Suit#catalog'
    }
  ];

  let currentLookbookIndex = 0;
  const lookbookModal = document.getElementById('lookbook-modal');
  const closeLookbookBtn = document.getElementById('close-lookbook-modal');

  window.openLookbookModal = function(id) {
    if (!lookbookModal) return;
    const index = lookbookData.findIndex(item => item.id == id);
    if (index === -1) return;
    currentLookbookIndex = index;
    renderLookbookDetail(lookbookData[index]);
    lookbookModal.classList.add('active');
    document.body.style.overflow = 'hidden';
  };

  window.closeLookbookModal = function() {
    if (!lookbookModal) return;
    lookbookModal.classList.remove('active');
    document.body.style.overflow = '';
  };

  function renderLookbookDetail(data) {
    const imgElem = document.getElementById('lookbook-modal-img');
    const tagElem = document.getElementById('lookbook-modal-tag');
    const catElem = document.getElementById('lookbook-modal-category');
    const titleElem = document.getElementById('lookbook-modal-title');
    const conceptElem = document.getElementById('lookbook-modal-concept');
    const tailoringElem = document.getElementById('lookbook-modal-tailoring');
    const fabricElem = document.getElementById('lookbook-modal-fabric');
    const paletteElem = document.getElementById('lookbook-modal-palette');
    const originElem = document.getElementById('lookbook-modal-origin');
    const stylistElem = document.getElementById('lookbook-modal-stylist');
    const thumbsContainer = document.getElementById('lookbook-modal-thumbs');
    const shopBtn = document.getElementById('lookbook-shop-collection-btn');
    const counterElem = document.getElementById('lookbook-counter-indicator');

    if (imgElem) imgElem.src = data.img;
    if (tagElem) tagElem.textContent = data.tag;
    if (catElem) catElem.textContent = data.category;
    if (titleElem) titleElem.textContent = data.title;
    if (conceptElem) conceptElem.textContent = data.concept;
    if (tailoringElem) tailoringElem.textContent = data.tailoring;
    if (fabricElem) fabricElem.textContent = data.fabric;
    if (paletteElem) paletteElem.textContent = data.palette;
    if (originElem) originElem.textContent = data.origin;
    if (stylistElem) stylistElem.textContent = data.stylist;
    if (counterElem) counterElem.textContent = `0${data.id} / 0${lookbookData.length}`;
    if (shopBtn) shopBtn.href = data.shopLink || 'index.html#catalog';

    if (thumbsContainer) {
      thumbsContainer.innerHTML = '';
      data.thumbs.forEach((thumbSrc, idx) => {
        const thumbImg = document.createElement('img');
        thumbImg.src = thumbSrc;
        thumbImg.className = 'lookbook-thumb-img' + (idx === 0 ? ' active' : '');
        thumbImg.alt = `${data.title} góc ${idx + 1}`;
        thumbImg.addEventListener('click', () => {
          if (imgElem) imgElem.src = thumbSrc;
          thumbsContainer.querySelectorAll('.lookbook-thumb-img').forEach(t => t.classList.remove('active'));
          thumbImg.classList.add('active');
        });
        thumbsContainer.appendChild(thumbImg);
      });
    }
  }

  // Bind Lookbook event listeners on collections.html
  if (lookbookModal) {
    if (closeLookbookBtn) {
      closeLookbookBtn.addEventListener('click', window.closeLookbookModal);
    }

    lookbookModal.addEventListener('click', (e) => {
      if (e.target === lookbookModal) {
        window.closeLookbookModal();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (!lookbookModal.classList.contains('active')) return;
      if (e.key === 'Escape') {
        window.closeLookbookModal();
      } else if (e.key === 'ArrowLeft') {
        currentLookbookIndex = (currentLookbookIndex - 1 + lookbookData.length) % lookbookData.length;
        renderLookbookDetail(lookbookData[currentLookbookIndex]);
      } else if (e.key === 'ArrowRight') {
        currentLookbookIndex = (currentLookbookIndex + 1) % lookbookData.length;
        renderLookbookDetail(lookbookData[currentLookbookIndex]);
      }
    });

    const prevBtn = document.getElementById('lookbook-prev-btn');
    const nextBtn = document.getElementById('lookbook-next-btn');

    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        currentLookbookIndex = (currentLookbookIndex - 1 + lookbookData.length) % lookbookData.length;
        renderLookbookDetail(lookbookData[currentLookbookIndex]);
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        currentLookbookIndex = (currentLookbookIndex + 1) % lookbookData.length;
        renderLookbookDetail(lookbookData[currentLookbookIndex]);
      });
    }

    // Attach click listeners to .btn-explore-lookbook and lookbook cards
    document.querySelectorAll('.btn-explore-lookbook').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const id = btn.getAttribute('data-lookbook-id') || 1;
        window.openLookbookModal(id);
      });
    });

    document.querySelectorAll('.lookbook-card').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('a, button')) return;
        const id = card.getAttribute('data-lookbook-id') || 1;
        window.openLookbookModal(id);
      });
    });
  }

  // 5. Color Picker Filter Dots Selection
  const colorDots = document.querySelectorAll('.color-dot');
  colorDots.forEach(dot => {
    dot.addEventListener('click', () => {
      colorDots.forEach(d => d.classList.remove('selected'));
      dot.classList.add('selected');
    });
  });

  // 6. Size Filter Buttons Selection
  const sizeBtns = document.querySelectorAll('.size-btn');
  sizeBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      sizeBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  // 8. Footer Accordion Mobile Toggle
  const collapsibleFooters = document.querySelectorAll('.collapsible-footer');
  collapsibleFooters.forEach(col => {
    const header = col.querySelector('.accordion-header');
    if (header) {
      header.addEventListener('click', () => {
        if (window.innerWidth <= 768) {
          col.classList.toggle('open');
        }
      });
    }
  });

  // 9. Smooth Scroll for Anchor Links
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
      const targetId = this.getAttribute('href');
      if (targetId && targetId !== '#') {
        const targetElement = document.querySelector(targetId);
        if (targetElement) {
          e.preventDefault();
          targetElement.scrollIntoView({
            behavior: 'smooth'
          });
        }
      }
    });
  });

  // 10. PRODUCT DETAIL & REVIEWS MODAL LOGIC (HƯỚNG THỰC TẾ)
  const productModal = document.getElementById('product-detail-modal');
  const closeProductModalBtn = document.getElementById('close-product-modal');
  
  const modalMainImg = document.getElementById('modal-main-img');
  const modalCategory = document.getElementById('modal-category');
  const modalTitle = document.getElementById('modal-title');
  const modalPrice = document.getElementById('modal-price');
  const modalTag = document.getElementById('modal-product-tag');

  const modalTabBtns = document.querySelectorAll('.modal-tab-btn');
  const modalTabContents = document.querySelectorAll('.modal-tab-content');

  // Quantity Picker logic
  const qtyInput = document.getElementById('qty-input');
  const qtyMinus = document.getElementById('qty-minus');
  const qtyPlus = document.getElementById('qty-plus');

  if (qtyMinus && qtyPlus && qtyInput) {
    qtyMinus.addEventListener('click', () => {
      let val = parseInt(qtyInput.value, 10) || 1;
      if (val > 1) qtyInput.value = val - 1;
    });

    qtyPlus.addEventListener('click', () => {
      let val = parseInt(qtyInput.value, 10) || 1;
      if (val < Number(qtyInput.max)) qtyInput.value = val + 1;
    });
  }

  let modalRequestVersion = 0;
  let selectedProductVariant = null;
  const variantSizes = document.querySelector('.modal-size-btns');
  const variantColors = document.querySelector('.modal-color-dots');
  const gallery = document.querySelector('.modal-thumbnails');
  const modalSelectedSizeText = document.getElementById('modal-selected-size');
  const modalSelectedColorText = document.getElementById('modal-selected-color');
  const modalBtnAddCart = document.getElementById('modal-btn-add-cart');
  const variantStatus = document.getElementById('modal-variant-status');

  function renderProductSelection(product) {
    const images = product.images.filter(image => image.image_url);
    const variants = product.variants.filter(variant => variant.stock_quantity > 0);
    const colors = [...new Set(variants.map(variant => variant.color))];
    const preferred = variants.find(variant => variant.size === catalogFilters.size &&
      (!catalogFilters.color || variant.color.toLowerCase().includes(catalogFilters.color.toLowerCase())));
    const initial = preferred || variants[0];
    const cover = images[0]?.image_url || '';
    const displayImage = src => {
      modalMainImg.hidden = !src;
      if (src) modalMainImg.src = src;
      else modalMainImg.removeAttribute('src');
      gallery.querySelectorAll('img').forEach(thumb => thumb.classList.toggle('active', thumb.getAttribute('src') === src));
    };
    gallery.replaceChildren(...images.map((image, index) => {
      const thumb = document.createElement('button');
      thumb.type = 'button';
      thumb.className = 'product-gallery-thumb';
      thumb.setAttribute('aria-label', 'Xem ảnh ' + (index + 1));
      const preview = document.createElement('img');
      preview.className = 'modal-thumb';
      preview.src = image.image_url;
      preview.alt = '';
      thumb.append(preview);
      thumb.onclick = () => displayImage(image.image_url);
      return thumb;
    }));
    const options = (container, values, selected, action) => {
      container.replaceChildren(...values.map(value => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'size-btn' + (value === selected ? ' active' : '');
        button.setAttribute('aria-pressed', String(value === selected));
        button.textContent = value === 'FreeSize' ? 'Một cỡ' : value;
        button.dataset.value = value;
        button.onclick = () => action(value);
        return button;
      }));
    };
    const select = (color, size) => {
      const available = variants.filter(variant => variant.color === color);
      const variant = available.find(entry => entry.size === size) || available[0];
      if (!variant) return;
      const image = images.find(entry => Number(entry.variant_id) === Number(variant.id))
        || images.find(entry => entry.color && entry.color === color);
      selectedProductVariant = { ...variant, image: image?.image_url || cover };
      options(variantColors, colors, color, next => select(next, variant.size));
      options(variantSizes, [...new Set(available.map(entry => entry.size))], variant.size, next => select(color, next));
      modalSelectedColorText.textContent = color;
      modalSelectedSizeText.textContent = variant.size === 'FreeSize' ? 'Một cỡ' : variant.size;
      window.activeModalProductPrice = Number(variant.variant_price ?? product.base_price);
      modalPrice.textContent = window.activeModalProductPrice.toLocaleString('vi-VN') + ' ₫';
      qtyInput.max = Math.min(10, variant.stock_quantity);
      qtyInput.value = Math.min(Number(qtyInput.value) || 1, Number(qtyInput.max));
      displayImage(selectedProductVariant.image);
    };
    displayImage(cover);
    if (initial) select(initial.color, initial.size);
    modalBtnAddCart.disabled = !initial;
    variantStatus.textContent = initial ? '' : 'Sản phẩm hiện hết hàng.';
  }

  // Open Modal function
  const openProductModal = (card, focusTab = 'tab-reviews') => {
    if (!productModal) return;

    const productId = Number(card.dataset.id);
    const requestVersion = ++modalRequestVersion;
    const title = card.getAttribute('data-title') || 'Sản phẩm Haute Couture';
    const category = card.getAttribute('data-category') || 'Thời trang cao cấp';
    const price = card.getAttribute('data-price') || '12.500.000 ₫';
    const rawPrice = card.getAttribute('data-price-raw') || 12500000;
    const img = card.dataset.img || '';
    const desc = card.getAttribute('data-desc') || 'Sản phẩm thuộc bộ sưu tập Haute Couture độc quyền từ thương hiệu AURALIÈ.';

    window.activeModalProductId = null;
    window.activeModalProductPrice = Number(rawPrice);
    window.activeModalProductName = title;
    window.activeModalProductCategory = category;
    window.activeModalProductCatSlug = card.getAttribute('data-cat') || '';

    // Cập nhật các nút Size trong Modal theo đúng danh mục mặt hàng (Không dùng chung size quần áo)
    selectedProductVariant = null;
    modalBtnAddCart.disabled = true;
    variantStatus.textContent = 'Đang tải biến thể sản phẩm…';
    variantColors.replaceChildren();
    variantSizes.replaceChildren();
    gallery.replaceChildren();
    modalSelectedColorText.textContent = '—';
    modalSelectedSizeText.textContent = '—';
    qtyInput.value = 1;

    if (modalTitle) modalTitle.textContent = title;
    if (modalCategory) modalCategory.textContent = category;
    if (modalPrice) modalPrice.textContent = price;
    modalMainImg.hidden = !img;
    if (img) modalMainImg.src = img;
    else modalMainImg.removeAttribute('src');
    if (modalTag) {
      modalTag.textContent = card.dataset.tag || '';
      modalTag.hidden = !card.dataset.tag;
    }
    
    const modalDescElem = document.getElementById('modal-desc');
    if (modalDescElem) modalDescElem.textContent = desc;

    renderReviewSummary([]);
    document.getElementById('reviews-list').textContent = '';
    document.getElementById('write-review-form').classList.add('hidden');

    // Dynamic Secondary Attributes (Thuộc tính phụ sản phẩm)
    const catLower = category.toLowerCase();
    let defaultMaterial = '100% Cashmere Lụa Ý';
    let defaultFit = 'European Tailored Fit';
    let defaultLining = 'Lụa Cupro Thượng Hạng';
    let defaultOrigin = 'Atelier AURALIÈ Đồng Khởi';
    let defaultSku = 'AUR-2026-VIP';

    if (catLower.includes('đầm') || catLower.includes('váy')) {
      defaultMaterial = '100% Lụa Tơ Tằm Bảo Lộc';
      defaultFit = 'Slim Evening Gown Cut';
      defaultLining = 'Lụa Chiffon Mềm Mại';
      defaultOrigin = 'Atelier AURALIÈ Haute Couture';
      defaultSku = 'AUR-2026-GOWN';
    } else if (catLower.includes('khoác') || catLower.includes('len')) {
      defaultMaterial = 'Len Cashmere Thượng Hải 100%';
      defaultFit = 'Oversized Winter Capsule';
      defaultLining = 'Lớp Lót Dạ Hai Mặt';
      defaultOrigin = 'Atelier AURALIÈ Winter Craft';
      defaultSku = 'AUR-2026-COAT';
    } else if (catLower.includes('túi')) {
      defaultMaterial = 'Da Bò Thuộc Nâu / Da Đà Điểu';
      defaultFit = 'Structured Luxury Handbag';
      defaultLining = 'Da Cừu Nappa Siêu Mịn';
      defaultOrigin = 'Chế Tác Thủ Công Tiêu Chuẩn Ý';
      defaultSku = 'AUR-2026-BAG';
    } else if (catLower.includes('giày') || catLower.includes('phụ kiện')) {
      defaultMaterial = 'Da Bê Ý / Kim Loại Mạ Vàng 18K';
      defaultFit = 'Ergonomic Luxury Craft';
      defaultLining = 'Lót Đệm Da Bò Êm Ái';
      defaultOrigin = 'Atelier AURALIÈ Accessories';
      defaultSku = 'AUR-2026-ACC';
    }

    const material = card.getAttribute('data-material') || defaultMaterial;
    const fit = card.getAttribute('data-fit') || defaultFit;
    const lining = card.getAttribute('data-lining') || defaultLining;
    const hardware = card.dataset.hardware || '';
    const origin = card.getAttribute('data-origin') || defaultOrigin;
    const sku = card.getAttribute('data-sku') || (defaultSku + '-' + Math.floor(10 + Math.random() * 89));

    // Update main modal specs grid
    const attrMaterial = document.getElementById('attr-material');
    const attrFit = document.getElementById('attr-fit');
    const attrLining = document.getElementById('attr-lining');
    const attrHardware = document.getElementById('attr-hardware');
    const attrOrigin = document.getElementById('attr-origin');
    const attrSku = document.getElementById('attr-sku');

    if (attrMaterial) attrMaterial.textContent = material;
    if (attrFit) attrFit.textContent = fit;
    if (attrLining) attrLining.textContent = lining;
    if (attrHardware) {
      attrHardware.textContent = hardware;
      attrHardware.closest('.attr-item').hidden = !hardware;
    }
    if (attrOrigin) attrOrigin.textContent = origin;
    if (attrSku) attrSku.textContent = sku;

    // Update tab-details table
    const tabAttrMaterial = document.getElementById('tab-attr-material');
    const tabAttrFit = document.getElementById('tab-attr-fit');
    const tabAttrLining = document.getElementById('tab-attr-lining');
    const tabAttrHardware = document.getElementById('tab-attr-hardware');
    const tabAttrOrigin = document.getElementById('tab-attr-origin');
    const tabAttrSku = document.getElementById('tab-attr-sku');

    if (tabAttrMaterial) tabAttrMaterial.textContent = material;
    if (tabAttrFit) tabAttrFit.textContent = fit;
    if (tabAttrLining) tabAttrLining.textContent = lining;
    if (tabAttrHardware) {
      tabAttrHardware.textContent = hardware;
      tabAttrHardware.closest('tr').hidden = !hardware;
    }
    if (tabAttrOrigin) tabAttrOrigin.textContent = origin;
    if (tabAttrSku) tabAttrSku.textContent = sku;

    // Switch focus tab if specified
    switchModalTab(focusTab);

    productModal.classList.add('active');
    productModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    void (async () => {
      try {
        let id = productId;
        if (!Number.isInteger(id) || id < 1) {
          const matches = await Commerce.request(`/api/v1/products?search=${encodeURIComponent(title)}`);
          id = matches.find(item => item.name === title)?.id;
        }
        if (!id) throw new Error('Sản phẩm này hiện không có trong danh mục.');
        const product = await Commerce.request(`/api/v1/products/${id}`);
        if (requestVersion !== modalRequestVersion) return;
        window.activeModalProductId = product.id;
        window.activeModalProductName = product.name;
        window.activeModalProductCatSlug = product.category_slug;
        modalTitle.textContent = product.name;
        modalCategory.textContent = product.category_name || category;
        modalMainImg.alt = product.name;
        renderProductSelection(product);
        productModal.dataset.productId = product.id;
        window.updateModalWishlistButtonState?.(product.id);
        window.fetchProductReviews(product.id);
      } catch (error) {
        if (requestVersion === modalRequestVersion) variantStatus.textContent = error.message;
      }
    })();
  };

  const closeProductModal = () => {
    if (!productModal) return;
    modalRequestVersion++;
    window.activeModalProductId = null;
    productModal.classList.remove('active');
    productModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  };

  // Tab switching helper
  const switchModalTab = (targetTabId) => {
    modalTabBtns.forEach(btn => {
      if (btn.getAttribute('data-tab') === targetTabId) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    modalTabContents.forEach(content => {
      if (content.id === targetTabId) {
        content.classList.add('active');
      } else {
        content.classList.remove('active');
      }
    });
  };

  // Review Filter Pills inside Modal (Tất cả, 5 Sao, 4 Sao,...)
  let activeReviewFilter = 'all';
  const reviewPills = document.querySelectorAll('.review-pill');
  if (reviewPills.length > 0) {
    reviewPills.forEach(pill => {
      pill.addEventListener('click', () => {
        reviewPills.forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        activeReviewFilter = pill.dataset.reviewFilter || 'all';
        if (window.activeModalProductId) {
          window.fetchProductReviews(window.activeModalProductId, 1, activeReviewFilter);
        }
      });
    });
  }

  // Event Listeners for Product Cards and Stars
  document.querySelectorAll('.product-clickable').forEach(card => {
    card.addEventListener('click', (e) => {
      // Check if user clicked add-to-cart button directly inside card
      if (e.target.closest('.btn-add-cart')) return;

      // If clicked star rating badge specifically
      if (e.target.closest('.open-reviews-btn')) {
        openProductModal(card, 'tab-reviews');
      } else {
        openProductModal(card, 'tab-reviews');
      }
    });
  });

  if (closeProductModalBtn) {
    closeProductModalBtn.addEventListener('click', closeProductModal);
  }

  if (productModal) {
    productModal.addEventListener('click', (e) => {
      if (e.target === productModal) closeProductModal();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (sizeGuideModal && sizeGuideModal.classList.contains('active')) {
          closeSizeGuideModal();
          return;
        }
        if (productModal && productModal.classList.contains('active')) {
          closeProductModal();
        }
      }
    });
  }

  // Modal Header Tabs Clicking
  modalTabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.getAttribute('data-tab');
      switchModalTab(targetTab);
    });
  });

  // Modal Rating Header Trigger Scroll / Focus to Reviews
  const ratingScrollTrigger = document.getElementById('modal-rating-scroll-trigger');
  if (ratingScrollTrigger) {
    ratingScrollTrigger.addEventListener('click', () => {
      switchModalTab('tab-reviews');
    });
  }

  // Color Swatch Selection inside Modal (Đổi ảnh theo màu sắc tương ứng)
  const sizeGuideModal = document.getElementById('size-guide-modal');
  const openSizeGuideBtn = document.getElementById('open-size-guide-btn');
  const closeSizeGuideModalBtn = document.getElementById('close-size-guide-modal');
  const btnCloseSizeGuide = document.getElementById('btn-close-size-guide');

  // Hàm chuyển Tab Bảng Size tự động dựa theo Danh mục sản phẩm đang xem
  const switchSizeGuideTabByCategory = (categoryStr) => {
    const cat = (categoryStr || '').toLowerCase();
    let targetTabId = 'tab-size-vest';
    let subtitleText = 'Tiêu chuẩn may đo phom dáng Châu Âu - Dành cho Áo Vest & Blazer';

    if (cat.includes('túi') || cat.includes('bag')) {
      targetTabId = 'tab-size-bags';
      subtitleText = 'Quy chuẩn kích thước & sức chứa túi xách da thủ công AURALIÈ (Không dùng size quần áo)';
    } else if (cat.includes('giày') || cat.includes('phụ kiện') || cat.includes('shoe')) {
      targetTabId = 'tab-size-shoes';
      subtitleText = 'Bảng quy đổi kích cỡ Giày da, Giày cao gót & Thắt lưng chuẩn Quốc tế (Không dùng size quần áo)';
    } else if (cat.includes('đầm') || cat.includes('váy') || cat.includes('gown')) {
      targetTabId = 'tab-size-gown';
      subtitleText = 'Tiêu chuẩn số đo 3 vòng & chiều dài đầm dạ hội AURALIÈ Haute Couture';
    } else if (cat.includes('khoác') || cat.includes('len') || cat.includes('coat')) {
      targetTabId = 'tab-size-coat';
      subtitleText = 'Bảng size Áo khoác & Măng tô may đo - Có tính dung sai mặc lót Thu Đông';
    } else {
      targetTabId = 'tab-size-vest';
      subtitleText = 'Tiêu chuẩn may đo phom dáng Châu Âu - Dành cho Áo Vest & Blazer';
    }

    const tabs = document.querySelectorAll('.size-nav-tab');
    const panes = document.querySelectorAll('.size-guide-tab-content');

    tabs.forEach(t => {
      const isTarget = t.getAttribute('data-tab') === targetTabId;
      t.classList.toggle('active', isTarget);
      if (isTarget) {
        try { t.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }); } catch(e) {}
      }
    });

    panes.forEach(pane => {
      pane.classList.toggle('active', pane.id === targetTabId);
    });

    const subtitleEl = document.querySelector('.size-guide-subtitle');
    if (subtitleEl) subtitleEl.textContent = subtitleText;
  };

  const openSizeGuideModal = () => {
    if (!sizeGuideModal) return;
    const currentCat = window.activeModalProductCategory || window.activeModalProductCatSlug || '';
    switchSizeGuideTabByCategory(currentCat);
    sizeGuideModal.classList.add('active');
    sizeGuideModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  };

  const closeSizeGuideModal = () => {
    if (!sizeGuideModal) return;
    sizeGuideModal.classList.remove('active');
    sizeGuideModal.setAttribute('aria-hidden', 'true');
    // If productModal is still open, keep body overflow hidden; otherwise restore
    if (productModal && productModal.classList.contains('active')) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
  };

  window.openSizeGuideModal = openSizeGuideModal;
  window.closeSizeGuideModal = closeSizeGuideModal;
  window.switchSizeGuideTabByCategory = switchSizeGuideTabByCategory;

  if (openSizeGuideBtn) {
    openSizeGuideBtn.addEventListener('click', (e) => {
      e.preventDefault();
      openSizeGuideModal();
    });
  }

  if (closeSizeGuideModalBtn) {
    closeSizeGuideModalBtn.addEventListener('click', closeSizeGuideModal);
  }

  if (btnCloseSizeGuide) {
    btnCloseSizeGuide.addEventListener('click', closeSizeGuideModal);
  }

  if (sizeGuideModal) {
    sizeGuideModal.addEventListener('click', (e) => {
      if (e.target === sizeGuideModal) closeSizeGuideModal();
    });
  }

  // Size Guide Tab Switching (Hỗ trợ chuyển đổi mượt mà giữa các mặt hàng)
  const sizeNavTabs = document.querySelectorAll('.size-nav-tab');
  const sizeGuideContents = document.querySelectorAll('.size-guide-tab-content');
  sizeNavTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const targetId = tab.getAttribute('data-tab');
      sizeNavTabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      sizeGuideContents.forEach(pane => {
        if (pane.id === targetId) {
          pane.classList.add('active');
        } else {
          pane.classList.remove('active');
        }
      });

      // Cập nhật subtitle khi người dùng tự click tab
      const subtitleEl = document.querySelector('.size-guide-subtitle');
      if (subtitleEl) {
        if (targetId === 'tab-size-bags') {
          subtitleEl.textContent = 'Quy chuẩn kích thước & sức chứa túi xách da thủ công AURALIÈ (Không dùng size quần áo)';
        } else if (targetId === 'tab-size-shoes') {
          subtitleEl.textContent = 'Bảng quy đổi kích cỡ Giày da, Giày cao gót & Thắt lưng chuẩn Quốc tế (Không dùng size quần áo)';
        } else if (targetId === 'tab-size-gown') {
          subtitleEl.textContent = 'Tiêu chuẩn số đo 3 vòng & chiều dài đầm dạ hội AURALIÈ Haute Couture';
        } else if (targetId === 'tab-size-coat') {
          subtitleEl.textContent = 'Bảng size Áo khoác & Măng tô may đo - Có tính dung sai mặc lót Thu Đông';
        } else if (targetId === 'tab-size-vest') {
          subtitleEl.textContent = 'Tiêu chuẩn may đo phom dáng Châu Âu - Dành cho Áo Vest & Blazer';
        } else {
          subtitleEl.textContent = 'Công cụ tính toán size đề xuất thông minh dựa trên thông số cơ thể';
        }
      }
    });
  });

  // Size Calculator Logic
  const calcHeightInput = document.getElementById('calc-height');
  const calcWeightInput = document.getElementById('calc-weight');
  const calcGenderSelect = document.getElementById('calc-gender');
  const btnCalculateSize = document.getElementById('btn-calculate-size');
  const calcResultBox = document.getElementById('calc-result-box');
  const calcSizeOutput = document.getElementById('calc-size-output');
  const calcDescOutput = document.getElementById('calc-desc-output');
  const btnApplySizeToProduct = document.getElementById('btn-apply-size-to-product');

  if (btnCalculateSize) {
    btnCalculateSize.addEventListener('click', () => {
      const h = parseFloat(calcHeightInput ? calcHeightInput.value : 0);
      const w = parseFloat(calcWeightInput ? calcWeightInput.value : 0);
      const gender = calcGenderSelect ? calcGenderSelect.value : 'men';

      if (!h || !w || h < 100 || w < 25) {
        if (calcResultBox) {
          calcResultBox.style.display = 'flex';
          if (calcSizeOutput) calcSizeOutput.textContent = 'M';
          if (calcDescOutput) calcDescOutput.textContent = 'Vui lòng nhập chiều cao (cm) và cân nặng (kg) hợp lệ để hệ thống tính toán chính xác nhất.';
        }
        return;
      }

      let recSize = 'M';
      let confidence = 96;

      if (gender === 'men') {
        if (w < 55 || h < 165) recSize = 'S';
        else if (w <= 68 && h <= 175) recSize = 'M';
        else if (w <= 78 && h <= 182) recSize = 'L';
        else if (w <= 88 || h <= 188) recSize = 'XL';
        else recSize = 'XXL';
      } else {
        if (w < 48 || h < 158) recSize = 'S';
        else if (w <= 56 && h <= 165) recSize = 'M';
        else if (w <= 64 && h <= 172) recSize = 'L';
        else recSize = 'XL';
      }

      if (calcResultBox && calcSizeOutput && calcDescOutput) {
        calcSizeOutput.textContent = recSize;
        calcDescOutput.textContent = `Gợi ý kích cỡ dựa trên chỉ số ${h}cm - ${w}kg (${confidence}% khách hàng có tỉ lệ tương tự chọn size này).`;
        calcResultBox.style.display = 'flex';
      }
    });
  }

  // Apply calculated size directly to product modal
  if (btnApplySizeToProduct) {
    btnApplySizeToProduct.addEventListener('click', () => {
      const selectedSize = calcSizeOutput ? calcSizeOutput.textContent.trim() : 'M';
      [...variantSizes.querySelectorAll('button')].find(btn => btn.dataset.value.toUpperCase() === selectedSize.toUpperCase())?.click();
      closeSizeGuideModal();
    });
  }

  // Modal Add to Cart Action (Lưu sản phẩm đã chọn vào Giỏ Hàng)
  if (modalBtnAddCart) {
    modalBtnAddCart.addEventListener('click', () => {
      if (!selectedProductVariant || !window.activeModalProductId) return;
      const { id: variantId, size, color, image } = selectedProductVariant;
      const qty = parseInt(qtyInput ? qtyInput.value : 1, 10) || 1;

      window.addToCart({
        id: window.activeModalProductId,
        variantId,
        name: modalTitle ? modalTitle.textContent.trim() : 'Sản phẩm Haute Couture',
        category: modalCategory ? modalCategory.textContent.trim() : 'Haute Couture',
        price: window.activeModalProductPrice,
        img: image,
        size,
        color,
        qty
      });

    });
  }

  function renderReviewSummary(summaryInput, activeFilter = 'all') {
    const isArray = Array.isArray(summaryInput);
    const totalReviews = isArray ? summaryInput.length : Number(summaryInput?.totalReviews || 0);
    const hasReviews = totalReviews > 0;
    const header = document.getElementById('modal-rating-scroll-trigger');
    const summary = document.querySelector('.reviews-summary-card');
    const filters = document.querySelector('.reviews-filter-pills');
    header.hidden = summary.hidden = filters.hidden = !hasReviews;
    document.getElementById('modal-tab-count').textContent = totalReviews;
    if (!hasReviews) return;

    const counts = [0, 0, 0, 0, 0, 0];
    let average = '5.0';
    let withImageCount = 0;
    if (isArray) {
      for (const review of summaryInput) counts[Number(review.rating)]++;
      average = (summaryInput.reduce((sum, review) => sum + Number(review.rating), 0) / totalReviews).toFixed(1);
      withImageCount = summaryInput.filter(review => review.image_url).length;
    } else {
      for (let star = 1; star <= 5; star++) counts[star] = Number(summaryInput?.ratingCounts?.[star] || 0);
      average = Number(summaryInput?.averageRating ?? 5).toFixed(1);
      withImageCount = Number(summaryInput?.withImageCount || 0);
    }

    document.getElementById('modal-rating-val').textContent = average;
    document.getElementById('modal-review-count').textContent = `(${totalReviews} đánh giá)`;
    document.getElementById('review-score-big').textContent = average;
    summary.querySelector('.score-text').textContent = `Từ ${totalReviews} đánh giá`;
    for (const stars of [header.querySelector('.stars-stars'), summary.querySelector('.score-stars')]) {
      stars.innerHTML = Array.from({ length: 5 }, (_, index) =>
        `<i class="fa-${index < Math.round(Number(average)) ? 'solid' : 'regular'} fa-star" aria-hidden="true"></i>`).join('');
    }
    summary.querySelectorAll('.bar-row').forEach((row, index) => {
      const percent = Math.round(counts[5 - index] / totalReviews * 100) + '%';
      row.querySelector('.bar-fill').style.width = percent;
      row.lastElementChild.textContent = percent;
    });
    for (const pill of filters.querySelectorAll('[data-review-filter]')) {
      const filter = pill.dataset.reviewFilter;
      const label = filter === 'all' ? 'Tất cả' : filter === 'image' ? 'Có ảnh' : filter + ' sao';
      const count = filter === 'all' ? totalReviews : filter === 'image' ? withImageCount : counts[Number(filter)];
      pill.textContent = `${label} (${count})`;
      pill.classList.toggle('active', filter === activeFilter);
    }
  }

  window.fetchProductReviews = function(productId, page = 1, filter = 'all') {
    const reviewsList = document.getElementById('reviews-list');
    const paginationEl = document.getElementById('reviews-pagination');

    if (!reviewsList) return;
    activeReviewFilter = filter || 'all';
    const pageNum = Math.max(1, Number(page) || 1);
    reviewsList.innerHTML = `
      <div style="text-align: center; padding: 2.5rem 1rem; color: var(--accent-gold);">
        <i class="fa-solid fa-spinner fa-spin" style="font-size: 1.8rem; margin-bottom: 0.5rem;"></i>
        <p style="font-size: 0.85rem; color: var(--text-muted); font-family: var(--font-serif);">Đang truy vấn đánh giá khách hàng trực tiếp từ SQL Server...</p>
      </div>
    `;
    if (paginationEl) paginationEl.hidden = true;

    const params = new URLSearchParams({ page: String(pageNum), limit: '10' });
    if (activeReviewFilter === 'image') params.set('hasImage', '1');
    else if (['1', '2', '3', '4', '5'].includes(activeReviewFilter)) params.set('rating', activeReviewFilter);

    fetch(`/api/v1/products/${productId}/reviews?${params.toString()}`)
      .then(res => res.json())
      .then(data => {
        if (Number(window.activeModalProductId) !== Number(productId)) return;
        if (data.status === 'success') {
          const revs = data.reviews || [];
          renderReviewSummary(data.summary || revs, activeReviewFilter);

          if (revs.length === 0) {
            reviewsList.innerHTML = `
              <div style="text-align: center; padding: 2.5rem 1rem; color: var(--text-muted); background: #faf8f5; border-radius: 8px; border: 1px dashed var(--border-light);">
                <i class="fa-regular fa-comment-dots" style="font-size: 2.2rem; color: var(--accent-gold); margin-bottom: 0.5rem;"></i>
                <p style="font-size: 0.95rem; font-weight: 600; color: var(--primary-dark);">Chưa có đánh giá nào phù hợp trong CSDL</p>
                <p style="font-size: 0.82rem; color: #888;">Quý khách hãy là người đầu tiên chia sẻ cảm nhận trải nghiệm sản phẩm!</p>
              </div>
            `;
            window.Commerce?.renderPagination?.(paginationEl, null);
            return;
          }

          reviewsList.innerHTML = revs.map(r => {
            const initials = (r.user_name || 'KH').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
            let starsHTML = '';
            for (let i = 0; i < (r.rating || 5); i++) {
              starsHTML += '<i class="fa-solid fa-star"></i>';
            }
            const dateStr = r.created_at ? new Date(r.created_at).toLocaleDateString('vi-VN') : 'Gần đây';

            return `
              <div class="review-item" data-rating="${Number(r.rating)}" data-has-image="${Boolean(r.image_url)}" style="border-left: 3px solid var(--accent-gold); margin-bottom: 1rem; animation: fadeIn 0.4s ease;">
                <div class="review-user-header">
                  <div class="review-avatar gold-av">${initials}</div>
                  <div class="review-user-info">
                    <div class="review-user-name">${Commerce.escape(r.user_name)} <span class="verified-buyer"><i class="fa-solid fa-shield-check"></i> ${r.is_verified_buyer ? 'Đã xác thực mua hàng' : 'Khách hàng'}</span></div>
                    <div class="review-meta">${r.variant_info || 'Trang phục may đo Haute Couture'} | ${dateStr}</div>
                  </div>
                  <div class="review-stars-given">${starsHTML}</div>
                </div>
                <p class="review-text">${Commerce.escape(r.comment)}</p>
                <div class="review-actions">
                  <button class="btn-helpful" data-likes="${r.helpful_count || 0}" onclick="window.likeReview(${r.id}, this)"><i class="fa-regular fa-thumbs-up"></i> Hữu ích (${r.helpful_count || 0})</button>
                </div>
              </div>
            `;
          }).join('');

          window.Commerce?.renderPagination?.(paginationEl, data.pagination, nextPage => {
            window.fetchProductReviews(productId, nextPage, activeReviewFilter);
          }, 'đánh giá');
        }
      })
      .catch(err => {
        if (Number(window.activeModalProductId) !== Number(productId)) return;
        console.error('Lỗi tải đánh giá:', err);
        reviewsList.innerHTML = `<div style="text-align: center; color: red; padding: 1.5rem;">Lỗi tải đánh giá từ CSDL.</div>`;
        window.Commerce?.renderPagination?.(paginationEl, null);
      });
  };

  window.likeReview = async function(revId, btn) {
    if (!revId || btn.disabled) return;
    btn.disabled = true;
    try {
      await Commerce.request(`/api/v1/reviews/${revId}/like`, { method: 'POST' });
      const count = Number(btn.dataset.likes) + 1;
      btn.dataset.likes = count;
      btn.innerHTML = `<i class="fa-solid fa-thumbs-up" style="color:var(--accent-gold);"></i> Đã thích (${count})`;
    } catch (error) {
      btn.disabled = false;
      await Commerce.notify(error.message);
    }
  };

  // Toggle Write Review Form
  const toggleWriteReviewBtn = document.getElementById('toggle-write-review-btn');
  const writeReviewForm = document.getElementById('write-review-form');

  if (toggleWriteReviewBtn && writeReviewForm) {
    toggleWriteReviewBtn.addEventListener('click', async () => {
      let currentUser = null;
      try {
        currentUser = JSON.parse(sessionStorage.getItem('auralie_user') || 'null');
      } catch (e) { currentUser = null; }

      if (!currentUser || !sessionStorage.getItem('auralie_token')) {
        window.showLuxuryAlert({
          title: 'Yêu Cầu Đăng Nhập',
          message: 'Chưa đăng nhập quý khách chỉ có thể xem các đánh giá từ khách hàng khác. Vui lòng đăng nhập để gửi đánh giá sản phẩm.',
          type: 'warning',
          btnText: 'Đăng Nhập Ngay',
          onConfirm: () => { window.location.href = 'login.html'; }
        });
        return;
      }

      const prodId = window.activeModalProductId;
      if (!prodId) return;
      try {
        const checkData = await Commerce.request(`/api/v1/products/${prodId}/reviews/eligibility`);
        if (!checkData.eligible) {
          window.showLuxuryAlert({
            title: 'Chưa Thể Đánh Giá',
            message: 'Chỉ khách hàng <strong>đã mua sản phẩm này và đơn hàng đã hoàn tất (COMPLETED)</strong> mới được quyền gửi đánh giá.',
            type: 'warning',
            btnText: 'Đã Hiểu'
          });
          return;
        }
      } catch (err) {
        await Commerce.notify(err.message);
        return;
      }

      writeReviewForm.classList.toggle('hidden');
      if (!writeReviewForm.classList.contains('hidden')) {
        const nameInput = document.getElementById('review-user-name');
        if (nameInput) nameInput.value = currentUser.fullName || '';
        writeReviewForm.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
  }

  // Interactive Star Rating Selector in Review Form
  const starPicker = document.getElementById('form-star-picker');
  const starPickerLabel = document.getElementById('star-picker-label');
  let currentRatingScore = 5;

  if (starPicker) {
    const stars = starPicker.querySelectorAll('button');
    const ratingLabels = {
      1: '1/5 - Rất không hài lòng',
      2: '2/5 - Chưa hài lòng',
      3: '3/5 - Bình thường',
      4: '4/5 - Hài lòng',
      5: '5/5 - Tuyệt vời'
    };

    stars.forEach((star, idx) => {
      star.addEventListener('click', () => {
        currentRatingScore = idx + 1;
        stars.forEach((s, sIdx) => {
          s.classList.toggle('selected', sIdx <= idx);
          s.setAttribute('aria-pressed', String(sIdx === idx));
        });
        if (starPickerLabel) starPickerLabel.textContent = ratingLabels[currentRatingScore];
      });
    });
  }

  // Dynamic Review Form Submission (Lưu Trực Tiếp Vào SQL Server: POST /api/v1/reviews)
  if (writeReviewForm) {
    writeReviewForm.addEventListener('submit', (e) => {
      e.preventDefault();

      const userName = document.getElementById('review-user-name')?.value.trim();
      const userComment = document.getElementById('review-user-comment')?.value.trim();
      const prodId = window.activeModalProductId;
      if (!prodId) return;

      if (!userName || !userComment) return;

      const submitBtn = writeReviewForm.querySelector('button[type="submit"]');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang lưu vào CSDL...';
      }

      const variantStr = `Màu: ${modalSelectedColorText ? modalSelectedColorText.textContent : 'Đen'} | Size: ${modalSelectedSizeText ? modalSelectedSizeText.textContent : 'M'}`;

      fetch('/api/v1/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sessionStorage.getItem('auralie_token') },
        body: JSON.stringify({
          productId: prodId,
          rating: currentRatingScore,
          comment: userComment,
          variantInfo: variantStr
        })
      })
      .then(res => res.json())
      .then(result => {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = 'Gửi Đánh Giá Ngay <i class="fa-solid fa-paper-plane"></i>';
        }

        if (result.status === 'success') {
          writeReviewForm.reset();
          writeReviewForm.classList.add('hidden');
          window.showLuxuryAlert({
            title: 'Đánh Giá Đã Lưu CSDL',
            message: 'Cảm ơn Quý khách <strong>' + Commerce.escape(userName) + '</strong>! Đánh giá đã được xuất bản.',
            type: 'success',
            btnText: 'Hoàn Tất',
            autoCloseMs: 3000
          });
          // Refresh live reviews from database
          window.fetchProductReviews(prodId);
        } else {
          window.showLuxuryAlert({
            title: 'Lỗi Gửi Đánh Giá',
            message: result.message || 'Không thể lưu đánh giá vào CSDL.',
            type: 'warning',
            btnText: 'Đóng'
          });
        }
      })
      .catch(err => {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = 'Gửi Đánh Giá Ngay <i class="fa-solid fa-paper-plane"></i>';
        }
        window.showLuxuryAlert({
          title: 'Lỗi Kết Nối',
          message: 'Không thể kết nối đến máy chủ: ' + err.message,
          type: 'warning',
          btnText: 'Đóng'
        });
      });
    });
  }

  const wishlistBadgeSelector = 'a[href="wishlist.html"] :is(.badge-count, .dropdown-badge)';
  
  // Khởi tạo danh sách ID sản phẩm yêu thích từ LocalStorage
  const initialWishlistIds = JSON.parse(localStorage.getItem('auralie_wishlist_ids') || '[]');
  window.userWishlistProductIds = new Set(initialWishlistIds.map(Number));

  window.setWishlistBadge = count => {
    document.querySelectorAll(wishlistBadgeSelector).forEach(badge => { badge.textContent = count; });
    document.documentElement.classList.toggle('has-wishlist-count', Boolean(sessionStorage.getItem('auralie_token')) && count > 0);
  };

  if (initialWishlistIds.length > 0) {
    window.setWishlistBadge(initialWishlistIds.length);
  }

  // Kiểm tra sản phẩm đã nằm trong Wishlist chưa
  window.isProductInWishlist = (productId) => {
    const id = Number(productId);
    if (window.userWishlistProductIds && window.userWishlistProductIds.has(id)) {
      return true;
    }
    const cached = JSON.parse(localStorage.getItem('auralie_wishlist_ids') || '[]');
    return cached.map(Number).includes(id);
  };

  // Cập nhật giao diện trái tim trong Modal chi tiết sản phẩm (Đỏ lên khi đã yêu thích)
  window.updateModalWishlistButtonState = (productId) => {
    const modalWishlistButton = document.getElementById('modal-btn-wishlist');
    if (!modalWishlistButton) return;
    const isFav = window.isProductInWishlist(productId);
    const icon = modalWishlistButton.querySelector('i');

    if (isFav) {
      modalWishlistButton.classList.add('active', 'in-wishlist');
      modalWishlistButton.setAttribute('title', 'Bỏ khỏi danh sách yêu thích');
      if (icon) {
        icon.className = 'fa-solid fa-heart';
        icon.style.color = '#e53935';
      }
    } else {
      modalWishlistButton.classList.remove('active', 'in-wishlist');
      modalWishlistButton.setAttribute('title', 'Thêm vào danh sách yêu thích');
      if (icon) {
        icon.className = 'fa-regular fa-heart';
        icon.style.color = '';
      }
    }
  };

  window.loadWishlist = async (page = 1, extraParams = {}) => {
    try {
      const params = new URLSearchParams({ page: String(Math.max(1, Number(page) || 1)), limit: '10' });
      if (extraParams.category && extraParams.category !== 'all') params.set('category', extraParams.category);
      if (extraParams.sort) params.set('sort', extraParams.sort);

      const envelope = await window.Commerce.request(`/api/v1/wishlist?${params.toString()}`, { responseEnvelope: true });
      const list = Array.isArray(envelope?.data) ? envelope.data : [];
      const ids = Array.isArray(envelope?.allIds)
        ? envelope.allIds.map(Number)
        : list.map(i => Number(i.id || i.product_id));
      window.userWishlistProductIds = new Set(ids);
      localStorage.setItem('auralie_wishlist_ids', JSON.stringify(ids));
      window.setWishlistBadge(envelope?.totalAll ?? ids.length);
      window.lastWishlistPagination = envelope?.pagination || null;

      if (window.activeModalProductId) {
        window.updateModalWishlistButtonState(window.activeModalProductId);
      }
      return list;
    } catch (err) {
      const cached = JSON.parse(localStorage.getItem('auralie_wishlist_ids') || '[]');
      window.userWishlistProductIds = new Set(cached.map(Number));
      window.setWishlistBadge(cached.length);
      return [];
    }
  };

  document.querySelectorAll('a[href="cart.html"], a[href="wishlist.html"]').forEach(link => {
    link.addEventListener('click', event => {
      if (sessionStorage.getItem('auralie_token')) return;
      event.preventDefault();
      window.Commerce.redirectToLogin(link.getAttribute('href'));
    });
  });

  if (sessionStorage.getItem('auralie_token') && !document.getElementById('wishlist-items-container')
      && document.querySelector(wishlistBadgeSelector)) {
    window.loadWishlist().catch(() => {});
  }

  const modalWishlistButton = document.getElementById('modal-btn-wishlist');
  modalWishlistButton?.addEventListener('click', async () => {
    const productId = Number(window.activeModalProductId);
    if (!productId) return;

    const token = sessionStorage.getItem('auralie_token');
    const isFav = window.isProductInWishlist(productId);

    modalWishlistButton.disabled = true;
    try {
      if (isFav) {
        // Toggle OFF: Xóa khỏi danh sách yêu thích -> Trái tim trở lại viền xám
        if (token) {
          await fetch(`/api/v1/wishlist/${productId}`, {
            method: 'DELETE',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            }
          });
        }
        if (window.userWishlistProductIds) {
          window.userWishlistProductIds.delete(productId);
        }
        const cached = JSON.parse(localStorage.getItem('auralie_wishlist_ids') || '[]')
          .map(Number)
          .filter(id => id !== productId);
        localStorage.setItem('auralie_wishlist_ids', JSON.stringify(cached));
        window.setWishlistBadge(window.userWishlistProductIds ? window.userWishlistProductIds.size : cached.length);
        window.updateModalWishlistButtonState(productId);
        window.showLuxuryAlert({
          title: 'Danh sách yêu thích',
          message: 'Đã xóa sản phẩm khỏi danh sách yêu thích.',
          autoCloseMs: 2000
        });
      } else {
        // Toggle ON: Thêm vào danh sách yêu thích -> Trái tim ĐỎ LÊN
        if (token) {
          const response = await fetch('/api/v1/wishlist', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({ productId })
          });
          if (response.status === 401) {
            sessionStorage.removeItem('auralie_token');
            sessionStorage.removeItem('auralie_user');
            sessionStorage.setItem('commerce_return', 'index.html#catalog');
            location.href = 'login.html';
            return;
          }
          const result = await response.json();
          if (!response.ok) throw new Error(result.message);
        }
        if (!window.userWishlistProductIds) window.userWishlistProductIds = new Set();
        window.userWishlistProductIds.add(productId);
        const cached = [...new Set([...JSON.parse(localStorage.getItem('auralie_wishlist_ids') || '[]').map(Number), productId])];
        localStorage.setItem('auralie_wishlist_ids', JSON.stringify(cached));
        window.setWishlistBadge(window.userWishlistProductIds.size);
        window.updateModalWishlistButtonState(productId);
        window.showLuxuryAlert({
          title: 'Danh sách yêu thích',
          message: 'Đã thêm sản phẩm vào danh sách yêu thích thành công!',
          autoCloseMs: 2000
        });
      }

      if (token) {
        window.loadWishlist().catch(() => {});
      }
    } catch (error) {
      console.error('Lỗi thao tác wishlist:', error);
      window.showLuxuryAlert({
        title: 'Danh sách yêu thích',
        message: error.message || 'Không thể cập nhật danh sách yêu thích. Vui lòng thử lại.',
        type: 'warning'
      });
    } finally {
      modalWishlistButton.disabled = false;
    }
  });

  // 11. User Profile Dropdown Toggle & Dynamic Role-Based Status
  const userRole = sessionStorage.getItem('auralie_token') ? localStorage.getItem('userRole') : null;
  const userName = localStorage.getItem('userName') || 'Bà Nguyễn Thanh Vân';
  const userMenuTriggers = document.querySelectorAll('#user-menu-trigger, #user-dropdown-trigger, .desktop-user-btn');

  // Cập nhật thông tin Header Dropdown theo trạng thái đăng nhập
  document.querySelectorAll('.user-dropdown-menu').forEach(menu => {
    const avatarSmall = menu.querySelector('.user-avatar-small');
    const nameEl = menu.querySelector('.user-name');
    const rankEl = menu.querySelector('.user-rank');
    const vipProgress = menu.querySelector('.user-vip-progress');
    const linksList = menu.querySelector('.user-dropdown-links');

    if (!userRole) {
      // Khi CHƯA ĐĂNG NHẬP: hiển thị dạng Khách Quý & nút Đăng Nhập
      if (avatarSmall) avatarSmall.innerHTML = '<i class="fa-solid fa-user"></i>';
      if (nameEl) nameEl.textContent = 'Khách Quý AURALIÈ';
      if (rankEl) rankEl.innerHTML = '<span style="color:#888;">Chưa đăng nhập</span>';
      if (vipProgress) vipProgress.style.display = 'none';

      if (linksList) {
        linksList.innerHTML = `
          <li><a href="login.html" style="color: var(--accent-gold); font-weight: bold;"><i class="fa-solid fa-right-to-bracket"></i> Đăng Nhập / Đăng Ký</a></li>
          <li><a href="login.html"><i class="fa-solid fa-heart"></i> Danh Sách Yêu Thích</a></li>
          <li><a href="contact.html"><i class="fa-solid fa-gem"></i> Đặt Lịch VIP Concierge</a></li>
        `;
      }
      userMenuTriggers.forEach(t => t.setAttribute('href', 'login.html'));
    } else {
      // Khi ĐÃ ĐĂNG NHẬP: hiển thị thông tin thực tế
      const initials = userName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'TV';
      if (avatarSmall) avatarSmall.textContent = initials;
      if (nameEl) nameEl.textContent = userName;
      if (rankEl) rankEl.innerHTML = `<i class="fa-solid fa-crown"></i> ${userRole === 'ADMIN' ? 'QUẢN TRỊ VIÊN' : 'PLATINUM VIP'}`;
      if (vipProgress) vipProgress.style.display = 'block';

      // Xóa link admin cũ nếu có
      const oldAdminItem = linksList?.querySelector('a[href="admin.html"]')?.closest('li');
      if (oldAdminItem) oldAdminItem.remove();

      // Chỉ thêm link Bảng Quản Trị nếu role là ADMIN
      if (userRole === 'ADMIN' && linksList) {
        const logoutItem = linksList.querySelector('.logout-link')?.closest('li');
        const adminLi = document.createElement('li');
        adminLi.innerHTML = `<a href="admin.html" style="color: var(--accent-gold); font-weight: bold;"><i class="fa-solid fa-user-shield"></i> Bảng Quản Trị Admin</a>`;
        if (logoutItem) {
          linksList.insertBefore(adminLi, logoutItem);
        } else {
          linksList.appendChild(adminLi);
        }
      }
      userMenuTriggers.forEach(t => t.setAttribute('href', 'profile.html'));
    }
  });

  // Logout handler to clear userRole & reset cart reminder flag
  document.querySelectorAll('.logout-link').forEach(logoutBtn => {
    logoutBtn.addEventListener('click', (e) => {
      localStorage.removeItem('userRole');
      localStorage.removeItem('userName');
      localStorage.removeItem('userEmail');
      localStorage.removeItem('userId');
      localStorage.removeItem('auralie_ai_session_code');
      sessionStorage.removeItem('auralie_token');
      sessionStorage.removeItem('auralie_user');
      sessionStorage.removeItem('cartReminderShownAfterLogin');
    });
  });

  userMenuTriggers.forEach(trigger => {
    const dropdown = trigger.nextElementSibling || trigger.parentElement?.querySelector('.user-dropdown-menu');
    if (dropdown && dropdown.classList.contains('user-dropdown-menu')) {
      trigger.addEventListener('click', (e) => {
        if (window.innerWidth <= 1024) {
          e.preventDefault();
          dropdown.classList.toggle('active');
        }
      });
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.user-dropdown-wrapper') && !e.target.closest('.user-dropdown-container')) {
      document.querySelectorAll('.user-dropdown-menu').forEach(menu => menu.classList.remove('active'));
    }
  });

  // 13. Dynamic Voucher / Coupon Engine (Cart Checkout Page)
  const couponInput = document.getElementById('coupon-code-input');
  const applyCouponBtn = document.getElementById('apply-coupon-btn');

  if (applyCouponBtn && couponInput) {
    applyCouponBtn.addEventListener('click', async () => {
      const code = couponInput.value.trim().toUpperCase();
      if (window.Commerce && typeof window.Commerce.applyCoupon === 'function') {
        await window.Commerce.applyCoupon(couponInput.value);
        if (window.AuralieTracking && code) {
          window.AuralieTracking.track('coupon_apply', {
            properties: { coupon_code: code, discount_amount: Number(window.appliedCouponDiscount || 0), success: Boolean(window.appliedCouponDiscount) }
          });
        }
      } else {
        if (!code) {
          window.showLuxuryAlert({
            title: 'Lưu Ý',
            message: 'Vui lòng nhập mã ưu đãi VIP của quý khách!',
            type: 'warning'
          });
          return;
        }

        const cart = window.getCart();
        const subtotal = cart.reduce((sum, item) => sum + (Number(item.price) * (item.qty || 1)), 0);

        applyCouponBtn.disabled = true;
        applyCouponBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';

        fetch('/api/v1/coupons/apply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: code, orderAmount: subtotal })
        })
        .then(res => res.json())
        .then(resData => {
          applyCouponBtn.disabled = false;
          applyCouponBtn.innerHTML = 'Áp Dụng';

          if (resData.status === 'success' && resData.data) {
            window.appliedCouponDiscount = resData.data.discountAmount;
            window.appliedCouponCode = code;
            if (window.AuralieTracking) {
              window.AuralieTracking.track('coupon_apply', {
                properties: { coupon_code: code, discount_amount: Number(resData.data.discountAmount || 0), order_amount: subtotal, success: true }
              });
            }
            window.renderCartPage();
            window.showLuxuryAlert({
              title: 'Áp Dụng Mã Ưu Đãi Thành Công',
              message: `Mã <strong>${code}</strong> hợp lệ! Quý khách được giảm ngay <strong>${Number(resData.data.discountAmount).toLocaleString('vi-VN')} ₫</strong> trực tiếp trên đơn hàng.`,
              type: 'success',
              btnText: 'Tuyệt Vời'
            });
          } else {
            if (window.AuralieTracking) {
              window.AuralieTracking.track('coupon_apply', {
                properties: { coupon_code: code, order_amount: subtotal, success: false }
              });
            }
            window.showLuxuryAlert({
              title: 'Mã Không Hợp Lệ',
              message: resData.message || 'Mã ưu đãi không hợp lệ hoặc đã hết hạn áp dụng!',
              type: 'warning'
            });
          }
        })
        .catch(() => {
          applyCouponBtn.disabled = false;
          applyCouponBtn.innerHTML = 'Áp Dụng';
          if (code === 'AURALIE2026') {
            const discount = Math.round(subtotal * 0.2);
            window.appliedCouponDiscount = discount;
            window.renderCartPage();
            window.showLuxuryAlert({
              title: 'Áp Dụng Mã Ưu Đãi Thành Công',
              message: `Áp dụng thành công mã <strong>AURALIE2026</strong> (Giảm 20% cho hội viên VIP)!`,
              type: 'success'
            });
          } else {
            window.showLuxuryAlert({
              title: 'Mã Không Hợp Lệ',
              message: 'Mã giảm giá không hợp lệ hoặc đã hết hạn!',
              type: 'warning'
            });
          }
        });
      }
    });
  }
  const removeCouponBtn = document.getElementById('remove-coupon-btn');
  if (removeCouponBtn && couponInput) {
    removeCouponBtn.addEventListener('click', async () => {
      couponInput.value = '';
      window.appliedCouponCode = null;
      window.couponMessage = '';
      removeCouponBtn.style.display = 'none';
      await Commerce.refreshCoupon();
      await Commerce.notify('Đã bỏ mã giảm giá.');
    });
  }

  let selectedPaymentMethod = window.Commerce.readDraft().paymentMethod || 'SEPAY_QR';
  const paymentCards = document.querySelectorAll('#payment-method-group .payment-method-card');
  paymentCards.forEach(card => {
    card.addEventListener('click', () => {
      paymentCards.forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      paymentCards.forEach(c => c.setAttribute('aria-checked', String(c === card)));
      selectedPaymentMethod = card.getAttribute('data-method') || 'SEPAY_QR';
      window.Commerce.saveDraft({ paymentMethod: selectedPaymentMethod });
      if (window.AuralieTracking) {
        window.AuralieTracking.track('payment_method_select', {
          properties: { payment_method: selectedPaymentMethod },
          dedupeKey: `pm-select-${selectedPaymentMethod}`
        });
      }

      window.Commerce.renderCheckoutButton();
    });
  });

  const checkoutBtn = document.getElementById('btn-proceed-checkout');
  if (document.getElementById('checkout-page')) {
    paymentCards.forEach(card => {
      const active = card.dataset.method === selectedPaymentMethod;
      card.classList.toggle('active', active);
      card.setAttribute('role', 'radio');
      card.setAttribute('aria-checked', String(active));
      card.tabIndex = 0;
      card.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); card.click(); } });
    });
    document.getElementById('payment-method-group').setAttribute('role', 'radiogroup');
    document.getElementById('payment-method-group').setAttribute('aria-label', 'Phương thức thanh toán');
    void window.Commerce.checkoutPage();
  }
  if (checkoutBtn) {
    checkoutBtn.addEventListener('click', async () => {
      if (checkoutBtn.dataset.preparing === '1' || checkoutBtn.dataset.submitting === '1') return;
      checkoutBtn.dataset.preparing = '1';
      let shipping;
      try {
        if (!window.Commerce.selectedItems().length) {
          await window.Commerce.notify('Vui lòng tick chọn ít nhất một sản phẩm để thanh toán.');
          return;
        }
        shipping = await window.Commerce.prepareCheckout(window.Commerce.readDraft().paymentMethod || selectedPaymentMethod);
      } catch (error) {
        await window.Commerce.notify(error.message);
        return;
      } finally {
        delete checkoutBtn.dataset.preparing;
      }
      if (!shipping) return;
      checkoutBtn.dataset.submitting = '1';
      selectedPaymentMethod = shipping.paymentMethod;
      const cart = shipping.cartItems;
      if (!cart || cart.length === 0) {
        delete checkoutBtn.dataset.submitting;
        window.showLuxuryAlert({
          title: 'Giỏ Hàng Đang Trống',
          message: 'Quý khách vui lòng chọn thêm sản phẩm vào giỏ hàng trước khi tiến hành thanh toán!',
          type: 'warning',
          btnText: 'Khám Phá Bộ Sưu Tập',
          redirectUrl: 'index.html#catalog'
        });
        return;
      }

      const rawSubtotal = cart.reduce((sum, item) => sum + (Number(item.price) * (item.qty || 1)), 0);
      const discount = window.appliedCouponDiscount || 0;
      const finalTotal = Math.max(0, rawSubtotal - discount);
      const userName = shipping.fullName;

      if (window.AuralieTracking) {
        window.AuralieTracking.track('checkout_start', {
          properties: {
            item_count: cart.length,
            subtotal: rawSubtotal,
            discount,
            final_total: finalTotal,
            payment_method: selectedPaymentMethod,
            coupon_code: window.appliedCouponCode || null
          },
          dedupeKey: 'checkout-start'
        });
        window.AuralieTracking.track('checkout_information_submit', {
          properties: {
            payment_method: selectedPaymentMethod,
            has_coupon: Boolean(window.appliedCouponCode),
            final_total: finalTotal
          },
          dedupeKey: 'checkout-info-submit'
        });
      }

      const authToken = (window.getAuthToken && window.getAuthToken()) || sessionStorage.getItem('auralie_token');
      const authHeaders = {
        'Content-Type': 'application/json',
        ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
      };
      const orderPayload = {
        fullName: userName,
        phone: shipping.phone,
        address: shipping.address,
        paymentMethod: selectedPaymentMethod,
        couponCode: window.appliedCouponCode || undefined,
        trackingSessionId: sessionStorage.getItem('auralie_session_id') || undefined,
        trackingAnonymousId: localStorage.getItem('auralie_anonymous_id') || undefined,
        items: cart.map(item => ({
          id: item.id, variantId: item.variantId ?? item.variant_id, name: item.name,
          size: item.size, color: item.color, qty: Number(item.qty || 1)
        }))
      };
      let attempt;
      try {
        attempt = await Commerce.checkoutAttempt(shipping.userId, orderPayload);
      } catch (error) {
        delete checkoutBtn.dataset.submitting;
        window.Commerce.renderCheckoutSummary();
        await Commerce.notify('Không thể lưu mã yêu cầu đặt hàng trên trình duyệt. Vui lòng thử lại.');
        return;
      }
      const placeOrder = () => fetch('/api/v1/orders', {
        method: 'POST',
        headers: { ...authHeaders, 'Idempotency-Key': attempt.key },
        body: JSON.stringify(orderPayload),
        signal: AbortSignal.timeout(15000)
      });

      // 1. THANH TOÁN KHI NHẬN HÀNG (COD)
      if (selectedPaymentMethod === 'COD') {
        checkoutBtn.disabled = true;
        checkoutBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang khởi tạo đơn hàng COD...';

        placeOrder()
        .then(res => res.json())
        .then(orderRes => {
          if (orderRes.status !== 'success' || !orderRes.data?.orderCode) throw new Error(orderRes.message || 'Không thể mở phiên thanh toán.');
          window.Commerce.rememberOrder(orderRes.data, shipping);
          delete checkoutBtn.dataset.submitting;
          checkoutBtn.disabled = false;
          window.Commerce.renderCheckoutButton();

          window.Commerce.completePurchase(cart);
          attempt.clear();
          window.appliedCouponDiscount = 0;
          window.appliedCouponCode = null;
          window.updateCartBadge();

          const code = orderRes.data ? orderRes.data.orderCode : 'AUR-2026-COD';
          window.showLuxuryAlert({
            title: 'Đặt Hàng Thành Công',
            message: `Đơn hàng <strong>${code}</strong> (Thanh toán COD khi nhận hàng) đã được ghi nhận trực tiếp vào SQL Server!`,
            type: 'success',
            btnText: 'Xem Đơn Hàng',
            redirectUrl: 'profile.html#orders'
          });
        })
        .catch(err => {
          delete checkoutBtn.dataset.submitting;
          checkoutBtn.disabled = false;
          window.Commerce.renderCheckoutButton();
          window.showLuxuryAlert({ title: 'Lỗi', message: err.message, type: 'warning' });
        });
        return;
      }

      // 2. THANH TOÁN THẺ VISA
      if (selectedPaymentMethod === 'VISA') {
        checkoutBtn.disabled = true;
        checkoutBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang xử lý giao dịch thẻ...';

        placeOrder()
        .then(res => res.json())
        .then(orderRes => {
          if (orderRes.status !== 'success' || !orderRes.data?.orderCode) throw new Error(orderRes.message || 'Không thể tạo đơn hàng.');
          window.Commerce.rememberOrder(orderRes.data, shipping);
          delete checkoutBtn.dataset.submitting;
          checkoutBtn.disabled = false;
          window.Commerce.renderCheckoutButton();

          window.Commerce.completePurchase(cart);
          attempt.clear();
          window.appliedCouponDiscount = 0;
          window.appliedCouponCode = null;
          window.updateCartBadge();

          const code = orderRes.data ? orderRes.data.orderCode : 'AUR-2026-VISA';
          window.showLuxuryAlert({
            title: 'Thanh Toán Thành Công',
            message: `Đơn hàng <strong>${code}</strong> đã được thanh toán thành công qua Thẻ Quốc Tế và lưu vào CSDL!`,
            type: 'success',
            btnText: 'Xem Đơn Hàng',
            redirectUrl: 'profile.html#orders'
          });
        })
        .catch(err => {
          delete checkoutBtn.dataset.submitting;
          checkoutBtn.disabled = false;
          window.Commerce.renderCheckoutButton();
          window.showLuxuryAlert({ title: 'Lỗi', message: err.message, type: 'warning' });
        });
        return;
      }

      // 3. THANH TOÁN TỰ ĐỘNG QUA CỔNG SEPAY (VIETQR)
      checkoutBtn.disabled = true;
      checkoutBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang tạo mã VietQR SePay...';

      placeOrder()
      .then(res => res.json())
      .then(orderRes => {
          if (orderRes.status !== 'success' || !orderRes.data?.orderCode) throw new Error(orderRes.message || 'Không thể tạo đơn hàng.');
          if (orderRes.data.status === 'CANCELLED') {
            attempt.clear();
            throw new Error('Phiên trước đã hết hạn hoặc bị hủy. Bấm thanh toán lại để nhận mã QR mới.');
          }
          window.Commerce.rememberOrder(orderRes.data, shipping);
        checkoutBtn.disabled = true;

        const orderData = orderRes.data || {};
        const orderCode = orderData.orderCode || 'AUR-2026-992';
        const numAmount = orderData.totalAmount ?? finalTotal;
        const bankInfo = orderData.bankInfo || {
          bankCode: 'MBBank',
          bankShortName: 'MB',
          accountNumber: '0388888888',
          accountName: 'AURALIE HAUTE COUTURE',
          transferAmount: numAmount,
          transferContent: orderCode
        };
        const qrUrl = orderData.qrCodeUrl || `https://qr.sepay.vn/img?acc=${bankInfo.accountNumber}&bank=${bankInfo.bankShortName}&amount=${numAmount}&des=${orderCode}&template=compact`;

        // Khởi tạo Modal SePay VietQR
        const modal = document.createElement('div');
        modal.className = 'modal-overlay active';
        modal.id = 'sepay-checkout-modal';
        modal.innerHTML = `
          <div class="sepay-modal-container">
            <button class="modal-close-btn" id="close-sepay-modal">&times;</button>
            
            <div class="sepay-header-banner">
              <div>
                <div class="sepay-brand-tag"><i class="fa-solid fa-gem"></i> AURALIÈ HAUTE COUTURE</div>
                <div class="sepay-header-title"><i class="fa-solid fa-qrcode"></i> CỔNG THANH TOÁN TỰ ĐỘNG SEPAY</div>
              </div>
              <div style="font-size: 0.72rem; background: rgba(255,255,255,0.18); padding: 0.35rem 0.65rem; border-radius: 6px; font-weight: 700; color: #fff; letter-spacing: 0.5px;">
                VIETQR 24/7
              </div>
            </div>

            <div class="sepay-qr-and-amount">
              <div class="sepay-qr-box">
                <img src="${qrUrl}" alt="VietQR SePay Cổng Thanh Toán" class="sepay-qr-img">
              </div>
              <div class="sepay-amount-display">${Number(numAmount).toLocaleString('vi-VN')} ₫</div>
            </div>
            <p style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 1rem;">
              Quét mã QR bằng ứng dụng ngân hàng. Đơn hàng sẽ xuất hiện sau khi SePay xác nhận đã nhận đủ tiền.
            </p>

            <div class="sepay-bank-details">
              <div class="sepay-detail-row">
                <span class="sepay-label"><i class="fa-solid fa-building-columns"></i> Ngân hàng:</span>
                <span class="sepay-val">${bankInfo.bankCode} (${bankInfo.bankShortName})</span>
              </div>
              <div class="sepay-detail-row">
                <span class="sepay-label"><i class="fa-solid fa-credit-card"></i> Số tài khoản:</span>
                <div class="sepay-val-group">
                  <span class="sepay-val" id="sepay-acc-val">${bankInfo.accountNumber}</span>
                  <button class="sepay-copy-btn" id="copy-acc-btn">Sao chép</button>
                </div>
              </div>
              <div class="sepay-detail-row">
                <span class="sepay-label"><i class="fa-solid fa-user"></i> Người thụ hưởng:</span>
                <span class="sepay-val">${bankInfo.accountName}</span>
              </div>
              <div class="sepay-detail-row">
                <span class="sepay-label"><i class="fa-solid fa-money-bill-wave"></i> Số tiền:</span>
                <div class="sepay-val-group">
                  <span class="sepay-val">${Number(numAmount).toLocaleString('vi-VN')} ₫</span>
                  <button class="sepay-copy-btn" id="copy-amt-btn">Sao chép</button>
                </div>
              </div>
              <div class="sepay-detail-row">
                <span class="sepay-label"><i class="fa-solid fa-comment-dots"></i> Nội dung CK:</span>
                <div class="sepay-val-group">
                  <span class="sepay-val highlight" id="sepay-code-val">${orderCode}</span>
                  <button class="sepay-copy-btn" id="copy-code-btn">Sao chép</button>
                </div>
              </div>
            </div>

            <div class="sepay-status-indicator" id="sepay-poll-status" role="status">
              <span class="pulsing-dot"></span>
              <span>Đang chờ hệ thống SePay quét giao dịch chuyển khoản...</span>
            </div>

            <div class="sepay-actions-group">
              <button class="btn-primary-luxury" id="btn-sepay-manual-check" style="width: 100%; justify-content: center; padding: 0.8rem;">
                <i class="fa-solid fa-rotate"></i> Tôi Đã Chuyển Khoản (Kiểm Tra Ngay)
              </button>
              <button class="btn-simulate-sepay" id="btn-sepay-simulate-demo" title="Nhấn để giả lập SePay gửi Webhook khớp lệnh trực tiếp vào SQL Server">
                <i class="fa-solid fa-wand-magic-sparkles"></i> [Demo ĐATN] Giả Lập SePay Khớp Lệnh Tức Thì
              </button>
            </div>
          </div>
        `;
        document.body.appendChild(modal);
        checkoutBtn.dataset.submitting = '1';
        checkoutBtn.disabled = true;

        // Nút sao chép thông tin
        modal.querySelector('#copy-acc-btn')?.addEventListener('click', (e) => {
          navigator.clipboard.writeText(bankInfo.accountNumber);
          e.target.textContent = 'Đã chép!';
          setTimeout(() => { e.target.textContent = 'Sao chép'; }, 2000);
        });
        modal.querySelector('#copy-amt-btn')?.addEventListener('click', (e) => {
          navigator.clipboard.writeText(numAmount.toString());
          e.target.textContent = 'Đã chép!';
          setTimeout(() => { e.target.textContent = 'Sao chép'; }, 2000);
        });
        modal.querySelector('#copy-code-btn')?.addEventListener('click', (e) => {
          navigator.clipboard.writeText(orderCode);
          e.target.textContent = 'Đã chép!';
          setTimeout(() => { e.target.textContent = 'Sao chép'; }, 2000);
        });

        // Hàm hiển thị giao diện thành công
        let paymentCompleted = false;
        const renderPaymentSuccess = () => {
          if (!modal.isConnected || paymentCompleted) return;
          paymentCompleted = true;
          window.Commerce.completePurchase(cart);
          attempt.clear();
          window.appliedCouponDiscount = 0;
          window.updateCartBadge();

          const container = modal.querySelector('.sepay-modal-container');
          if (!container) return;
          container.innerHTML = `
            <button class="modal-close-btn" id="close-sepay-modal" type="button" aria-label="Đóng thanh toán">&times;</button>
            <div class="sepay-success-container">
              <div class="sepay-success-icon"><i class="fa-solid fa-check"></i></div>
              <div class="sepay-brand-tag" style="margin-bottom: 0.35rem;"><i class="fa-solid fa-gem"></i> GIAO DỊCH XÁC THỰC THÀNH CÔNG</div>
              <h2 style="font-family: var(--font-serif); font-size: 1.8rem; color: var(--primary-dark); margin-bottom: 0.5rem;">Thanh Toán SePay Thành Công!</h2>
              <p style="font-size: 0.88rem; color: #555; margin-bottom: 1.5rem;">
                Đơn hàng <strong style="color: var(--accent-gold); font-size: 1rem;">${orderCode}</strong> đã được SePay khớp lệnh và cập nhật trực tiếp vào SQL Server ở trạng thái <strong>ĐÃ THANH TOÁN (PAID)</strong>.
              </p>

              <div style="background: #fbf9f5; border: 1px solid #eee7dd; border-radius: 12px; padding: 1rem 1.25rem; margin-bottom: 1.5rem; text-align: left; font-size: 0.85rem;">
                <div style="display:flex; justify-content:space-between; margin-bottom: 0.4rem;">
                  <span style="color:#777;">Mã đơn hàng:</span>
                  <strong>${orderCode}</strong>
                </div>
                <div style="display:flex; justify-content:space-between; margin-bottom: 0.4rem;">
                  <span style="color:#777;">Số tiền thanh toán:</span>
                  <strong style="color: var(--accent-gold); font-size: 1.05rem;">${Number(numAmount).toLocaleString('vi-VN')} ₫</strong>
                </div>
                <div style="display:flex; justify-content:space-between; margin-bottom: 0.4rem;">
                  <span style="color:#777;">Cổng thanh toán:</span>
                  <span>SePay VietQR 24/7 (${bankInfo.bankCode})</span>
                </div>
                <div style="display:flex; justify-content:space-between;">
                  <span style="color:#777;">Trạng thái đơn hàng:</span>
                  <span style="color: #2e7d32; font-weight: 700;"><i class="fa-solid fa-circle-check"></i> Đã Xác Nhận (CONFIRMED)</span>
                </div>
              </div>

              <div style="display: flex; gap: 0.75rem;">
                <a href="profile.html#orders" class="btn-primary-luxury" style="flex: 1; justify-content: center; text-decoration: none;">
                  <i class="fa-solid fa-box-archive"></i> Xem Đơn Hàng Của Tôi
                </a>
                <a href="index.html#catalog" class="btn-primary-luxury btn-vip-consult" style="flex: 1; justify-content: center; text-decoration: none;">
                  Tiếp Tục Mua Sắm
                </a>
              </div>
            </div>
          `;
        };

        const manualCheck = modal.querySelector('#btn-sepay-manual-check');
        const statusText = modal.querySelector('#sepay-poll-status');
        let checking = false;
        let finished = false;
        const checkPayment = async (manual = false) => {
          if (checking || finished || !modal.isConnected) return;
          checking = true;
          manualCheck.disabled = true;
          if (manual) statusText.textContent = 'Đang kiểm tra giao dịch…';
          try {
            const data = await Commerce.request(`/api/v1/orders/${encodeURIComponent(orderCode)}/payment-status`, { signal: AbortSignal.timeout(10000) });
            if (!modal.isConnected) return;
            if (data.isPaid) {
              finished = true;
              clearInterval(pollTimer);
              renderPaymentSuccess();
            } else if (data.status === 'CANCELLED') {
              finished = true;
              clearInterval(pollTimer);
              attempt.clear();
              statusText.textContent = 'Phiên thanh toán đã hết hạn. Đóng cửa sổ để nhận mã QR mới.';
            } else if (data.paymentStatus === 'PARTIALLY_PAID') {
              statusText.textContent = 'Đã ghi nhận thanh toán một phần. Vui lòng kiểm tra số tiền đã chuyển.';
            } else if (manual) {
              statusText.textContent = 'Chưa ghi nhận chuyển khoản cho đơn này. Bạn có thể kiểm tra lại.';
            }
          } catch (error) {
            if (manual && modal.isConnected) statusText.textContent = 'Chưa kiểm tra được. Vui lòng thử lại.';
          } finally {
            checking = false;
            if (!finished && modal.isConnected) manualCheck.disabled = false;
          }
        };
        const pollTimer = setInterval(checkPayment, 2500);

        // Closing dismisses the payment view without changing the existing order.
        const closePayment = () => {
          finished = true;
          clearInterval(pollTimer);
          document.removeEventListener('keydown', closeOnEscape);
          modal.remove();
          delete checkoutBtn.dataset.submitting;
          window.Commerce.renderCheckoutSummary();
        };
        const closeOnEscape = event => { if (event.key === 'Escape') closePayment(); };
        document.addEventListener('keydown', closeOnEscape);
        modal.addEventListener('click', event => { if (event.target.closest('#close-sepay-modal')) closePayment(); });
        modal.querySelector('#close-sepay-modal')?.setAttribute('aria-label', 'Đóng thanh toán');

        manualCheck.addEventListener('click', () => { void checkPayment(true); });
        if (orderData.paymentStatus === 'PAID') {
          finished = true;
          clearInterval(pollTimer);
          renderPaymentSuccess();
        }

        // Nút Giả lập SePay (Dành cho việc Báo Cáo / Demo ĐATN - Yêu cầu Admin)
        modal.querySelector('#btn-sepay-simulate-demo')?.addEventListener('click', async () => {
          const simBtn = modal.querySelector('#btn-sepay-simulate-demo');
          simBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang kích hoạt khớp lệnh giả lập...';
          try {
            const token = window.getAuthToken ? window.getAuthToken() : sessionStorage.getItem('auralie_token');
            const simRes = await fetch('/api/v1/sepay/simulate-payment', {
              method: 'POST',
              headers: { 
                'Content-Type': 'application/json',
                ...(token ? { 'Authorization': `Bearer ${token}` } : {})
              },
              body: JSON.stringify({ orderCode })
            });
            const simJson = await simRes.json();
            if (simJson.status === 'success') {
              finished = true;
              clearInterval(pollTimer);
              renderPaymentSuccess();
            } else {
              simBtn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> [Demo ĐATN] Giả Lập SePay Khớp Lệnh Tức Thì';
              if (window.showLuxuryAlert) {
                window.showLuxuryAlert({
                  title: 'Bảo Vệ Hệ Thống',
                  message: simJson.message || 'Tính năng Giả lập thanh toán yêu cầu quyền Quản Trị Viên (Admin) và chỉ hoạt động trên môi trường Development.',
                  type: 'warning'
                });
              } else {
                alert(simJson.message || 'Cần quyền Admin để giả lập thanh toán.');
              }
            }
          } catch (e) {
            simBtn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> [Demo ĐATN] Giả Lập SePay Khớp Lệnh Tức Thì';
          }
        });
      })
      .catch(err => {
        delete checkoutBtn.dataset.submitting;
        checkoutBtn.disabled = false;
        window.Commerce.renderCheckoutButton();
        window.showLuxuryAlert({
          title: 'Lỗi Kết Nối',
          message: 'Không thể mở phiên thanh toán: ' + err.message,
          type: 'warning'
        });
      });
    });
  }

  // 15. Order tracking uses a website dialog, never a browser prompt.
  window.openOrderTrackerModal = window.Commerce.openTracker;
  if (checkoutBtn && new URLSearchParams(location.search).has('checkout')) {
    history.replaceState(null, '', 'cart.html');
    checkoutBtn.click();
  }

  // 16. Luxury AI Concierge / Stylist Live Chat Widget
  const createChatWidget = () => {
    if (document.getElementById('luxury-chat-widget')) return;

    const chatDiv = document.createElement('div');
    chatDiv.id = 'luxury-chat-widget';
    chatDiv.style.cssText = 'position: fixed; bottom: 85px; right: 20px; z-index: 9999;';
    chatDiv.innerHTML = `
      <button id="chat-toggle-btn" title="Trợ lý AI AURALIÈ" style="background: var(--primary-dark); color: var(--accent-gold); border: 1px solid var(--accent-gold); width: 55px; height: 55px; border-radius: 50%; box-shadow: 0 4px 20px rgba(0,0,0,0.35); font-size: 1.4rem; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: all 0.3s ease; position: relative;">
        <i class="fa-solid fa-headset"></i>
        <span style="position: absolute; top: 0; right: 0; width: 14px; height: 14px; background: #2e7d32; border: 2px solid #fff; border-radius: 50%;"></span>
      </button>

      <div id="chat-window-box" style="display: none; position: absolute; bottom: 70px; right: 0; width: 360px; max-width: calc(100vw - 30px); background: #ffffff; border-radius: 16px; border: 1px solid var(--border-light); box-shadow: 0 12px 35px rgba(0,0,0,0.25); overflow: hidden; flex-direction: column; transition: all 0.3s ease;">
        
        <!-- Header -->
        <div style="background: var(--primary-dark); color: #fff; padding: 0.85rem 1rem; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid rgba(212, 175, 55, 0.3);">
          <div style="display: flex; align-items: center; gap: 0.6rem;">
            <div style="width: 34px; height: 34px; border-radius: 50%; background: linear-gradient(135deg, var(--accent-gold), #b38728); color: #121212; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 0.85rem; box-shadow: 0 2px 8px rgba(212,175,55,0.4);">
              <i class="fa-solid fa-sparkles"></i>
            </div>
            <div>
              <strong style="font-size: 0.9rem; display: block; color: #fff; letter-spacing: 0.5px;">AURALIÈ AI Stylist</strong>
              <span style="font-size: 0.7rem; color: var(--accent-gold); display: flex; align-items: center; gap: 0.3rem;">
                <span style="width: 6px; height: 6px; background: #4caf50; border-radius: 50%; display: inline-block;"></span> 
                Trực tuyến | AI Stylist Concierge
              </span>
            </div>
          </div>
          <div style="display: flex; align-items: center; gap: 0.45rem;">
            <button id="chat-history-btn" title="Lịch sử tư vấn AI" style="background: none; border: none; color: var(--accent-gold); font-size: 0.85rem; cursor: pointer; padding: 4px;"><i class="fa-solid fa-clock-rotate-left"></i></button>
            <button id="chat-clear-btn" title="Tạo cuộc trò chuyện mới" style="background: none; border: none; color: var(--accent-gold); font-size: 0.85rem; cursor: pointer; padding: 4px;"><i class="fa-solid fa-rotate-right"></i></button>
            <button id="chat-close-btn" title="Đóng" style="background: none; border: none; color: #fff; font-size: 1.2rem; cursor: pointer; padding: 4px; line-height: 1;">&times;</button>
          </div>
        </div>

        <!-- History Panel (Hidden by default) -->
        <div id="chat-history-panel" style="display: none; padding: 0.85rem; height: 280px; overflow-y: auto; flex-direction: column; gap: 0.55rem; font-size: 0.8rem; background: #faf8f5;">
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--border-light);padding-bottom:0.45rem;">
            <strong style="color:var(--primary-dark);">Lịch sử tư vấn đã lưu</strong>
            <button type="button" id="chat-history-back-btn" style="background:none;border:none;color:var(--accent-gold);font-weight:700;cursor:pointer;font-size:0.75rem;">← Quay lại chat</button>
          </div>
          <div id="chat-history-list" style="display:flex;flex-direction:column;gap:0.45rem;"></div>
        </div>

        <!-- Messages Area -->
        <div id="chat-messages-container" style="padding: 1rem; height: 280px; overflow-y: auto; display: flex; flex-direction: column; gap: 0.75rem; font-size: 0.82rem; background: #faf8f5;">
          <div style="background: #fff; padding: 0.8rem 0.95rem; border-radius: 14px 14px 14px 2px; max-width: 88%; border: 1px solid var(--border-light); box-shadow: 0 2px 6px rgba(0,0,0,0.04); line-height: 1.45;">
            ✨ Xin chào quý khách! Tôi là <strong>AURALIÈ AI Concierge</strong> - Trợ lý phong cách & tư vấn thời trang VIP.<br><br>Tôi có thể giúp quý khách chọn phom Size chuẩn, gợi ý túi xách phối đồ đi tiệc, hoặc cung cấp mã ưu đãi VIP hôm nay.
          </div>
        </div>

        <!-- Quick Action Pills -->
        <div style="padding: 0.5rem 0.75rem; background: #fff; border-top: 1px solid var(--border-light); display: flex; gap: 0.4rem; overflow-x: auto; white-space: nowrap; scrollbar-width: none;">
          <button class="chat-quick-pill" onclick="sendQuickReply('✨ Tối nay mặc gì đi tiệc?')" style="padding: 0.35rem 0.75rem; border-radius: 20px; border: 1px solid var(--accent-gold); font-size: 0.72rem; background: #faf8f5; color: var(--primary-dark); font-weight: 500; cursor: pointer; transition: all 0.2s;">✨ Phối đồ đi tiệc</button>
          <button class="chat-quick-pill" onclick="sendQuickReply('🔥 Bán chạy nhất')" style="padding: 0.35rem 0.75rem; border-radius: 20px; border: 1px solid var(--border-light); font-size: 0.72rem; background: #f5f5f5; color: #333; cursor: pointer;">🔥 Sản phẩm Hot</button>
          <button class="chat-quick-pill" onclick="sendQuickReply('Tư vấn chọn Size')" style="padding: 0.35rem 0.75rem; border-radius: 20px; border: 1px solid var(--border-light); font-size: 0.72rem; background: #f5f5f5; color: #333; cursor: pointer;">📏 Chọn Size chuẩn</button>
          <button class="chat-quick-pill" onclick="sendQuickReply('Mã giảm giá VIP')" style="padding: 0.35rem 0.75rem; border-radius: 20px; border: 1px solid var(--border-light); font-size: 0.72rem; background: #f5f5f5; color: #333; cursor: pointer;">🎁 Mã VIP</button>
          <button class="chat-quick-pill" onclick="openOrderTrackerModal()" style="padding: 0.35rem 0.75rem; border-radius: 20px; border: 1px solid var(--border-light); font-size: 0.72rem; background: #f5f5f5; color: #333; cursor: pointer;">📦 Tra cứu đơn hàng</button>
        </div>

        <!-- Attachment Preview Bar (Hidden by default) -->
        <div id="chat-attachment-preview" style="display: none; padding: 0.4rem 0.75rem; background: #fff3e0; border-top: 1px solid #ffe0b2; align-items: center; justify-content: space-between; font-size: 0.75rem; color: #e65100;">
          <span style="display: flex; align-items: center; gap: 0.4rem;">
            <i class="fa-solid fa-image"></i> <span id="chat-attachment-name">ảnh_trang_phuc.jpg</span>
          </span>
          <button id="chat-remove-attachment" style="background: none; border: none; color: #e65100; cursor: pointer; font-size: 0.9rem;">&times;</button>
        </div>

        <!-- Hidden Photo Input -->
        <input type="file" id="chat-photo-input" accept="image/png,image/jpeg,image/webp" style="display: none;">

        <!-- Input Bar with Voice Mic & Attachment & Send -->
        <div style="padding: 0.6rem 0.75rem; background: #fff; border-top: 1px solid var(--border-light); display: flex; align-items: center; gap: 0.4rem;">
          <button id="chat-attach-btn" title="Gửi ảnh để AI phân tích trang phục" style="background: #f5f5f5; color: #555; border: 1px solid var(--border-light); width: 34px; height: 34px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 0.85rem; transition: all 0.2s;">
            <i class="fa-solid fa-paperclip"></i>
          </button>
          
          <button id="chat-mic-btn" title="Nói chuyện bằng giọng nói (Voice Input)" style="background: #f5f5f5; color: #555; border: 1px solid var(--border-light); width: 34px; height: 34px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 0.85rem; transition: all 0.2s;">
            <i class="fa-solid fa-microphone"></i>
          </button>

          <input type="text" id="chat-input-field" placeholder="Nhập tin nhắn hoặc nói..." style="flex: 1; padding: 0.55rem 0.85rem; border: 1px solid var(--border-light); border-radius: 20px; font-size: 0.8rem; outline: none; background: #fafafa;">
          
          <button id="chat-send-btn" title="Gửi" style="background: var(--accent-gold); color: #fff; border: none; width: 34px; height: 34px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 6px rgba(212,175,55,0.4); font-size: 0.85rem;">
            <i class="fa-solid fa-paper-plane"></i>
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(chatDiv);

    const toggleBtn = document.getElementById('chat-toggle-btn');
    const closeBtn = document.getElementById('chat-close-btn');
    const historyBtn = document.getElementById('chat-history-btn');
    const historyBackBtn = document.getElementById('chat-history-back-btn');
    const historyPanel = document.getElementById('chat-history-panel');
    const historyList = document.getElementById('chat-history-list');
    const clearBtn = document.getElementById('chat-clear-btn');
    const chatBox = document.getElementById('chat-window-box');
    const sendBtn = document.getElementById('chat-send-btn');
    const inputField = document.getElementById('chat-input-field');
    const msgContainer = document.getElementById('chat-messages-container');
    const attachBtn = document.getElementById('chat-attach-btn');
    const photoInput = document.getElementById('chat-photo-input');
    const micBtn = document.getElementById('chat-mic-btn');
    const attachPreview = document.getElementById('chat-attachment-preview');
    const attachName = document.getElementById('chat-attachment-name');
    const removeAttachBtn = document.getElementById('chat-remove-attachment');

    const CHAT_SESSION_KEY = 'auralie_ai_session_code';
    const CHAT_SESSION_LIST_KEY = 'auralie_ai_session_codes';
    let currentAttachment = null; // { name, dataUrl }
    let isRecording = false;
    let isSending = false;
    let isClearing = false;
    let historyLoaded = false;
    let historyLoadPromise = null;
    let hasUserSentMessage = false;

    const getSavedCodes = () => {
      try {
        const arr = JSON.parse(localStorage.getItem(CHAT_SESSION_LIST_KEY) || '[]');
        return Array.isArray(arr) ? arr : [];
      } catch {
        return [];
      }
    };
    const rememberSessionCode = (code) => {
      if (!code) return;
      localStorage.setItem(CHAT_SESSION_KEY, code);
      const updated = [code, ...getSavedCodes().filter(c => c !== code)].slice(0, 20);
      localStorage.setItem(CHAT_SESSION_LIST_KEY, JSON.stringify(updated));
    };

    const escape = (val) => (window.Commerce && typeof window.Commerce.escape === 'function')
      ? window.Commerce.escape(val)
      : String(val ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

    const formatRichReply = (text) => escape(text)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\n/g, '<br>');

    const defaultGreetingHtml = `
      <div style="background: #fff; padding: 0.8rem 0.95rem; border-radius: 14px 14px 14px 2px; max-width: 88%; border: 1px solid var(--border-light); box-shadow: 0 2px 6px rgba(0,0,0,0.04); line-height: 1.45;">
        ✨ Xin chào quý khách! Tôi là <strong>AURALIÈ AI Concierge</strong> - Trợ lý phong cách & tư vấn thời trang VIP.<br><br>Tôi có thể giúp quý khách chọn phom Size chuẩn, gợi ý thiết kế đang có sẵn, kiểm tra đơn hàng, hoặc cung cấp mã ưu đãi VIP hôm nay.
      </div>
    `;

    const appendUserBubble = ({ text, imageUrl, imageName }) => {
      const userMsg = document.createElement('div');
      userMsg.style.cssText = 'background: var(--primary-dark); color: #fff; padding: 0.65rem 0.9rem; border-radius: 14px 14px 2px 14px; align-self: flex-end; max-width: 82%; box-shadow: 0 2px 6px rgba(0,0,0,0.1); line-height: 1.4;';
      let inner = '';
      if (imageUrl) {
        inner += `<div style="margin-bottom:0.35rem;"><img src="${escape(imageUrl)}" alt="${escape(imageName || 'Ảnh đính kèm')}" style="max-width:160px; max-height:130px; border-radius:8px; display:block; object-fit:cover;"></div>`;
      } else if (imageName) {
        inner += `<div style="font-size:0.75rem;opacity:0.85;"><i class="fa-solid fa-image"></i> <i>${escape(imageName)}</i></div>`;
      }
      if (text) inner += `<div>${escape(text).replace(/\n/g, '<br>')}</div>`;
      userMsg.innerHTML = inner;
      msgContainer.appendChild(userMsg);
    };

    const appendBotBubble = ({ reply, recommendedProducts = [], coupon = null }) => {
      const botMsg = document.createElement('div');
      botMsg.style.cssText = 'background: #fff; padding: 0.8rem 0.95rem; border-radius: 14px 14px 14px 2px; max-width: 90%; border: 1px solid var(--border-light); box-shadow: 0 2px 6px rgba(0,0,0,0.04); line-height: 1.45;';

      let html = `<div>${formatRichReply(reply)}</div>`;

      if (Array.isArray(recommendedProducts) && recommendedProducts.length > 0) {
        html += recommendedProducts.map(p => `
          <div style="margin-top: 0.6rem; background: #faf8f5; border: 1px solid var(--accent-gold); border-radius: 8px; padding: 0.55rem; display: flex; gap: 0.55rem; align-items: center;">
            <a href="product-detail.html?id=${Number(p.id)}" style="flex-shrink:0;">
              <img src="${escape(p.img || 'assets/card_1.jpg')}" alt="${escape(p.name)}" style="width: 48px; height: 55px; object-fit: cover; border-radius: 4px; display:block;">
            </a>
            <div style="flex: 1; min-width:0; font-size: 0.74rem;">
              <a href="product-detail.html?id=${Number(p.id)}" style="font-weight:700; display:block; color:#121212; text-decoration:none; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escape(p.name)}</a>
              <span style="color: var(--accent-gold); font-weight: bold;">${Number(p.price || 0).toLocaleString('vi-VN')} ₫</span>
            </div>
            <button type="button" class="chat-add-cart-btn" data-id="${Number(p.id)}" data-name="${escape(p.name)}" style="background: var(--primary-dark); color: var(--accent-gold); border: 1px solid var(--accent-gold); padding: 0.35rem 0.55rem; border-radius: 4px; font-size: 0.68rem; cursor: pointer; font-weight: 600; flex-shrink:0;">
              <i class="fa-solid fa-cart-plus"></i> Thêm
            </button>
          </div>
        `).join('');
      }

      if (coupon && coupon.code) {
        html += `
          <div style="margin-top: 0.55rem; background: linear-gradient(135deg, #121212, #2a2a2a); color: #fff; border: 1px dashed var(--accent-gold); border-radius: 8px; padding: 0.6rem 0.75rem; display: flex; align-items: center; justify-content: space-between; gap:0.5rem;">
            <div>
              <strong style="color: var(--accent-gold); font-size: 0.82rem;">Mã: ${escape(coupon.code)}</strong>
              <div style="font-size: 0.7rem; opacity: 0.85;">${escape(coupon.description)}</div>
            </div>
            <button type="button" class="chat-copy-coupon-btn" data-code="${escape(coupon.code)}" style="background: var(--accent-gold); color: #121212; border: none; font-weight: bold; padding: 0.35rem 0.6rem; border-radius: 4px; font-size: 0.7rem; cursor: pointer; flex-shrink:0;">
              Sao chép
            </button>
          </div>
        `;
      }

      botMsg.innerHTML = html;
      botMsg.querySelectorAll('.chat-add-cart-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          window.addToCart?.({ id: Number(btn.dataset.id), name: btn.dataset.name });
        });
      });
      botMsg.querySelectorAll('.chat-copy-coupon-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(btn.dataset.code);
            await window.Commerce?.notify?.(`Đã sao chép mã ${btn.dataset.code}! Dùng ngay tại Giỏ Hàng.`);
          } catch {
            await window.Commerce?.notify?.(`Mã ưu đãi của bạn: ${btn.dataset.code}`);
          }
        });
      });
      msgContainer.appendChild(botMsg);
    };

    const showMessagesView = () => {
      if (historyPanel) historyPanel.style.display = 'none';
      if (msgContainer) msgContainer.style.display = 'flex';
    };

    const loadChatHistory = async (explicitCode = null, includeClosed = false) => {
      if (!explicitCode && historyLoadPromise) return historyLoadPromise;
      if (!explicitCode && historyLoaded) return;

      const runLoad = async () => {
        const targetCode = explicitCode || localStorage.getItem(CHAT_SESSION_KEY);
        const isLoggedIn = Boolean(window.Commerce?.token?.() || sessionStorage.getItem('auralie_token'));
        if (!explicitCode) historyLoaded = true;
        if (!targetCode && !isLoggedIn) return;
        try {
          const params = new URLSearchParams();
          if (targetCode) params.set('sessionCode', targetCode);
          if (includeClosed) params.set('includeClosed', '1');
          const qs = params.toString();
          let res = await window.Commerce.request(`/api/v1/ai/chat/history${qs ? '?' + qs : ''}`);

          if (!explicitCode && targetCode && !res?.session) {
            localStorage.removeItem(CHAT_SESSION_KEY);
            if (isLoggedIn) {
              res = await window.Commerce.request('/api/v1/ai/chat/history');
            }
          }

          const msgs = res?.messages || [];
          if (res?.session?.session_code) {
            rememberSessionCode(res.session.session_code);
          }
          if (msgs.length > 0 && (explicitCode || !hasUserSentMessage)) {
            if (explicitCode) hasUserSentMessage = false;
            msgContainer.innerHTML = defaultGreetingHtml;
            msgs.forEach(m => {
              if (m.sender_type === 'USER') {
                appendUserBubble({
                  text: m.message_text === '[Đã gửi hình ảnh trang phục]' && m.attachment_url ? '' : m.message_text,
                  imageUrl: m.attachment_url
                });
              } else {
                appendBotBubble({
                  reply: m.message_text,
                  recommendedProducts: m.metadata?.recommendedProducts || [],
                  coupon: m.metadata?.coupon || null
                });
              }
            });
            msgContainer.scrollTop = msgContainer.scrollHeight;
          }
        } catch {
          // Ignore stale session load error
        }
      };

      if (!explicitCode) {
        historyLoadPromise = runLoad().finally(() => { historyLoadPromise = null; });
        return historyLoadPromise;
      }
      return runLoad();
    };

    const renderSessionHistoryPanel = async (page = 1) => {
      if (!historyPanel || !historyList) return;
      msgContainer.style.display = 'none';
      historyPanel.style.display = 'flex';
      historyList.innerHTML = '<div style="padding:1rem;text-align:center;color:#777;"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải lịch sử...</div>';
      try {
        const codes = getSavedCodes();
        const params = new URLSearchParams({ page: String(Math.max(1, Number(page) || 1)), limit: '10' });
        if (codes.length) params.set('codes', codes.join(','));
        const envelope = await window.Commerce.request(`/api/v1/ai/chat/sessions?${params.toString()}`, { responseEnvelope: true });
        const sessions = Array.isArray(envelope?.data) ? envelope.data : [];
        const pg = envelope?.pagination;
        if (sessions.length === 0) {
          historyList.innerHTML = '<div style="padding:1.25rem;text-align:center;color:#777;">Chưa có cuộc trò chuyện nào được lưu.</div>';
          return;
        }
        const itemsHtml = sessions.map(s => {
          const title = escape((s.first_question || s.last_message || 'Tư vấn thời trang AURALIÈ').slice(0, 58));
          const when = s.updated_at ? new Date(s.updated_at).toLocaleString('vi-VN') : '';
          const activeLabel = s.status === 'ACTIVE' ? '<span style="color:#16a34a;font-weight:700;">Đang mở</span>' : '<span style="color:#64748b;">Đã lưu</span>';
          return `
            <div class="chat-history-item" style="background:#fff;border:1px solid var(--border-light);border-radius:8px;padding:0.55rem 0.65rem;display:flex;justify-content:space-between;align-items:center;gap:0.45rem;">
              <button type="button" data-open-session="${escape(s.session_code)}" style="flex:1;min-width:0;text-align:left;background:none;border:none;padding:0;cursor:pointer;font:inherit;">
                <div style="font-weight:700;color:var(--primary-dark);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${title}</div>
                <div style="font-size:0.7rem;color:#666;margin-top:2px;">${activeLabel} · ${Number(s.message_count || 0)} tin nhắn · ${escape(when)}</div>
              </button>
              <button type="button" data-delete-session="${escape(s.session_code)}" title="Xóa khỏi lịch sử" style="background:none;border:none;color:#b91c1c;cursor:pointer;padding:4px 6px;font-size:0.8rem;">
                <i class="fa-solid fa-trash-can"></i>
              </button>
            </div>
          `;
        }).join('');
        historyList.innerHTML = `${itemsHtml}<div class="chat-history-pagination" style="display:flex;justify-content:space-between;align-items:center;padding:0.35rem 0.25rem;font-size:0.75rem;"></div>`;
        if (pg && pg.totalPages > 1) {
          const pagWrap = historyList.querySelector('.chat-history-pagination');
          pagWrap.innerHTML = `
            <button type="button" data-hist-page="${pg.page - 1}" ${pg.page <= 1 ? 'disabled' : ''} style="padding:3px 8px;border:1px solid #d4cbb8;border-radius:4px;background:#fff;cursor:pointer;">← Trước</button>
            <span>Trang ${pg.page}/${pg.totalPages}</span>
            <button type="button" data-hist-page="${pg.page + 1}" ${pg.page >= pg.totalPages ? 'disabled' : ''} style="padding:3px 8px;border:1px solid #d4cbb8;border-radius:4px;background:#fff;cursor:pointer;">Sau →</button>
          `;
          pagWrap.querySelectorAll('button[data-hist-page]').forEach(btn => {
            btn.addEventListener('click', () => void renderSessionHistoryPanel(Number(btn.dataset.histPage)));
          });
        }

        historyList.querySelectorAll('button[data-open-session]').forEach(btn => {
          btn.addEventListener('click', async () => {
            showMessagesView();
            await loadChatHistory(btn.dataset.openSession, true);
          });
        });
        historyList.querySelectorAll('button[data-delete-session]').forEach(btn => {
          btn.addEventListener('click', async () => {
            const code = btn.dataset.deleteSession;
            btn.disabled = true;
            try {
              await window.Commerce.request(`/api/v1/ai/chat/history?sessionCode=${encodeURIComponent(code)}&permanent=1`, { method: 'DELETE' });
              const remaining = getSavedCodes().filter(c => c !== code);
              localStorage.setItem(CHAT_SESSION_LIST_KEY, JSON.stringify(remaining));
              if (localStorage.getItem(CHAT_SESSION_KEY) === code) {
                localStorage.removeItem(CHAT_SESSION_KEY);
                msgContainer.innerHTML = defaultGreetingHtml;
              }
              await renderSessionHistoryPanel();
            } catch (err) {
              btn.disabled = false;
              await window.Commerce?.notify?.(`Không thể xóa cuộc trò chuyện (${err.message}).`);
            }
          });
        });
      } catch (err) {
        historyList.innerHTML = `<div style="padding:1rem;text-align:center;color:#b91c1c;">Không tải được lịch sử (${escape(err.message)}).</div>`;
      }
    };

    toggleBtn.addEventListener('click', () => {
      const opening = chatBox.style.display === 'none';
      chatBox.style.display = opening ? 'flex' : 'none';
      if (opening) {
        showMessagesView();
        void loadChatHistory();
      }
    });
    closeBtn.addEventListener('click', () => {
      chatBox.style.display = 'none';
    });
    historyBtn?.addEventListener('click', () => {
      if (historyPanel && historyPanel.style.display === 'flex') {
        showMessagesView();
      } else {
        void renderSessionHistoryPanel();
      }
    });
    historyBackBtn?.addEventListener('click', showMessagesView);

    clearBtn.addEventListener('click', async () => {
      if (isClearing) return;
      isClearing = true;
      showMessagesView();
      const savedCode = localStorage.getItem(CHAT_SESSION_KEY);
      localStorage.removeItem(CHAT_SESSION_KEY);
      hasUserSentMessage = false;
      msgContainer.innerHTML = `
        <div style="background: #fff; padding: 0.8rem 0.95rem; border-radius: 14px 14px 14px 2px; max-width: 88%; border: 1px solid var(--border-light); box-shadow: 0 2px 6px rgba(0,0,0,0.04); line-height: 1.45;">
          🧹 <i>Đã lưu cuộc trò chuyện cũ vào Lịch sử và mở phiên mới.</i><br><br>✨ Xin chào quý khách! Tôi có thể giúp gì cho quý khách ngay lúc này?
        </div>
      `;
      try {
        if (savedCode) {
          await window.Commerce?.request?.(`/api/v1/ai/chat/history?sessionCode=${encodeURIComponent(savedCode)}`, { method: 'DELETE' }).catch(() => {});
        }
      } finally {
        isClearing = false;
      }
    });

    // Image attachment (validated base64 for AI analysis)
    attachBtn.addEventListener('click', () => photoInput.click());
    photoInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
        window.Commerce?.notify?.('Vui lòng chọn ảnh PNG, JPEG hoặc WebP có dung lượng không quá 2 MB.');
        photoInput.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        currentAttachment = { name: file.name, dataUrl: reader.result };
        attachName.textContent = file.name;
        attachPreview.style.display = 'flex';
      };
      reader.readAsDataURL(file);
    });
    removeAttachBtn.addEventListener('click', () => {
      currentAttachment = null;
      photoInput.value = '';
      attachPreview.style.display = 'none';
    });

    // Voice recognition (Web Speech API)
    micBtn.addEventListener('click', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.lang = 'vi-VN';

        if (!isRecording) {
          recognition.start();
          isRecording = true;
          micBtn.style.background = '#e53935';
          micBtn.style.color = '#fff';
          micBtn.innerHTML = '<i class="fa-solid fa-microphone-slash fa-spin"></i>';
          inputField.placeholder = 'Đang lắng nghe giọng nói của bạn...';
        } else {
          recognition.stop();
          isRecording = false;
          micBtn.style.background = '#f5f5f5';
          micBtn.style.color = '#555';
          micBtn.innerHTML = '<i class="fa-solid fa-microphone"></i>';
          inputField.placeholder = 'Nhập tin nhắn hoặc nói...';
        }

        recognition.onresult = (event) => {
          const speechText = event.results[0][0].transcript;
          inputField.value = speechText;
          isRecording = false;
          micBtn.style.background = '#f5f5f5';
          micBtn.style.color = '#555';
          micBtn.innerHTML = '<i class="fa-solid fa-microphone"></i>';
          inputField.placeholder = 'Nhập tin nhắn hoặc nói...';
        };

        recognition.onerror = () => {
          isRecording = false;
          micBtn.style.background = '#f5f5f5';
          micBtn.style.color = '#555';
          micBtn.innerHTML = '<i class="fa-solid fa-microphone"></i>';
          inputField.placeholder = 'Nhập tin nhắn hoặc nói...';
        };
      } else {
        inputField.value = 'Gợi ý cho tôi túi xách da cao cấp';
        inputField.focus();
      }
    });

    // Handle Send -> Real Backend AI Chat API
    const handleSend = async (text) => {
      if (isSending) return;
      const msg = (text ?? inputField.value).trim();
      const attachmentSnapshot = currentAttachment;
      if (!msg && !attachmentSnapshot) return;

      isSending = true;
      if (sendBtn) sendBtn.disabled = true;
      showMessagesView();
      if (historyLoadPromise) {
        await historyLoadPromise;
      }
      hasUserSentMessage = true;

      appendUserBubble({
        text: msg,
        imageUrl: attachmentSnapshot?.dataUrl,
        imageName: attachmentSnapshot?.name
      });

      if (inputField) inputField.value = '';
      if (currentAttachment) {
        currentAttachment = null;
        photoInput.value = '';
        attachPreview.style.display = 'none';
      }
      msgContainer.scrollTop = msgContainer.scrollHeight;

      const typingBubble = document.createElement('div');
      typingBubble.id = 'chat-typing-indicator';
      typingBubble.style.cssText = 'background: #fff; padding: 0.6rem 0.8rem; border-radius: 14px 14px 14px 2px; max-width: 95px; border: 1px solid var(--border-light); display: flex; align-items: center; gap: 5px;';
      typingBubble.innerHTML = `
        <span style="width: 6px; height: 6px; background: var(--accent-gold); border-radius: 50%; animation: pulse 1s infinite alternate;"></span>
        <span style="width: 6px; height: 6px; background: var(--accent-gold); border-radius: 50%; animation: pulse 1s infinite alternate 0.2s;"></span>
        <span style="width: 6px; height: 6px; background: var(--accent-gold); border-radius: 50%; animation: pulse 1s infinite alternate 0.4s;"></span>
        <span style="font-size: 0.68rem; color: #888; margin-left: 2px;">AI...</span>
      `;
      msgContainer.appendChild(typingBubble);
      msgContainer.scrollTop = msgContainer.scrollHeight;

      try {
        const result = await window.Commerce.request('/api/v1/ai/chat', {
          method: 'POST',
          body: JSON.stringify({
            sessionCode: localStorage.getItem(CHAT_SESSION_KEY) || undefined,
            message: msg,
            imageData: attachmentSnapshot?.dataUrl || undefined,
            channel: 'WEB_WIDGET'
          })
        });
        if (result?.sessionCode) {
          rememberSessionCode(result.sessionCode);
        }
        appendBotBubble({
          reply: result?.reply || 'AURALIÈ AI Concierge đã tiếp nhận yêu cầu của Quý khách.',
          recommendedProducts: result?.recommendedProducts || (result?.recommendedProduct ? [result.recommendedProduct] : []),
          coupon: result?.coupon || null
        });
      } catch (error) {
        appendBotBubble({
          reply: `Xin lỗi Quý khách, kết nối trợ lý AI tạm gián đoạn (${error.message}). Quý khách vui lòng thử lại sau ít giây.`
        });
      } finally {
        document.getElementById('chat-typing-indicator')?.remove();
        msgContainer.scrollTop = msgContainer.scrollHeight;
        isSending = false;
        if (sendBtn) sendBtn.disabled = false;
      }
    };

    window.openAiChatSession = async (sessionCode) => {
      chatBox.style.display = 'flex';
      showMessagesView();
      await loadChatHistory(sessionCode, true);
    };

    window.sendQuickReply = async (text) => {
      if (chatBox.style.display === 'none') {
        chatBox.style.display = 'flex';
        await loadChatHistory();
      }
      showMessagesView();
      await handleSend(text);
    };
    if (sendBtn) sendBtn.addEventListener('click', () => void handleSend());
    if (inputField) inputField.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') void handleSend();
    });
  };

  createChatWidget();

  // 17. AI Image-Based Product Search Modal (Computer Vision Search)
  window.openAIImageSearchModal = () => {
    if (document.querySelector('.image-search-dialog')) return;
    const modal = document.createElement('dialog');
    modal.className = 'image-search-dialog';
    modal.setAttribute('aria-labelledby', 'ai-search-title');
    modal.innerHTML = `
      <div>
        <button type="button" class="modal-close-btn" aria-label="Đóng tìm kiếm bằng hình ảnh">&times;</button>
        <div id="ai-search-title" style="background: var(--primary-dark); color: var(--accent-gold); padding: 0.8rem; border-radius: 8px; margin-bottom: 1.25rem;">
          <i class="fa-solid fa-camera"></i> AI COMPUTER VISION: TÌM KIẾM BẰNG HÌNH ẢNH
        </div>
        <p style="font-size: 0.85rem; color: #666; margin-bottom: 1.25rem;">Tải lên ảnh trang phục thời trang bạn yêu thích để AI nhận diện kiểu dáng và gợi ý thiết kế tương tự từ AURALIÈ.</p>
        
        <button type="button" id="ai-upload-area" class="image-search-upload">
          <i class="fa-solid fa-cloud-arrow-up" style="font-size: 2.5rem; color: var(--accent-gold); margin-bottom: 0.5rem;"></i>
          <strong>Nhấp để tải ảnh lên hoặc kéo thả vào đây</strong>
          <span style="font-size: 0.75rem; color: #888;">Hỗ trợ định dạng JPG, PNG, WEBP (Tối đa 5MB)</span>
        </button>
        <input type="file" id="ai-file-input" accept="image/jpeg,image/png,image/webp" hidden>
        <p class="image-search-error" role="status"></p>

        <div id="ai-processing-box" style="display: none; padding: 1.5rem; background: #faf7f2; border-radius: 12px; margin-bottom: 1rem;">
          <i class="fa-solid fa-spinner fa-spin" style="font-size: 2rem; color: var(--accent-gold); margin-bottom: 0.5rem;"></i>
          <p style="font-size: 0.85rem; font-weight: bold; color: var(--primary-dark);">Đang phân tích đặc trưng hình ảnh bằng AI (Image Embedding)...</p>
        </div>

        <div id="ai-result-box" style="display: none; text-align: left; background: #fff; border: 1px solid var(--border-light); border-radius: 8px; padding: 1rem;">
          <div style="font-size: 0.8rem; color: #2e7d32; font-weight: bold; margin-bottom: 0.5rem;">
            ✓ Đã trích xuất xong đặc trưng: Áo Vest Double-Breasted (Độ chính xác 98.6%)
          </div>
          <div style="display: flex; gap: 0.75rem; align-items: center; background: #faf8f5; padding: 0.5rem; border-radius: 6px;">
            <img src="assets/card_1.jpg" style="width: 50px; height: 60px; object-fit: cover; border-radius: 4px;">
            <div>
              <strong style="font-size: 0.85rem;">Bộ Vest May Đo Hai Hàng Khuy Cổ Điển</strong>
              <div style="font-size: 0.8rem; color: var(--accent-gold); font-weight: bold;">12.500.000 ₫</div>
            </div>
            <a href="index.html#catalog" class="btn-primary-luxury" style="margin-left: auto; padding: 0.4rem 0.7rem; font-size: 0.72rem;">Xem Sản Phẩm</a>
          </div>
        </div>
      </div>
    `;
    const upload = modal.querySelector('#ai-upload-area');
    const input = modal.querySelector('#ai-file-input');
    const processing = modal.querySelector('#ai-processing-box');
    const result = modal.querySelector('#ai-result-box');
    const error = modal.querySelector('.image-search-error');
    let processingTimer;
    const processImage = file => {
      if (!file || upload.hidden) return;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
        error.textContent = 'Vui lòng chọn ảnh JPG, PNG hoặc WEBP không quá 5 MB.';
        input.value = '';
        return;
      }
      error.textContent = '';
      upload.hidden = true;
      processing.style.display = 'block';
      processingTimer = setTimeout(() => {
        processing.style.display = 'none';
        result.style.display = 'block';
      }, 1200);
    };

    modal.querySelector('.modal-close-btn').addEventListener('click', () => modal.close());
    modal.addEventListener('close', () => {
      clearTimeout(processingTimer);
      modal.remove();
    });
    modal.addEventListener('click', event => { if (event.target === modal) modal.close(); });
    upload.addEventListener('click', () => input.click());
    input.addEventListener('change', () => processImage(input.files[0]));
    upload.addEventListener('dragover', event => event.preventDefault());
    upload.addEventListener('drop', event => {
      event.preventDefault();
      processImage(event.dataTransfer.files[0]);
    });
    document.body.appendChild(modal);
    modal.showModal();
  };
  document.querySelector('.mobile-image-search-btn')?.addEventListener('click', window.openAIImageSearchModal);

  // 18. Abandoned Cart Recovery & Marketing Notification
  const initAbandonedCartNotification = () => {
    const triggerCartAlert = () => {
      // 1. Chỉ thông báo khi ĐÃ ĐĂNG NHẬP
      const userRole = localStorage.getItem('userRole');
      if (!userRole) return;

      // 2. Chỉ thông báo 1 LẦN DUY NHẤT sau khi đăng nhập
      if (sessionStorage.getItem('cartReminderShownAfterLogin') === 'true') return;

      // 3. Chỉ thông báo khi GIỎ HÀNG CÓ SẢN PHẨM
      const cart = (typeof window.getCart === 'function') ? window.getCart() : [];
      if (!cart || cart.length === 0) return;

      // Đánh dấu đã thông báo 1 lần sau đăng nhập
      sessionStorage.setItem('cartReminderShownAfterLogin', 'true');

      // Đảm bảo không trùng lặp toast trên màn hình
      const existing = document.querySelector('.abandoned-cart-toast');
      if (existing) existing.remove();

      const toast = document.createElement('div');
      toast.className = 'abandoned-cart-toast';
      toast.style.cssText = `
        position: fixed; bottom: 90px; left: 20px; z-index: 9998;
        background: #121212; color: #fff; border: 1px solid var(--accent-gold);
        border-radius: 12px; padding: 1.25rem; width: 340px;
        box-shadow: 0 10px 30px rgba(0,0,0,0.45);
        opacity: 0; transform: translateY(20px);
        transition: opacity 0.4s ease, transform 0.4s ease;
        overflow: hidden;
      `;
      toast.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
          <span style="color: var(--accent-gold); font-size: 0.8rem; font-weight: bold; letter-spacing: 1px;">
            <i class="fa-solid fa-bell"></i> ƯU ĐÃI GIỮ GIỎ HÀNG AURALIÈ
          </span>
          <button id="close-abandoned-toast-x" style="background: none; border: none; color: #aaa; cursor: pointer; font-size: 1.1rem; line-height: 1;">&times;</button>
        </div>
        <p style="font-size: 0.82rem; color: #e5e0d8; margin: 0 0 0.85rem 0; line-height: 1.45;">
          Sản phẩm trong giỏ của bạn sắp hết hàng! Nhập ngay mã <strong style="color: var(--accent-gold);">AURALIE2026</strong> để được <strong>Giảm 20% + Miễn phí vận chuyển hỏa tốc</strong>.
        </p>
        <div style="display: flex; gap: 0.5rem; margin-bottom: 0.4rem;">
          <a href="cart.html" class="btn-primary-luxury" style="padding: 0.55rem 0.8rem; font-size: 0.75rem; flex: 1; text-align: center; text-decoration: none; justify-content: center;">
            Hoàn Tất Đơn Hàng Ngay
          </a>
          <button id="close-abandoned-toast-btn" style="background: rgba(255,255,255,0.1); color: #fff; border: none; border-radius: 6px; padding: 0.55rem 0.75rem; font-size: 0.75rem; cursor: pointer;">
            Để Sau
          </button>
        </div>
        <div style="position: absolute; bottom: 0; left: 0; right: 0; height: 3px; background: rgba(255,255,255,0.1);">
          <div id="abandoned-cart-progress-bar" style="height: 100%; width: 100%; background: var(--accent-gold); transform-origin: left; transition: transform 20000ms linear;"></div>
        </div>
      `;
      document.body.appendChild(toast);

      // Hiệu ứng xuất hiện mượt mà
      requestAnimationFrame(() => {
        toast.style.opacity = '1';
        toast.style.transform = 'translateY(0)';
        const bar = toast.querySelector('#abandoned-cart-progress-bar');
        if (bar) {
          requestAnimationFrame(() => {
            bar.style.transform = 'scaleX(0)';
          });
        }
      });

      // Tự động tắt sau đúng 20 giây (20s = 20000ms)
      let autoCloseTimer = setTimeout(() => {
        closeToast();
      }, 20000);

      const closeToast = () => {
        if (autoCloseTimer) clearTimeout(autoCloseTimer);
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(20px)';
        setTimeout(() => {
          if (toast.parentNode) toast.remove();
        }, 400);
      };

      toast.querySelector('#close-abandoned-toast-x')?.addEventListener('click', closeToast);
      toast.querySelector('#close-abandoned-toast-btn')?.addEventListener('click', closeToast);
    };

    // Kiểm tra và kích hoạt sau khi vào trang 5s
    setTimeout(triggerCartAlert, 5000);

    // Hoặc kích hoạt nếu người dùng rê chuột lên đầu trang (exit intent)
    document.addEventListener('mouseleave', (e) => {
      if (e.clientY <= 0) triggerCartAlert();
    });
  };

  // 19. Contact Form & Concierge Booking Logic (contact.html) — Lưu DB thật
  const contactForm = document.getElementById('contact-form');
  if (contactForm) {
    contactForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = contactForm.querySelector('button[type="submit"]');

      // Lấy dữ liệu form
      const fullName = contactForm.querySelector('input[name="name"], input[placeholder*="tên"], input[placeholder*="Họ"]')?.value.trim()
        || contactForm.querySelector('input[type="text"]')?.value.trim() || '';
      const email = contactForm.querySelector('input[name="email"], input[type="email"]')?.value.trim() || '';
      const phone = contactForm.querySelector('input[name="phone"], input[type="tel"]')?.value.trim() || '';
      const service = contactForm.querySelector('select')?.value || 'Tư vấn chung';
      const message = contactForm.querySelector('textarea')?.value.trim() || '';

      if (!fullName || !email) {
        window.showLuxuryAlert({ title: 'Lưu Ý', message: 'Vui lòng nhập họ tên và email.', type: 'warning' });
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang gửi yêu cầu...';
      }

      try {
        const res = await fetch('/api/v1/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fullName, email, phone, service, message })
        });
        const data = await res.json();

        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = 'Gửi Yêu Cầu Tư Vấn VIP <i class="fa-solid fa-paper-plane"></i>';
        }

        if (data.status === 'success') {
          contactForm.reset();
          window.showLuxuryAlert({
            title: 'Đã Tiếp Nhận Lịch Hẹn',
            message: `Cảm ơn <strong>${fullName}</strong>! Yêu cầu tư vấn đã được lưu vào hệ thống.<br>Chuyên viên VIP sẽ liên hệ trong vòng 30 phút.`,
            type: 'success',
            btnText: 'Hoàn Tất'
          });
        } else {
          window.showLuxuryAlert({ title: 'Lỗi', message: data.message, type: 'warning' });
        }
      } catch (err) {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = 'Gửi Yêu Cầu Tư Vấn VIP <i class="fa-solid fa-paper-plane"></i>';
        }
        window.showLuxuryAlert({ title: 'Lỗi Kết Nối', message: 'Không thể gửi yêu cầu. Vui lòng thử lại.', type: 'warning' });
      }
    });
  }

  // 20. Newsletter Subscription Handler (All Footers)
  document.querySelectorAll('.newsletter-box button').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const input = btn.closest('.newsletter-box')?.querySelector('input');
      const val = input ? input.value.trim() : '';
      if (!val || !val.includes('@')) {
        window.showLuxuryAlert({
          title: 'Lưu Ý',
          message: 'Vui lòng nhập địa chỉ email hợp lệ để nhận ưu đãi VIP!',
          type: 'warning'
        });
        return;
      }
      if (input) input.value = '';
      window.showLuxuryAlert({
        title: 'Đăng Ký Thành Công',
        message: 'Cảm ơn Quý khách! Email <strong>' + val + '</strong> đã được đưa vào danh sách khách hàng đặc quyền nhận lookbook và ưu đãi sớm nhất từ AURALIÈ.',
        type: 'success',
        btnText: 'Đã Hiểu'
      });
    });
  });

  // 21. Wishlist Actions (wishlist.html)
  const addAllWishlistBtn = document.querySelector('a[href="cart.html"].btn-primary-luxury');
  if (addAllWishlistBtn && (window.location.pathname.includes('wishlist.html') || document.querySelector('.fashion-card [title="Bỏ yêu thích"]'))) {
    addAllWishlistBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      if (!await window.Commerce.requireUser('cart.html')) return;
      const cards = document.querySelectorAll('.fashion-card');
      if (cards.length === 0) {
        window.showLuxuryAlert({
          title: 'Danh Sách Trống',
          message: 'Danh sách yêu thích của quý khách hiện đang trống!',
          type: 'warning',
          autoCloseMs: 2000
        });
        return;
      }
      cards.forEach((card, idx) => {
        const titleElem = card.querySelector('.card-title, h3, h4');
        const priceElem = card.querySelector('.card-price, .price');
        const imgElem = card.querySelector('img');
        const catElem = card.querySelector('.card-category');

        const name = titleElem ? titleElem.textContent.trim() : 'Sản Phẩm AURALIÈ';
        let price = 12500000;
        if (priceElem) {
          const num = parseInt(priceElem.textContent.replace(/\D/g, ''), 10);
          if (!isNaN(num) && num > 0) price = num;
        }
        const img = imgElem ? imgElem.getAttribute('src') : 'assets/card_1.jpg';
        const category = catElem ? catElem.textContent.trim() : 'Haute Couture';

        const cart = window.getCart();
        const existing = cart.find(item => item.name === name);
        if (existing) {
          existing.qty += 1;
        } else {
          cart.push({
            id: 'wl-' + idx + '-' + Date.now(),
            name,
            category,
            price,
            img,
            size: 'M',
            color: 'Đen Tuyền',
            qty: 1
          });
        }
        window.saveCart(cart);
      });

      window.showLuxuryAlert({
        title: 'Chuyển Vào Giỏ Hàng Thành Công',
        message: `Đã chuyển toàn bộ ${cards.length} sản phẩm từ danh sách yêu thích vào giỏ hàng!`,
        type: 'success',
        btnText: 'Đến Giỏ Hàng',
        redirectUrl: 'cart.html',
        autoCloseMs: 2500
      });
    });
  }

  // Wishlist card buttons
  document.querySelectorAll('.fashion-card [title="Bỏ yêu thích"]').forEach(heartBtn => {
    heartBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const card = heartBtn.closest('.fashion-card');
      if (card) {
        card.style.transition = 'all 0.4s ease';
        card.style.opacity = '0';
        card.style.transform = 'scale(0.8)';
        setTimeout(() => {
          card.remove();
          const remainingCards = document.querySelectorAll('.fashion-card');
          const remainingCount = remainingCards.length;

          // Update header badges
          document.querySelectorAll('a[href="wishlist.html"] .badge-count').forEach(b => {
            b.textContent = remainingCount;
          });

          // Update wishlist title
          const titleElem = document.querySelector('.section-title');
          if (titleElem && window.location.pathname.includes('wishlist.html')) {
            titleElem.textContent = `Danh Sách Yêu Thích (${remainingCount} Sản Phẩm)`;
          }

          if (remainingCount === 0) {
            const grid = document.querySelector('.product-grid-3col');
            if (grid) {
              grid.innerHTML = `
                <div style="grid-column: 1 / -1; text-align: center; padding: 4rem 1rem;">
                  <i class="fa-regular fa-heart" style="font-size: 3.5rem; color: #ccc; margin-bottom: 1.5rem;"></i>
                  <h3 style="font-family: var(--font-serif); font-size: 1.4rem; color: var(--primary-dark); margin-bottom: 0.5rem;">Danh Sách Yêu Thích Trống</h3>
                  <p style="color: var(--text-muted); margin-bottom: 2rem;">Quý khách chưa lưu sản phẩm nào vào danh sách yêu thích.</p>
                  <a href="index.html#catalog" class="btn-primary-luxury">Khám Phá Bộ Sưu Tập</a>
                </div>
              `;
            }
            if (addAllWishlistBtn) {
              addAllWishlistBtn.style.display = 'none';
            }
          }

          window.showLuxuryAlert({
            title: 'Đã Cập Nhật Yêu Thích',
            message: 'Đã xóa sản phẩm khỏi danh sách yêu thích của quý khách.',
            type: 'warning',
            autoCloseMs: 2000
          });
        }, 350);
      }
    });
  });

  // 22. Mobile Bottom Navigation & Scroll-Spy Controller
  function initMobileBottomNav() {
    const bottomNav = document.querySelector('.m-bottom-nav');
    if (!bottomNav) return;

    const navItems = bottomNav.querySelectorAll('.m-nav-item');
    if (navItems.length === 0) return;

    let isUserClicking = false;
    let clickTimeout = null;

    const setActiveTab = (tabKey) => {
      navItems.forEach(item => {
        const itemTab = item.getAttribute('data-tab');
        if (itemTab === tabKey) {
          item.classList.add('active');
        } else {
          item.classList.remove('active');
        }
      });
    };

    // Determine current page
    const pathname = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    const isHomePage = pathname === '/' || pathname.endsWith('index.html') || pathname.endsWith('/');

    // Initial page active state
    if (pathname.includes('cart.html')) {
      setActiveTab('cart');
    } else if (pathname.includes('collections.html')) {
      setActiveTab('collections');
    } else if (pathname.includes('contact.html')) {
      setActiveTab('contact');
    } else if (isHomePage) {
      if (hash === '#catalog') {
        setActiveTab('catalog');
      } else {
        setActiveTab('home');
      }
    }

    // Click / Tap Handler: "hoặc nhấn vào nút nào thì sáng nút đó"
    navItems.forEach(item => {
      item.addEventListener('click', (e) => {
        const tabKey = item.getAttribute('data-tab');
        const href = item.getAttribute('href');

        // Immediately light up the clicked item
        setActiveTab(tabKey);

        // Smooth scroll if on home page and clicking home or catalog
        if (isHomePage) {
          if (tabKey === 'home' || href === 'index.html' || href === '#top') {
            e.preventDefault();
            isUserClicking = true;
            clearTimeout(clickTimeout);
            window.scrollTo({ top: 0, behavior: 'smooth' });
            try { history.replaceState(null, null, 'index.html'); } catch (err) {}
            clickTimeout = setTimeout(() => { isUserClicking = false; }, 900);
          } else if (tabKey === 'catalog' || (href && href.includes('#catalog'))) {
            e.preventDefault();
            const catalogElem = document.getElementById('catalog');
            if (catalogElem) {
              isUserClicking = true;
              clearTimeout(clickTimeout);
              catalogElem.scrollIntoView({ behavior: 'smooth' });
              try { history.replaceState(null, null, '#catalog'); } catch (err) {}
              clickTimeout = setTimeout(() => { isUserClicking = false; }, 900);
            }
          }
        }
      });
    });

    // Scroll-Spy: "lướt tới giao diện nào thì sáng nút đó thôi"
    if (isHomePage) {
      const catalogSection = document.getElementById('catalog');
      const journalSection = document.getElementById('home-journal-grid') || document.querySelector('.page-section[style*="FAF7F2"]');

      const onScroll = () => {
        if (isUserClicking) return; // Prevent overriding while scrolling from a click

        const scrollY = window.scrollY || window.pageYOffset;
        const viewportHeight = window.innerHeight;
        const pageHeight = document.documentElement.scrollHeight;

        // Near footer / showroom / contact
        if (scrollY + viewportHeight >= pageHeight - 140) {
          setActiveTab('contact');
          return;
        }

        // Section boundaries with comfortable trigger offsets
        const catalogTop = catalogSection ? (catalogSection.offsetTop - 200) : 750;
        const journalTop = journalSection ? (journalSection.offsetTop - 250) : 2200;

        if (scrollY < catalogTop) {
          setActiveTab('home');
        } else if (scrollY >= catalogTop && scrollY < journalTop) {
          setActiveTab('catalog');
        } else if (scrollY >= journalTop) {
          setActiveTab('collections');
        }
      };

      let ticking = false;
      window.addEventListener('scroll', () => {
        if (!ticking) {
          window.requestAnimationFrame(() => {
            onScroll();
            ticking = false;
          });
          ticking = true;
        }
      }, { passive: true });

      // Initial check
      setTimeout(onScroll, 120);
    }
  }

  function initBannerTracking() {
    if (!window.AuralieTracking) return;
    const banners = document.querySelectorAll('.d-hero-banner, .promo-widget, [data-banner-id]');
    if (!banners.length) return;

    const seen = new Set();
    const emitBannerView = (el, idx) => {
      const bannerId = el.getAttribute('data-banner-id') || (el.classList.contains('d-hero-banner') ? 'hero-banner' : `promo-widget-${idx}`);
      if (seen.has(bannerId)) return;
      seen.add(bannerId);
      const titleEl = el.querySelector('h1, h2, h3, h4, .promo-title');
      window.AuralieTracking.track('banner_view', {
        properties: {
          banner_id: bannerId,
          banner_title: titleEl ? titleEl.textContent.trim().slice(0, 80) : bannerId
        },
        dedupeKey: `banner-view-${bannerId}`
      });
    };

    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const idx = Array.from(banners).indexOf(entry.target);
            emitBannerView(entry.target, idx);
            obs.unobserve(entry.target);
          }
        });
      }, { threshold: 0.4 });
      banners.forEach((b) => obs.observe(b));
    } else {
      banners.forEach((b, idx) => emitBannerView(b, idx));
    }

    banners.forEach((el, idx) => {
      el.addEventListener('click', (e) => {
        const target = e.target.closest('a, button');
        if (!target) return;
        const bannerId = el.getAttribute('data-banner-id') || (el.classList.contains('d-hero-banner') ? 'hero-banner' : `promo-widget-${idx}`);
        window.AuralieTracking.track('banner_click', {
          properties: {
            banner_id: bannerId,
            cta_text: target.textContent.trim().slice(0, 60),
            cta_href: target.getAttribute('href') || null
          },
          dedupeKey: `banner-click-${bannerId}`
        });
      });
    });
  }

  initMobileBottomNav();
  initAbandonedCartNotification();
  initBannerTracking();

  // ==============================================================
  // SIDEBAR ACCORDION COLLAPSIBLE HANDLER (CÁCH 3)
  // ==============================================================
  function initSidebarAccordion() {
    const accordionHeaders = document.querySelectorAll('.widget-header-accordion');
    accordionHeaders.forEach(header => {
      if (header.dataset.hasAccordion) return;
      header.dataset.hasAccordion = 'true';
      header.addEventListener('click', () => {
        const targetId = header.getAttribute('data-accordion');
        const targetContent = document.getElementById(targetId);
        if (targetContent) {
          const isCollapsed = targetContent.classList.toggle('is-collapsed');
          header.classList.toggle('collapsed', isCollapsed);
        }
      });
    });
  }

  initSidebarAccordion();

});




