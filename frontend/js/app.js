// AURALIÈ Haute Couture - Core Storefront & Catalog Logic
const AURALIE_CART_LEGACY_KEY = 'auralie_cart';
const AURALIE_CART_GUEST_KEY = 'auralie_cart:guest';
const AURALIE_CART_USER_PREFIX = 'auralie_cart:user:';

// Giỏ hàng thuộc về từng tài khoản; các khóa cũ được đọc một lần để chuyển dữ liệu.
window.AuralieCartStorage = {
  userId(user = null) {
    if (user?.id) return String(user.id);
    try {
      const sessionUser = JSON.parse(sessionStorage.getItem('auralie_user') || 'null');
      if (sessionUser?.id) return String(sessionUser.id);
    } catch (_) {}
    return sessionStorage.getItem('auralie_token') ? String(localStorage.getItem('userId') || '') : '';
  },
  key(userId) {
    return userId ? `${AURALIE_CART_USER_PREFIX}${userId}` : AURALIE_CART_GUEST_KEY;
  },
  read(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const normalized = window.Commerce?.normalizeCart ? window.Commerce.normalizeCart(parsed) : parsed;
      if (JSON.stringify(normalized) !== raw) localStorage.setItem(key, JSON.stringify(normalized));
      return normalized;
    } catch (_) { return []; }
  },
  write(key, cart) {
    const normalized = window.Commerce?.normalizeCart ? window.Commerce.normalizeCart(cart) : cart;
    localStorage.setItem(key, JSON.stringify(normalized));
    return normalized;
  },
  merge(target, incoming) {
    const merged = [...target];
    for (const item of incoming) {
      const existing = merged.find(value => (item.variantId && Number(value.variantId) === Number(item.variantId))
        || (!value.variantId && !item.variantId && Number(value.id) === Number(item.id)
          && value.name === item.name && value.size === item.size && value.color === item.color));
      if (existing) existing.qty = (Number(existing.qty) || 1) + (Number(item.qty) || 1);
      else merged.push(item);
    }
    return merged;
  },
  migrateToUser(user) {
    const userId = this.userId(user);
    if (!userId) return [];
    const targetKey = this.key(userId);
    let target = this.read(targetKey);
    const guest = this.read(AURALIE_CART_GUEST_KEY);
    const legacy = this.read(AURALIE_CART_LEGACY_KEY);
    if (guest.length || legacy.length) {
      target = this.merge(target, this.merge(guest, legacy));
      this.write(targetKey, target);
      localStorage.removeItem(AURALIE_CART_GUEST_KEY);
      localStorage.removeItem(AURALIE_CART_LEGACY_KEY);
    }
    return target;
  },
  migrateActiveLegacyCart() {
    const userId = this.userId();
    if (!userId) return;
    const legacy = this.read(AURALIE_CART_LEGACY_KEY);
    if (!legacy.length) return;
    const targetKey = this.key(userId);
    this.write(targetKey, this.merge(this.read(targetKey), legacy));
    localStorage.removeItem(AURALIE_CART_LEGACY_KEY);
  },
  current() {
    return this.read(this.key(this.userId()));
  },
  saveCurrent(cart) {
    return this.write(this.key(this.userId()), cart);
  }
};

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-cat="tui-xach"], [data-tags~="phu-kien"]').forEach(element => {
    if (element.matches('li')) element.remove();
    else if (element.closest('li')) element.closest('li').remove();
    else element.remove();
  });
  document.querySelectorAll('.product-clickable .btn-add-cart').forEach(button => {
    button.innerHTML = '<i class="fa-solid fa-sliders"></i> Chọn Size / Màu';
  });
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
    return window.AuralieCartStorage.current();
  };

  window.saveCart = function(cart) {
    window.AuralieCartStorage.saveCurrent(cart);
    window.Commerce.cartChanged();
    window.updateCartBadge();
    if (typeof window.renderCartPage === 'function') window.renderCartPage();
  };

  window.addToCart = async function(product) {
    if (!product) return false;
    if (!await window.Commerce.requireUser('cart.html')) return false;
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
          price: variant.variant_price ?? item.price, img: item.images[0]?.image_url };
      } catch (error) {
        await Commerce.notify(error.message);
        return false;
      }
    }
    const cart = window.getCart();
    const { id, variantId, name, size, color } = product;
    const qty = Math.max(1, Number(product.qty) || 1);
    const price = Number(product.price);
    const img = product.img || product.image || '';
    const category = product.category || 'Haute Couture';
    const stockQuantity = Math.max(1, Number(product.stockQuantity ?? product.stock_quantity ?? 10));

    const existing = cart.find(item => Number(item.variantId) === Number(variantId) ||
      (!item.variantId && Number(item.id) === Number(id) && item.name === name && item.size === size && item.color === color));
    if (existing) {
      const nextQty = Number(existing.qty || 1) + qty;
      if (nextQty > stockQuantity) {
        await Commerce.notify(`Sản phẩm này chỉ còn ${stockQuantity} sản phẩm cho biến thể đã chọn.`);
        return false;
      }
      Object.assign(existing, { id, variantId, name, size, color, price, img, category });
      existing.stockQuantity = stockQuantity;
      existing.qty = nextQty;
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
        qty: Math.min(qty, stockQuantity),
        stockQuantity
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
      btnText: 'Đã Hiểu'
    });
    return true;
  };

  document.addEventListener('click', async (e) => {
    const addBtn = e.target.closest('.btn-add-cart');
    if (addBtn && !addBtn.getAttribute('onclick')) {
      if (addBtn.classList.contains('btn-explore-lookbook') || addBtn.closest('.lookbook-card') || (addBtn.textContent && addBtn.textContent.includes('Lookbook'))) {
        return;
      }
      e.preventDefault();
      const card = addBtn.closest('.fashion-card, .product-card, article');
      if (!card) return;
      if (card.dataset.locked === '1') {
        window.showLuxuryAlert?.({
          title: 'Sản phẩm đã bị khóa',
          message: 'Sản phẩm này hiện không còn được mở bán.',
          type: 'warning'
        });
        return;
      }
      if (card.classList.contains('product-clickable') && document.getElementById('product-detail-modal')) {
        addBtn.innerHTML = '<i class="fa-solid fa-sliders"></i> Chọn Size / Màu';
        openProductModal(card, 'tab-details');
        return;
      }
      const productId = Number(card.getAttribute('data-id') || 0);
      if (!productId) return;

      const titleElem = card.querySelector('.card-title, h3, h4');
      const priceElem = card.querySelector('.card-price, .price');
      const imgElem = card.querySelector('img');
      const catElem = card.querySelector('.card-category');
      let name = titleElem ? titleElem.textContent.trim() : '';
      let price = Number(card.getAttribute('data-price-raw') || 0);
      if (!price && priceElem) {
        const num = parseInt(priceElem.textContent.replace(/\D/g, ''), 10);
        if (!isNaN(num) && num > 0) price = num;
      }
      let img = imgElem ? imgElem.getAttribute('src') : 'assets/card_1.jpg';
      let category = catElem ? catElem.textContent.trim() : 'Haute Couture';
      let variantId = null;
      let size = null;
      let color = null;
      let stockQuantity = 10;

      try {
        const res = await fetch(`/api/v1/products/${productId}`);
        const json = await res.json();
        if (json.status === 'success' && json.data) {
          const prod = json.data;
          name = prod.name || name;
          img = prod.img || prod.image_url || img;
          category = prod.category || category;
          const variants = Array.isArray(prod.variants) ? prod.variants : [];
          if (variants.length > 1) {
            addBtn.innerHTML = '<i class="fa-solid fa-sliders"></i> Chọn Size / Màu';
            openProductModal(card, 'tab-details');
            return;
          }
          const picked = variants.find(v => Number(v.stock_quantity || 0) > 0) || variants[0];
          if (picked) {
            variantId = picked.id;
            size = picked.size || 'FreeSize';
            color = picked.color || 'Mặc định';
            price = Number(picked.variant_price ?? prod.price ?? price);
            stockQuantity = Number(picked.stock_quantity || 0);
          } else {
            price = Number(prod.price ?? price);
          }
        }
      } catch (_) {}

      window.addToCart({
        id: productId,
        productId,
        ...(variantId ? { variantId } : {}),
        name: name || `Sản phẩm #${productId}`,
        price,
        img,
        category,
        size: size || 'FreeSize',
        color: color || 'Mặc định',
        qty: 1,
        stockQuantity
      });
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
    if (gridLayout) gridLayout.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
    if (summarySidebar) summarySidebar.style.display = 'block';

    const totalQty = cart.reduce((sum, item) => sum + (item.qty || 1), 0);
    const selected = cart.filter(item => item.selected && !Commerce.isCartItemUnavailable(item));
    const subtotal = selected.reduce((sum, item) => sum + (Number(item.price) * (item.qty || 1)), 0);

    if (headerTitle) headerTitle.textContent = `Giỏ Hàng Của Bạn (${totalQty} Sản Phẩm)`;

    container.innerHTML = `<label class="cart-select-all"><input type="checkbox" id="cart-select-all" ${selected.length === cart.length ? 'checked' : ''} onchange="window.selectAllCart(this.checked)"> Chọn tất cả <span>Đã chọn ${selected.length} / ${cart.length} sản phẩm</span></label>` + cart.map((item, idx) => {
      const stockQuantity = Commerce.cartStockQuantity(item);
      const isOutOfStock = stockQuantity !== null && stockQuantity <= 0;
      const isInactive = item.isActive === false || Number(item.is_active) === 0;
      const isOverStock = stockQuantity !== null
        && stockQuantity > 0
        && stockQuantity < Math.max(1, Number(item.qty || 1));
      const isSelectionBlocked = Commerce.isCartItemUnavailable(item);
      const isHardLocked = isInactive || isOutOfStock;
      const lockMessage = isInactive
        ? 'Sản phẩm đã ngừng kinh doanh, không thể thanh toán.'
        : isOutOfStock
          ? 'Sản phẩm đã hết hàng, vui lòng xóa khỏi giỏ hoặc quay lại sau.'
          : isOverStock
            ? `Chỉ còn ${stockQuantity} sản phẩm, vui lòng giảm số lượng còn ${stockQuantity} để tiếp tục.`
            : 'Sản phẩm hiện không thể thanh toán.';
      return `
      <div class="cart-item-card${isHardLocked ? ' is-locked' : ''}${isOutOfStock ? ' is-out-of-stock' : ''}${isOverStock ? ' is-over-stock' : ''}" data-locked="${isSelectionBlocked ? '1' : '0'}" aria-disabled="${isHardLocked ? 'true' : 'false'}" style="display: flex; gap: 1.5rem; background: #ffffff; padding: 1.5rem; border-radius: 12px; border: 1px solid var(--border-light); align-items: center; justify-content: space-between; flex-wrap: wrap;">
        <div style="display: flex; gap: 1.25rem; align-items: center;">
          <input type="checkbox" class="cart-item-select" aria-label="Chọn ${window.Commerce.escape(item.name)}" ${isSelectionBlocked ? 'disabled' : ''} ${item.selected && !isSelectionBlocked ? 'checked' : ''} onchange="window.selectCartItem(${idx}, this.checked)">
          ${item.img ? `<img src="${Commerce.escape(item.img)}" alt="${Commerce.escape(item.name)}" style="width:90px;height:110px;object-fit:cover;border-radius:8px;">` : '<span class="product-image-placeholder" aria-label="Chưa có ảnh sản phẩm"></span>'}
          <div>
            <span class="card-category">${item.category || 'Haute Couture'}</span>
            <h3 style="font-family: var(--font-serif); font-size: 1.3rem; margin: 0.2rem 0;">${item.name}</h3>
            <p style="font-size: 0.85rem; color: var(--text-muted);">Size: <strong>${item.size || 'M'}</strong> | Màu: <strong>${item.color || 'Đen Lux'}</strong></p>
            <p style="font-size: 1.1rem; font-weight: 700; color: var(--primary-dark); margin-top: 0.4rem;">${Number(item.price).toLocaleString('en-US')} ₫</p>
            ${isSelectionBlocked
              ? `<p class="cart-locked-notice"><i class="fa-solid ${isOutOfStock ? 'fa-box-open' : 'fa-lock'}"></i> ${lockMessage}</p>`
              : `<p class="cart-stock-hint">Tối đa ${stockQuantity ?? 10} sản phẩm cho biến thể này</p>`}
          </div>
        </div>

        <div style="display: flex; align-items: center; gap: 1.5rem;">
          <div class="quantity-control" style="display: inline-flex; align-items: center; border: 1px solid var(--border-light); border-radius: 20px; padding: 0.15rem 0.4rem; background: #faf8f5;">
            <button ${isOutOfStock || isInactive ? 'disabled' : ''} onclick="window.changeCartQty(${idx}, -1)" style="background: none; border: none; cursor: ${isOutOfStock || isInactive ? 'not-allowed' : 'pointer'}; width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; font-weight: bold; font-size: 1.1rem; line-height: 1; color: var(--primary-dark);">-</button>
            <span style="font-size: 0.9rem; font-weight: 600; min-width: 24px; text-align: center; display: inline-flex; align-items: center; justify-content: center; font-variant-numeric: tabular-nums lining-nums;">${item.qty || 1}</span>
            <button ${isSelectionBlocked ? 'disabled' : ''} onclick="window.changeCartQty(${idx}, 1)" style="background: none; border: none; cursor: ${isSelectionBlocked ? 'not-allowed' : 'pointer'}; width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; font-weight: bold; font-size: 1.1rem; line-height: 1; color: var(--primary-dark);">+</button>
          </div>

          <button type="button" class="cart-delete-btn" onclick="window.removeCartItem(${idx})" aria-label="Xóa khỏi giỏ hàng" title="Xóa khỏi giỏ hàng">
            <i class="fa-regular fa-trash-can"></i>
          </button>
        </div>
      </div>
    `;
    }).join('') + `
      <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 1rem;">
        <a href="index.html#catalog" style="color: var(--primary-dark); text-decoration: none; font-weight: 600; font-size: 0.9rem;"><i class="fa-solid fa-arrow-left"></i> Tiếp Tục Mua Sắm</a>
        <button onclick="window.saveCart(window.getCart()); window.showLuxuryAlert({ title: 'Đã Cập Nhật', message: 'Giỏ hàng đã được đồng bộ thành công!', type: 'success', autoCloseMs: 2000 });" style="background: transparent; border: none; color: var(--text-muted); cursor: pointer; font-size: 0.85rem;"><i class="fa-solid fa-arrows-rotate"></i> Cập Nhật Giỏ Hàng</button>
      </div>
    `;

    if (subtotalElem) subtotalElem.textContent = subtotal.toLocaleString('en-US') + ' ₫';
    
    // Hiển thị giảm giá từ voucher điện tử trong Ví ưu đãi hoặc coupon hệ thống.
    const voucherDiscount = Number(window.appliedVoucherDiscount || 0);
    const couponDiscount = Number(window.appliedCouponDiscount || 0);
    const discountAmount = window.appliedVoucherId ? voucherDiscount : couponDiscount;
    const hasAppliedBenefit = Boolean(window.appliedVoucherId || discountAmount > 0);

    if (discountRow) discountRow.style.display = hasAppliedBenefit ? 'flex' : 'none';
    if (discountVal) discountVal.textContent = window.appliedVoucherFreeShipping && discountAmount <= 0
      ? 'Miễn phí vận chuyển'
      : '-' + discountAmount.toLocaleString('en-US') + ' ₫';
    const removeCouponBtnElem = document.getElementById('remove-coupon-btn');
    if (removeCouponBtnElem) removeCouponBtnElem.style.display = discountAmount > 0 ? 'inline-block' : 'none';
    
    const shippingFee = null;
    const shippingFeeElem = document.getElementById('cart-shipping-fee-val');
    if (shippingFeeElem) shippingFeeElem.textContent = shippingFee ? shippingFee.toLocaleString('en-US') + ' ₫' : 'Miễn phí';
    if (shippingFeeElem) shippingFeeElem.textContent = 'Miễn phí vận chuyển';
    const finalTotal = Math.max(0, subtotal - discountAmount);
    if (finalTotalVal) finalTotalVal.textContent = finalTotal.toLocaleString('en-US') + ' ₫';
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
    if (couponStatus) couponStatus.textContent = window.voucherMessage || window.couponMessage || '';
  };

  window.selectCartItem = function(index, checked) {
    const cart = window.getCart();
    if (cart[index]) {
      const isLocked = Commerce.isCartItemUnavailable(cart[index]);
      cart[index].selected = isLocked ? false : checked;
      window.saveCart(cart);
    }
  };
  window.selectAllCart = function(checked) {
    const cart = window.getCart();
    cart.forEach(item => {
      const isLocked = Commerce.isCartItemUnavailable(item);
      item.selected = isLocked ? false : checked;
    });
    window.saveCart(cart);
  };

  window.changeCartQty = function(index, delta) {
    const cart = window.getCart();
    if (cart[index]) {
      const isInactive = cart[index].isActive === false || Number(cart[index].is_active) === 0;
      const stockQuantity = Commerce.cartStockQuantity(cart[index]);
      const isOutOfStock = stockQuantity !== null && stockQuantity <= 0;
      if (isInactive || isOutOfStock) return;
      const prevQty = cart[index].qty || 1;
      const newQty = Math.max(1, prevQty + delta);
      const maxQty = Math.max(0, Number(stockQuantity ?? 10));
      if (newQty > maxQty) {
        void Commerce.notify(`Bạn chỉ có thể mua tối đa ${maxQty} sản phẩm cho biến thể này.`);
        return;
      }
      cart[index].qty = newQty;
      cart[index].isStockUnavailable = stockQuantity !== null && stockQuantity < newQty;
      if (cart[index].isStockUnavailable) cart[index].selected = false;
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
  if (document.getElementById('cart-items-container')) {
    void window.Commerce.refreshCartPrices();
  }
  if (document.getElementById('cart-voucher-wallet')) {
    void window.Commerce.loadVoucherWallet({ containerId: 'cart-voucher-wallet', selectId: 'cart-voucher-select' })
      .then(() => window.appliedVoucherId ? window.Commerce.refreshVoucher() : undefined)
      .catch(() => {});
  }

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
  const CATALOG_PAGE_SIZE = 15;
  let catalogRequest;
  const countActiveCatalogFilters = () => [
    catalogFilters.color,
    catalogFilters.size,
    catalogFilters.fit,
    catalogFilters.material,
    catalogFilters.minPrice || catalogFilters.maxPrice
  ].filter(Boolean).length;
  const updateMobileFilterToggle = () => {
    if (!mobileFilterToggle) return;
    const count = countActiveCatalogFilters();
    mobileFilterToggle.innerHTML = `<i class="fa-solid fa-sliders"></i><span>${count ? `Đang áp dụng: ${count} bộ lọc` : 'Lọc sản phẩm'}</span>`;
    mobileFilterToggle.setAttribute('aria-label', count ? `Đang áp dụng ${count} bộ lọc` : 'Mở bộ lọc sản phẩm');
  };
  window.getCatalogSearchContext = () => ({
    category: catalogCategory,
    search: catalogSearch,
    sort: catalogSort,
    ...catalogFilters
  });
  const catalogFacets = new Map();
  let filterRenderVersion = 0;
  const sizeLabels = { shoe: 'Cỡ giày', apparel: 'Cỡ quần áo' };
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
      title: 'Bộ Lọc Giày',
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
    const money = amount => Number(amount).toLocaleString('en-US') + ' ₫';

    // Danh sách các bộ lọc đang kích hoạt để hiển thị Chips
    const activeFiltersList = [];
    if (catalogFilters.color) activeFiltersList.push({ key: 'color', label: 'Màu', val: catalogFilters.color });
    if (catalogFilters.size) activeFiltersList.push({ key: 'size', label: sizeLabels[catalogFilters.sizeGroup] || 'Kích cỡ', val: catalogFilters.size === 'FreeSize' ? 'Một cỡ' : catalogFilters.size });
    if (catalogFilters.fit) activeFiltersList.push({ key: 'fit', label: 'Kiểu', val: catalogFilters.fit });
    if (catalogFilters.material) activeFiltersList.push({ key: 'material', label: 'Chất liệu', val: catalogFilters.material });
    if (catalogFilters.minPrice || catalogFilters.maxPrice) {
      activeFiltersList.push({ key: 'price', label: 'Giá', val: `${money(priceMin)} – ${money(priceMax)}` });
    }
    updateMobileFilterToggle();

    const buildHTML = (isMobile = false) => {
      let html = `
        <div class="dynamic-filter-header">
          <h3 class="dynamic-filter-title">
            <i class="fa-solid ${config.icon || 'fa-sliders'}"></i> ${config.title}
          </h3>
          ${activeFiltersList.length > 0 ? `
            <button type="button" class="clear-all-filters-btn" title="Xóa tất cả bộ lọc">
              <i class="fa-solid fa-rotate-left"></i> Xóa tất cả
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
                    <label>Từ (₫)<input type="text" inputmode="numeric" data-format-number="thousands" min="0" max="${maxPrice}" step="1" value="${priceMin}" data-price-input="min"></label>
                    <label>Đến (₫)<input type="text" inputmode="numeric" data-format-number="thousands" min="0" max="${maxPrice}" step="1" value="${priceMax}" data-price-input="max"></label>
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
        Commerce.initFormattedNumberInputs(price);
        const readNumber = value => Commerce.parseFormattedNumber(value);
        const clamps = (value, edge) => value === '' || !Number.isFinite(readNumber(value)) ? edge : Math.min(maxPrice, Math.max(0, Math.round(readNumber(value))));
        const low = price.querySelector('[data-price-input="min"]');
        const high = price.querySelector('[data-price-input="max"]');
        const from = price.querySelector('[data-price-slider="min"]');
        const to = price.querySelector('[data-price-slider="max"]');
        const syncPrice = () => {
          const lowValue = clamps(low.value, 0);
          const highValue = clamps(high.value, maxPrice);
          from.value = lowValue;
          to.value = highValue;
          price.style.setProperty('--price-start', lowValue / maxPrice * 100 + '%');
          price.style.setProperty('--price-end', highValue / maxPrice * 100 + '%');
          from.style.zIndex = highValue === maxPrice ? '3' : '1';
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
    updateMobileFilterToggle();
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
    if (window.__auralieVisualSearch?.imageData && typeof window.runVisualSearch === 'function') {
      return window.runVisualSearch();
    }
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
        const catalogTitleWrapper = document.querySelector('.content-title-wrapper');
        catalogTitleWrapper?.classList.remove('visual-search-header');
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
            catalogSubtitle.textContent = `Hiển thị ${start}–${end} / ${pg.total} sản phẩm`;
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

        grid.innerHTML = displayProducts.map(p => {
          return `
          <article class="fashion-card product-clickable"
            data-id="${p.id}" 
            data-cat="${p.catSlug || 'vest-blazer'}" 
            data-title="${p.name}" 
            data-category="${p.category || 'Haute Couture'}" 
            data-price="${Number(p.price).toLocaleString('en-US')} ₫" 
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
                  <i class="fa-solid fa-sliders"></i> Chọn Size / Màu
                </button>
              </div>
            </div>
            <div class="card-body">
              <div>
                <span class="card-category">${p.category || 'Haute Couture'}</span>
                <h3 class="card-title">${p.name}</h3>
                <div class="card-product-facts">
                  <span title="Chất liệu"><i class="fa-solid fa-feather-pointed"></i> ${window.Commerce.escape(p.material || 'Chất liệu cao cấp')}</span>
                  <span title="Phom dáng"><i class="fa-solid fa-ruler-combined"></i> ${window.Commerce.escape(p.fit || 'Phom chuẩn AURALIE')}</span>
                </div>
              </div>
              <div class="card-price-row">
                <span class="card-price">${Number(p.price).toLocaleString('en-US')} ₫</span>
                <span class="card-rating open-reviews-btn" title="Xem ${p.reviewCount || 0} đánh giá"><i class="fa-solid fa-star"></i> ${p.reviewCount > 0 ? Number(p.rating).toFixed(1) : 'Mới'}</span>
              </div>
              <div class="card-stock-row">
                <span><i class="fa-solid fa-box-open"></i> ${Number(p.stock_quantity || 0) <= 3 ? 'Sắp hết hàng' : 'Còn hàng'}</span>
                <span>${Number(p.reviewCount || 0)} đánh giá</span>
              </div>
            </div>
          </article>
        `;
        }).join('');

        // Gán sự kiện click vào thẻ sản phẩm để mở modal
        grid.querySelectorAll('.product-clickable').forEach(card => {
          card.addEventListener('click', (e) => {
            if (e.target.closest('.btn-add-cart')) return;
            const pid = Number(card.getAttribute('data-id'));
            if (pid && window.AuralieTracking) {
              const title = card.getAttribute('data-title');
              const category = card.getAttribute('data-category');
              if (typeof catalogSearch === 'string' && catalogSearch.trim()) {
                window.AuralieTracking.track('search_result_click', {
                  productId: pid,
                  properties: { keyword: catalogSearch.trim(), title, category },
                  dedupeKey: `sclick:${pid}:${catalogSearch.trim()}`
                });
              }
              window.AuralieTracking.track('product_view', {
                productId: pid,
                properties: { category, title },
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

  const renderVisualSearchCard = product => {
    const escape = value => window.Commerce?.escape ? window.Commerce.escape(value) : String(value ?? '');
    const visualScore = Number(product.visualScore);
    const visualMatchLabel = Number.isFinite(visualScore)
      ? `Khớp hình ảnh ${Math.round(Math.max(0, Math.min(1, visualScore)) * 100)}%`
      : 'Khớp hình ảnh';
    return `
      <article class="fashion-card product-clickable visual-search-card"
        data-id="${Number(product.id) || 0}"
        data-cat="${escape(product.catSlug || 'vest-blazer')}"
        data-title="${escape(product.name)}"
        data-category="${escape(product.category || 'Haute Couture')}"
        data-price-raw="${Number(product.price) || 0}"
        data-rating="${Number(product.rating || 5).toFixed(1)}"
        data-reviews="${Number(product.reviewCount || 0)}"
        data-img="${escape(product.img || 'assets/card_1.jpg')}"
        data-desc="${escape(product.description || '')}"
        data-material="${escape(product.material || 'Chất liệu cao cấp')}"
        data-fit="${escape(product.fit || 'Phom chuẩn AURALIE')}"
        data-hardware="${escape(product.hardware || '')}"
        data-origin="${escape(product.origin || '')}">
        <div class="card-img-wrap">
          <img src="${escape(product.img || 'assets/card_1.jpg')}" alt="${escape(product.name)}" loading="lazy">
          <span class="card-tag visual-match-tag"><i class="fa-solid fa-wand-magic-sparkles"></i> ${visualMatchLabel}</span>
          <div class="card-quick-actions"><button type="button" class="btn-add-cart"><i class="fa-solid fa-sliders"></i> Chọn Size / Màu</button></div>
        </div>
        <div class="card-body">
          <span class="card-category">${escape(product.category || 'Haute Couture')}</span>
          <h3 class="card-title">${escape(product.name)}</h3>
          <div class="card-product-facts">
            <span><i class="fa-solid fa-feather-pointed"></i> ${escape(product.material || 'Chất liệu cao cấp')}</span>
            <span><i class="fa-solid fa-ruler-combined"></i> ${escape(product.fit || 'Phom chuẩn AURALIE')}</span>
          </div>
          <div class="card-price-row"><span class="card-price">${Number(product.price || 0).toLocaleString('en-US')} ₫</span><span class="card-rating"><i class="fa-solid fa-star"></i> ${product.reviewCount ? Number(product.rating || 0).toFixed(1) : 'Mới'}</span></div>
          <div class="card-stock-row"><span><i class="fa-solid fa-box-open"></i> ${Number(product.stock_quantity || 0) <= 3 ? 'Sắp hết hàng' : 'Còn hàng'}</span><span>${Number(product.reviewCount || 0)} đánh giá</span></div>
        </div>
      </article>`;
  };

  const applyVisualSearchCategory = meta => {
    const detectedCategory = String(meta?.detectedCategory || '').trim().toLowerCase();
    if (!detectedCategory || detectedCategory === 'all') return false;

    const confidence = Number(meta?.categoryConfidence);
    const threshold = Number(meta?.categoryThreshold);
    if (Number.isFinite(confidence) && Number.isFinite(threshold) && confidence < threshold) return false;
    if (catalogCategory === detectedCategory) return false;

    // Hành vi giống khi người dùng tự chọn một danh mục: chỉ giữ bộ lọc
    // thuộc danh mục ảnh vừa nhận diện, không để size/fit/material cũ làm
    // kết quả giày bị rỗng.
    catalogCategory = detectedCategory;
    catalogSearch = '';
    catalogFilters = { ...defaultCatalogFilters };
    appliedCatalogFilters = { ...catalogFilters };

    document.querySelectorAll('.category-list a[data-cat]').forEach(link => {
      link.classList.toggle('active', link.dataset.cat === detectedCategory);
    });
    void window.renderCategoryFilters(detectedCategory);
    return true;
  };

  const visualCategoryLabel = (meta = {}) => {
    const labels = {
      'giay-phu-kien': 'Giày',
      'vest-blazer': 'Áo vest & blazer',
      'vay-dam': 'Váy đầm',
      'tui-xach': 'Túi xách'
    };
    const slug = String(meta.detectedCategory || '').trim().toLowerCase();
    return labels[slug] || String(meta.detectedCategoryName || '').trim() || 'Thời trang';
  };

  const renderVisualSearchContext = meta => {
    const titleWrapper = document.querySelector('.content-title-wrapper');
    const state = window.__auralieVisualSearch;
    if (!titleWrapper || !state?.imageData) return;
    titleWrapper.querySelector('.visual-search-context')?.remove();
    const escape = value => window.Commerce?.escape ? window.Commerce.escape(value) : String(value ?? '');
    const categoryLabel = visualCategoryLabel(meta);
    const categoryKnown = Boolean(meta?.detectedCategory || meta?.detectedCategoryName);
    const context = document.createElement('div');
    context.className = 'visual-search-context';
    context.innerHTML = `
      <img class="visual-search-preview" src="${escape(state.imageData)}" alt="Ảnh đang tìm kiếm">
      <div class="visual-search-context-info">
        <div class="visual-search-context-file">Ảnh tìm kiếm của bạn</div>
        <span class="visual-search-category-chip ${categoryKnown ? '' : 'is-pending'}">
          <i class="fa-solid ${categoryKnown ? 'fa-circle-check' : 'fa-spinner fa-spin'}"></i>
          ${categoryKnown ? `Đã nhận diện: ${escape(categoryLabel)}` : 'Đang nhận diện ảnh'}
        </span>
      </div>
      <button type="button" class="visual-search-change-btn" id="visual-search-change-btn">
        <i class="fa-solid fa-camera-rotate"></i> Đổi ảnh
      </button>
    `;
    titleWrapper.appendChild(context);
    context.querySelector('#visual-search-change-btn')?.addEventListener('click', () => {
      window.openAIImageSearchModal?.();
    });
  };

  window.renderVisualSearchResults = function(products = [], meta = {}) {
    const hadPreviousSearchContext = catalogCategory !== 'all'
      || Boolean(catalogSearch)
      || Object.values(catalogFilters).some(Boolean);
    const categoryChanged = applyVisualSearchCategory(meta);
    if (categoryChanged && hadPreviousSearchContext && window.__auralieVisualSearch?.imageData) {
      // Kết quả vừa nhận có thể đã bị lọc bởi danh mục/bộ lọc cũ. Gọi lại một
      // lần với danh mục ảnh mới để không hiển thị danh sách rỗng do filter cũ.
      void window.runVisualSearch();
      return;
    }
    const grid = document.getElementById('product-grid-container');
    const paginationEl = document.getElementById('catalog-pagination');
    if (!grid) return;
    const list = Array.isArray(products) ? products : [];
    const vectorUnavailable = meta?.mode === 'VECTOR_NOT_CONFIGURED';
    const vectorConnectionError = meta?.mode === 'VECTOR_UNAVAILABLE';
    const vectorFilterNoMatch = meta?.mode === 'VECTOR_NO_FILTER_MATCH';
    const vectorLowConfidence = meta?.mode === 'VECTOR_LOW_CONFIDENCE';
    const title = document.getElementById('catalog-title');
    const subtitle = document.getElementById('catalog-subtitle');
    const titleWrapper = document.querySelector('.content-title-wrapper');
    titleWrapper?.classList.add('visual-search-header');
    renderVisualSearchContext(meta);
    if (title) title.textContent = 'Kết quả tìm bằng hình ảnh';
    if (subtitle) subtitle.innerHTML = list.length
      ? `Tìm thấy <strong>${list.length}</strong> sản phẩm tương tự · Đã kết hợp bộ lọc hiện tại <button type="button" class="visual-search-clear-btn" id="visual-search-clear-btn"><i class="fa-solid fa-xmark"></i> Xóa tìm ảnh</button>`
      : `${vectorConnectionError ? 'Không kết nối được tới dịch vụ Image Embedding' : (vectorUnavailable ? 'Tìm kiếm vector hình ảnh chưa được cấu hình' : (vectorLowConfidence ? 'Không có sản phẩm đạt ngưỡng tương đồng' : 'Không có sản phẩm hình ảnh phù hợp với bộ lọc hiện tại'))} <button type="button" class="visual-search-clear-btn" id="visual-search-clear-btn"><i class="fa-solid fa-xmark"></i> Xóa tìm ảnh</button>`;
    grid.innerHTML = list.length
      ? list.map(renderVisualSearchCard).join('')
      : `<div class="visual-search-empty"><i class="fa-solid ${vectorUnavailable || vectorConnectionError || vectorFilterNoMatch || vectorLowConfidence ? 'fa-triangle-exclamation' : 'fa-image'}"></i><h3>${vectorConnectionError ? 'Dịch vụ nhận diện ảnh đang mất kết nối' : (vectorUnavailable ? 'Chưa thể nhận diện ảnh để tìm kiếm' : (vectorLowConfidence ? 'Không tìm thấy kết quả đủ tương đồng' : (vectorFilterNoMatch ? 'Bộ lọc không còn mẫu tương tự' : 'Chưa tìm thấy mẫu tương tự')))}</h3><p>${vectorConnectionError ? 'Vui lòng thử lại sau ít giây.' : (vectorUnavailable ? 'Hệ thống chưa có Image Embedding/Qdrant nên không trả về sản phẩm đoán sai nhóm. Hãy cấu hình vector hoặc thêm từ khóa như “giày”.' : (vectorLowConfidence ? 'Ảnh không đạt ngưỡng tin cậy hiện tại. Hãy dùng ảnh rõ hơn, chụp gần sản phẩm hoặc thử danh mục khác.' : (vectorFilterNoMatch ? 'Hãy nới khoảng giá hoặc bộ lọc để xem các mẫu vẫn tương đồng với ảnh.' : 'Hãy thử ảnh rõ hơn hoặc nới bộ lọc màu, size, chất liệu.')))}</p></div>`;
    if (paginationEl) window.Commerce?.renderPagination?.(paginationEl, null);
    grid.querySelectorAll('.product-clickable').forEach(card => {
      card.addEventListener('click', event => {
        if (event.target.closest('.btn-add-cart')) return;
        if (typeof openProductModal === 'function') openProductModal(card);
      });
    });
    document.getElementById('visual-search-clear-btn')?.addEventListener('click', () => {
      window.clearVisualSearch();
      catalogCategory = 'all';
      catalogSearch = '';
      catalogFilters = { ...defaultCatalogFilters };
      appliedCatalogFilters = { ...catalogFilters };
      document.querySelectorAll('.category-list a[data-cat]').forEach(link => {
        link.classList.toggle('active', link.dataset.cat === 'all');
      });
      void window.renderCategoryFilters('all');
      window.loadCatalogProducts('all', '');
    });
  };

  window.clearVisualSearch = function() {
    window.__auralieVisualSearch = null;
    document.querySelector('.content-title-wrapper')?.classList.remove('visual-search-header');
    document.querySelector('.visual-search-context')?.remove();
    const title = document.getElementById('catalog-title');
    if (title) title.textContent = 'Bộ Sưu Tập Nổi Bật';
    const subtitle = document.getElementById('catalog-subtitle');
    if (subtitle) subtitle.textContent = 'Đang hiển thị bộ sưu tập sản phẩm';
  };

  window.activateVisualSearch = function(imageData, envelope = {}) {
    window.__auralieVisualSearch = { imageData, meta: envelope.meta || {} };
    window.renderVisualSearchResults(envelope.data || [], envelope.meta || {});
  };

  window.runVisualSearch = async function() {
    const state = window.__auralieVisualSearch;
    const grid = document.getElementById('product-grid-container');
    if (!state?.imageData || !grid) return;
    const context = window.getCatalogSearchContext();
    const paginationEl = document.getElementById('catalog-pagination');
    grid.innerHTML = `<div class="visual-search-loading"><i class="fa-solid fa-spinner fa-spin"></i><p>Đang đối chiếu vector hình ảnh và áp dụng bộ lọc...</p></div>`;
    if (paginationEl) paginationEl.hidden = true;
    try {
      const response = await fetch('/api/v1/products/visual-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageData: state.imageData, ...context, limit: CATALOG_PAGE_SIZE })
      });
      const envelope = await response.json();
      if (!response.ok || envelope.status !== 'success') throw new Error(envelope.message || 'Không thể tìm kiếm bằng hình ảnh.');
      state.meta = envelope.meta || {};
      window.renderVisualSearchResults(envelope.data || [], envelope.meta || {});
    } catch (error) {
      grid.innerHTML = `<div class="visual-search-empty"><i class="fa-solid fa-triangle-exclamation"></i><h3>Không thể tìm kiếm bằng hình ảnh</h3><p>${window.Commerce?.escape(error.message || 'Vui lòng thử lại.')}</p></div>`;
    }
  };

  const PRODUCT_VISIBILITY_POLL_MS = 60_000;
  let customerVisibilitySyncBusy = false;
  const syncCustomerProductVisibility = async () => {
    if (customerVisibilitySyncBusy) return;
    const cards = [...document.querySelectorAll('.product-clickable[data-id]')];
    if (!cards.length) return;
    customerVisibilitySyncBusy = true;
    let catalogChanged = false;
    try {
      await Promise.all(cards.map(async card => {
        try {
          const response = await fetch(`/api/v1/products/${Number(card.dataset.id)}?visibilityCheck=${Date.now()}`, { cache: 'no-store' });
          const json = await response.json();
          if (response.ok && json?.status === 'success' && Number(json.data?.is_active) === 0) {
            catalogChanged = catalogChanged || Boolean(card.closest('#product-grid-container'));
            card.remove();
          }
        } catch (_) {
          // Không ẩn thẻ chỉ vì một lần kiểm tra mạng tạm thời thất bại.
        }
      }));
      if (catalogChanged && document.getElementById('product-grid-container')) {
        void window.loadCatalogProducts(catalogCategory, catalogSearch, catalogPage);
      }
    } finally {
      customerVisibilitySyncBusy = false;
    }
  };

  if (document.getElementById('product-grid-container')) {
    window.setInterval(() => { void syncCustomerProductVisibility(); }, PRODUCT_VISIBILITY_POLL_MS);
  }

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
        window.clearVisualSearch?.();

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

  // Tự động kiểm tra tham số URL search / product khi người dùng chuyển từ trang khác hoặc chatbot AI
  const urlParams = new URLSearchParams(window.location.search);
  const initialSearch = urlParams.get('search');
  const initialProductId = Number(urlParams.get('product') || 0);
  if (initialSearch) {
    window.loadCatalogProducts('all', initialSearch);
    allSearchInputs.forEach(inp => inp.value = initialSearch);
  } else {
    window.loadCatalogProducts('all');
  }
  window.loadCategoryCounts();
  if (initialProductId > 0) {
    setTimeout(() => { void window.openProductById?.(initialProductId); }, 150);
  }

  // ====================================================================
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

      grid.innerHTML = products.map(p => {
        return `
        <article class="fashion-card product-clickable"
          data-id="${p.id}" 
          data-cat="${p.catSlug || 'vest-blazer'}" 
          data-title="${p.name}" 
          data-category="${p.category || 'Haute Couture'}" 
          data-price="${Number(p.price).toLocaleString('en-US')} ₫" 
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
                  <i class="fa-solid fa-sliders"></i> Chọn Size / Màu
              </button>
            </div>
          </div>
          <div class="card-body">
            <div>
              <span class="card-category" style="color: var(--accent-gold); font-size: 0.75rem; font-weight: 700; text-transform: uppercase;">
                ${p.category || 'Haute Couture'}
              </span>
              <h3 class="card-title" style="font-size: 1.05rem; margin-top: 0.25rem;">${p.name}</h3>
              <div class="card-product-facts">
                <span><i class="fa-solid fa-feather-pointed"></i> ${window.Commerce.escape(p.material || 'Chất liệu cao cấp')}</span>
                <span><i class="fa-solid fa-ruler-combined"></i> ${window.Commerce.escape(p.fit || 'Phom chuẩn AURALIE')}</span>
              </div>
            </div>
            <div class="card-price-row" style="margin-top: 0.8rem;">
              <span class="card-price" style="font-size: 1.1rem;">${Number(p.price).toLocaleString('en-US')} ₫</span>
              <span class="card-rating open-reviews-btn" title="Xem đánh giá"><i class="fa-solid fa-star"></i> ${p.reviewCount > 0 ? Number(p.rating).toFixed(1) : 'Mới'}</span>
            </div>
            <div class="card-stock-row">
              <span><i class="fa-solid fa-box-open"></i> ${Number(p.stock_quantity || 0) <= 3 ? 'Sắp hết hàng' : 'Còn hàng'}</span>
              <span>${Number(p.reviewCount || 0)} đánh giá</span>
            </div>
          </div>
        </article>
      `;
      }).join('');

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

  // 8. Compact policy footer into two balanced groups on desktop.
  // Keep the original links and accordion behavior, but avoid a tall single list.
  const compactPolicyFooters = () => {
    document.querySelectorAll('.d-footer .footer-grid').forEach(grid => {
      const policyColumn = [...grid.querySelectorAll(':scope > .footer-col')].find(column => {
        const title = column.querySelector(':scope > h4')?.textContent?.trim().toLowerCase() || '';
        return title.includes('chính sách');
      });
      const list = policyColumn?.querySelector(':scope > .footer-links');
      if (!list || list.dataset.compacted === '1') return;

      const items = [...list.children].filter(item => item.tagName === 'LI');
      if (items.length < 4) return;

      const wrapper = document.createElement('div');
      wrapper.className = 'footer-policy-columns accordion-content';
      wrapper.dataset.compacted = '1';

      const groups = [
        { title: 'Mua sắm', items: items.slice(0, 3) },
        { title: 'Hướng dẫn thực thi', items: items.slice(3) }
      ];
      groups.forEach(group => {
        const section = document.createElement('section');
        section.className = 'footer-policy-group';
        const heading = document.createElement('h5');
        heading.textContent = group.title;
        const groupList = document.createElement('ul');
        groupList.className = 'footer-links';
        group.items.forEach(item => groupList.appendChild(item));
        section.append(heading, groupList);
        wrapper.appendChild(section);
      });
      list.replaceWith(wrapper);
    });
  };
  compactPolicyFooters();

  // 9. Footer Accordion Mobile Toggle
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

  // 10. Smooth Scroll for Anchor Links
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
  let productVisibilityTimer = null;
  let selectedProductVariant = null;
  const variantSizes = document.querySelector('.modal-size-btns');
  const variantColors = document.querySelector('.modal-color-dots');
  const gallery = document.querySelector('.modal-thumbnails');
  const modalSelectedSizeText = document.getElementById('modal-selected-size');
  const modalSelectedColorText = document.getElementById('modal-selected-color');
  const modalBtnAddCart = document.getElementById('modal-btn-add-cart');
  const variantStatus = document.getElementById('modal-variant-status');
  const modalStockStatus = document.getElementById('modal-stock-status');
  const modalQtyLimit = document.getElementById('modal-qty-limit');

  const notifyLockedProduct = () => {
    window.showLuxuryAlert?.({
      title: 'Sản phẩm đã bị khóa',
      message: 'Sản phẩm này vừa được khóa và không còn được mở bán.',
      type: 'warning'
    });
  };

  const stopProductVisibilityMonitor = () => {
    if (productVisibilityTimer) {
      window.clearInterval(productVisibilityTimer);
      productVisibilityTimer = null;
    }
  };

  const startProductVisibilityMonitor = productId => {
    stopProductVisibilityMonitor();
    if (!Number.isInteger(Number(productId)) || Number(productId) <= 0) return;
    productVisibilityTimer = window.setInterval(async () => {
      if (!productModal?.classList.contains('active') || Number(window.activeModalProductId) !== Number(productId)) {
        stopProductVisibilityMonitor();
        return;
      }
      try {
        const response = await fetch(`/api/v1/products/${Number(productId)}?visibilityCheck=${Date.now()}`, { cache: 'no-store' });
        const json = await response.json();
        const product = json?.data;
        if (!response.ok || json?.status !== 'success' || !product || Number(product.is_active) === 0) {
          stopProductVisibilityMonitor();
          closeProductModal();
          notifyLockedProduct();
        }
      } catch (_) {
        // Không tự đóng modal chỉ vì một lần kiểm tra mạng thất bại.
      }
    }, PRODUCT_VISIBILITY_POLL_MS);
  };

  function renderProductSelection(product) {
    const images = product.images.filter(image => image.image_url);
    const allVariants = Array.isArray(product.variants) ? product.variants : [];
    const variants = allVariants.filter(variant => Number(variant.stock_quantity) > 0);
    const totalStock = Number(product.stock_quantity ?? product.variants.reduce((sum, variant) => sum + Number(variant.stock_quantity || 0), 0));
    const tabAttrStock = document.getElementById('tab-attr-stock');
    if (tabAttrStock) {
      tabAttrStock.textContent = totalStock > 0 ? `${totalStock} sản phẩm` : 'Hết hàng';
      tabAttrStock.style.color = totalStock > 0 && totalStock <= 3 ? '#9a6819' : (totalStock > 0 ? '#47735b' : '#a33a3a');
    }
    const colors = [...new Set(allVariants.map(variant => variant.color).filter(Boolean))];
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
    const options = (container, values, selected, action, isDisabled = () => false) => {
      container.replaceChildren(...values.map(value => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'size-btn' + (value === selected ? ' active' : '');
        button.setAttribute('aria-pressed', String(value === selected));
        button.disabled = isDisabled(value);
        if (button.disabled) button.classList.add('is-unavailable');
        button.textContent = value === 'FreeSize' ? 'Một cỡ' : value;
        button.dataset.value = value;
        button.onclick = () => { if (!button.disabled) action(value); };
        return button;
      }));
    };
    const select = (color, size) => {
      const colorVariants = allVariants.filter(variant => variant.color === color);
      const variant = colorVariants.find(entry => entry.size === size) || null;
      const colorValues = colors;
      const sizeValues = [...new Set(colorVariants.map(entry => entry.size).filter(Boolean))];
      options(variantColors, colorValues, color, next => select(next, size), value => !allVariants.some(entry => entry.color === value && Number(entry.stock_quantity) > 0));
      options(variantSizes, sizeValues, size, next => select(color, next), value => {
        const match = colorVariants.find(entry => entry.size === value);
        return !match || Number(match.stock_quantity) <= 0;
      });
      modalSelectedColorText.textContent = color || '—';
      modalSelectedSizeText.textContent = size === 'FreeSize' ? 'Một cỡ' : (size || '—');
      if (!variant || Number(variant.stock_quantity) <= 0) {
        selectedProductVariant = null;
        modalBtnAddCart.disabled = true;
        variantStatus.textContent = 'Biến thể này hiện đã hết hàng. Vui lòng chọn size/màu khác.';
        if (modalStockStatus) {
          modalStockStatus.className = 'modal-stock-status is-out';
          modalStockStatus.innerHTML = '<i class="fa-solid fa-circle-xmark"></i> Size/màu này hiện hết hàng';
        }
        qtyInput.max = 1;
        qtyInput.value = 1;
        if (modalQtyLimit) {
          modalQtyLimit.textContent = 'Không thể đặt: biến thể này đã hết hàng.';
          modalQtyLimit.classList.add('is-out');
        }
        return;
      }
      const image = images.find(entry => Number(entry.variant_id) === Number(variant.id))
        || images.find(entry => entry.color && entry.color === color);
      selectedProductVariant = { ...variant, image: image?.image_url || cover };
      modalSelectedColorText.textContent = color;
      modalSelectedSizeText.textContent = variant.size === 'FreeSize' ? 'Một cỡ' : variant.size;
      window.activeModalProductPrice = Number(variant.variant_price ?? product.price ?? 0);
      modalPrice.textContent = window.activeModalProductPrice.toLocaleString('en-US') + ' ₫';
      const variantStock = Math.max(0, Math.trunc(Number(variant.stock_quantity || 0)));
      qtyInput.max = Math.max(1, variantStock);
      qtyInput.value = Math.min(Number(qtyInput.value) || 1, Number(qtyInput.max));
      if (modalQtyLimit) {
        modalQtyLimit.textContent = `Tối đa ${variantStock.toLocaleString('vi-VN')} sản phẩm cho size/màu này.`;
        modalQtyLimit.classList.remove('is-out');
      }
      if (modalStockStatus) {
        modalStockStatus.classList.toggle('is-low', variantStock > 0 && variantStock <= 3);
        modalStockStatus.classList.remove('is-out');
        modalStockStatus.innerHTML = `<i class="fa-solid fa-box-open"></i> ${variantStock <= 3 ? `Chỉ còn ${variantStock} sản phẩm` : `Còn ${variantStock} sản phẩm`}`;
      }
      const selectedSku = variant.sku || 'Đang cập nhật';
      document.getElementById('attr-sku')?.replaceChildren(document.createTextNode(selectedSku));
      document.getElementById('tab-attr-sku')?.replaceChildren(document.createTextNode(selectedSku));
      displayImage(selectedProductVariant.image);
      modalBtnAddCart.disabled = false;
      variantStatus.textContent = '';
    };
    displayImage(cover);
    if (initial) select(initial.color, initial.size);
    modalBtnAddCart.disabled = !initial;
    variantStatus.textContent = initial ? '' : 'Sản phẩm hiện hết hàng.';
    if (modalStockStatus && !initial) {
      modalStockStatus.classList.remove('is-low');
      modalStockStatus.classList.add('is-out');
      modalStockStatus.innerHTML = '<i class="fa-solid fa-circle-xmark"></i> Sản phẩm hiện hết hàng';
    }
    if (modalQtyLimit && !initial) {
      modalQtyLimit.textContent = 'Không thể đặt: sản phẩm hiện đã hết hàng.';
      modalQtyLimit.classList.add('is-out');
    }
  }

  // Open Product Detail by ID (used by AI Chatbot, Visual Search, URL ?product=ID, and subpages)
  window.openProductById = async function(productId) {
    const id = Number(productId);
    if (!Number.isInteger(id) || id <= 0) return;
    if (!productModal) {
      window.location.href = `index.html?product=${id}#catalog`;
      return;
    }
    const existingCard = document.querySelector(`.product-clickable[data-id="${id}"]`);
    if (existingCard) {
      openProductModal(existingCard, 'tab-details');
      return;
    }
    try {
      const res = await fetch(`/api/v1/products/${id}`);
      const json = await res.json();
      if (json.status !== 'success' || !json.data) {
        window.showLuxuryAlert?.({ title: 'Thông Báo', message: 'Không tìm thấy sản phẩm trong hệ thống.', type: 'warning' });
        return;
      }
      const p = json.data;
      if (Number(p.is_active) === 0) {
        notifyLockedProduct();
        return;
      }
      const card = document.createElement('article');
      card.className = 'product-clickable';
      card.dataset.id = String(p.id);
      card.setAttribute('data-cat', p.catSlug || p.category_slug || '');
      card.setAttribute('data-title', p.name || 'Sản phẩm Haute Couture');
      card.setAttribute('data-category', p.category || p.category_name || 'Haute Couture');
      const rawPrice = Number(p.price ?? 0);
      card.setAttribute('data-price', `${rawPrice.toLocaleString('en-US')} ₫`);
      card.setAttribute('data-price-raw', String(rawPrice));
      card.dataset.img = p.img || p.image_url || '';
      card.setAttribute('data-desc', p.description || '');
      card.dataset.tag = p.tag || '';
      if (p.material) card.setAttribute('data-material', p.material);
      if (p.fit) card.setAttribute('data-fit', p.fit);
      if (p.lining) card.setAttribute('data-lining', p.lining);
      if (p.hardware) card.dataset.hardware = p.hardware;
      if (p.origin) card.setAttribute('data-origin', p.origin);
      openProductModal(card, 'tab-details');
    } catch (_) {
      window.showLuxuryAlert?.({ title: 'Lỗi Kết Nối', message: 'Không thể tải thông tin chi tiết sản phẩm.', type: 'warning' });
    }
  };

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
    if (modalStockStatus) {
      modalStockStatus.className = 'modal-stock-status';
      modalStockStatus.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang kiểm tra tình trạng hàng';
    }
    variantColors.replaceChildren();
    variantSizes.replaceChildren();
    gallery.replaceChildren();
    modalSelectedColorText.textContent = '—';
    modalSelectedSizeText.textContent = '—';
    qtyInput.value = 1;
    if (modalQtyLimit) {
      modalQtyLimit.textContent = 'Đang kiểm tra số lượng…';
      modalQtyLimit.classList.remove('is-out');
    }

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

    document.getElementById('tab-attr-stock')?.replaceChildren(document.createTextNode('Đang kiểm tra'));
    const optionalProductFacts = document.getElementById('optional-product-facts');
    const modelInfo = document.getElementById('modal-model-info');
    if (optionalProductFacts) optionalProductFacts.hidden = true;
    if (modelInfo) modelInfo.textContent = '';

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
        if (Number(product.is_active) === 0) {
          closeProductModal();
          notifyLockedProduct();
          return;
        }
        window.activeModalProductId = product.id;
        window.activeModalProductName = product.name;
        window.activeModalProductCatSlug = product.category_slug;
        modalTitle.textContent = product.name;
        modalCategory.textContent = product.category_name || category;
        modalMainImg.alt = product.name;
        renderProductSelection(product);
        const modelHeight = product.model_height ?? product.modelHeight;
        const modelWeight = product.model_weight ?? product.modelWeight;
        const modelSize = product.model_size ?? product.modelSize;
        const modelFacts = [
          modelHeight ? `Cao ${modelHeight} cm` : '',
          modelWeight ? `nặng ${modelWeight} kg` : '',
          modelSize ? `mặc size ${modelSize}` : ''
        ].filter(Boolean);
        const optionalProductFacts = document.getElementById('optional-product-facts');
        const modelInfo = document.getElementById('modal-model-info');
        if (optionalProductFacts && modelInfo && modelFacts.length) {
          modelInfo.textContent = `Thông tin tham khảo: người mẫu ${modelFacts.join(', ')}.`;
          optionalProductFacts.hidden = false;
        }
        productModal.dataset.productId = product.id;
        startProductVisibilityMonitor(product.id);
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
    stopProductVisibilityMonitor();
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
      const { id: variantId, size, color, image, stock_quantity: stockQuantity } = selectedProductVariant;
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
        qty,
        stockQuantity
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
    const user = await Commerce.requireUser('index.html#catalog', 'thích đánh giá sản phẩm');
    if (!user) return;
    btn.disabled = true;
    try {
      const result = await Commerce.request(`/api/v1/reviews/${revId}/like`, { method: 'POST' });
      const count = Number(result?.helpfulCount ?? Number(btn.dataset.likes) + 1);
      btn.dataset.likes = count;
      btn.innerHTML = `<i class="fa-solid fa-thumbs-up" style="color:var(--accent-gold);"></i> Đã thích (${count})`;
    } catch (error) {
      if (error.status === 409) {
        btn.innerHTML = `<i class="fa-solid fa-thumbs-up" style="color:var(--accent-gold);"></i> Đã ghi nhận (${btn.dataset.likes})`;
      } else {
        btn.disabled = false;
      }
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
  const hasWishlistSession = Boolean(sessionStorage.getItem('auralie_token'));
  if (!hasWishlistSession) localStorage.removeItem('auralie_wishlist_ids');
  const initialWishlistIds = hasWishlistSession
    ? JSON.parse(localStorage.getItem('auralie_wishlist_ids') || '[]')
    : [];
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
    if (!sessionStorage.getItem('auralie_token')) return false;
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
    if (!token) {
      const user = await window.Commerce.requireUser('index.html#catalog', 'lưu sản phẩm vào danh sách yêu thích');
      if (!user) return;
    }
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
        window.AuralieTracking?.track('wishlist_remove', {
          productId,
          dedupeKey: `wl-rem:${productId}`
        });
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
        window.AuralieTracking?.track('wishlist_add', {
          productId,
          dedupeKey: `wl-add:${productId}`
        });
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

      userMenuTriggers.forEach(t => t.setAttribute('href', 'profile.html'));
    }
  });

  // Logout handler to clear userRole & reset cart reminder flag
  document.querySelectorAll('.logout-link').forEach(logoutBtn => {
    logoutBtn.addEventListener('click', (e) => {
      window.AuralieCartStorage?.migrateActiveLegacyCart();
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
              message: `Mã <strong>${code}</strong> hợp lệ! Quý khách được giảm ngay <strong>${Number(resData.data.discountAmount).toLocaleString('en-US')} ₫</strong> trực tiếp trên đơn hàng.`,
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
          window.showLuxuryAlert({
            title: 'Lỗi Kết Nối',
            message: 'Không thể kết nối máy chủ để xác thực mã giảm giá. Vui lòng thử lại sau!',
            type: 'warning'
          });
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
      const discount = window.appliedVoucherId ? window.appliedVoucherDiscount || 0 : window.appliedCouponDiscount || 0;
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
            coupon_code: window.appliedCouponCode || null,
            customer_voucher_id: window.appliedVoucherId || null
          },
          dedupeKey: 'checkout-start'
        });
        window.AuralieTracking.track('checkout_information_submit', {
          properties: {
            payment_method: selectedPaymentMethod,
            has_coupon: Boolean(window.appliedCouponCode || window.appliedVoucherId),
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
        customerVoucherId: window.appliedVoucherId || undefined,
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
             message: `Đơn hàng <strong>${code}</strong> đã được ghi nhận và đang chờ kho kiểm tra, xác nhận và xuất kho. Thanh toán COD khi nhận hàng.`,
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

      // 2. THANH TOÁN TỰ ĐỘNG QUA CỔNG SEPAY (VIETQR)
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
          bankCode: 'OCB',
          bankShortName: 'OCB',
          bankName: 'OC bank',
          accountNumber: 'SEPDONHANG01',
          accountName: 'Phan Cong Hoai',
          isVirtualAccount: true,
          transferAmount: numAmount,
          transferContent: orderCode
        };
        const qrUrl = orderData.qrCodeUrl || `https://qr.sepay.vn/img?acc=${encodeURIComponent(bankInfo.accountNumber)}&bank=${encodeURIComponent(bankInfo.bankShortName)}&amount=${numAmount}&des=${encodeURIComponent(orderCode)}&template=compact`;
        const bankDisplayLabel = bankInfo.bankName && bankInfo.bankName !== bankInfo.bankCode
          ? `${bankInfo.bankCode} - ${bankInfo.bankName}`
          : `${bankInfo.bankCode}${bankInfo.bankShortName && bankInfo.bankShortName !== bankInfo.bankCode ? ` (${bankInfo.bankShortName})` : ''}`;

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
              <div class="sepay-amount-display">${Number(numAmount).toLocaleString('en-US')} ₫</div>
            </div>
            <p style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 1rem;">
              Quét mã QR bằng ứng dụng ngân hàng. Đơn hàng sẽ xuất hiện sau khi SePay xác nhận đã nhận đủ tiền.
            </p>

            <div class="sepay-bank-details">
              <div class="sepay-detail-row">
                <span class="sepay-label"><i class="fa-solid fa-building-columns"></i> Ngân hàng:</span>
                <span class="sepay-val">${bankDisplayLabel}</span>
              </div>
              <div class="sepay-detail-row">
                <span class="sepay-label"><i class="fa-solid fa-credit-card"></i> ${bankInfo.isVirtualAccount ? 'Số TK ảo (VA):' : 'Số tài khoản:'}</span>
                <div class="sepay-val-group">
                  <span class="sepay-val" id="sepay-acc-val">${bankInfo.accountNumber}</span>
                  <button type="button" class="sepay-copy-btn" id="copy-acc-btn" title="Sao chép số tài khoản" aria-label="Sao chép số tài khoản"><i class="fa-regular fa-copy" aria-hidden="true"></i></button>
                </div>
              </div>
              <div class="sepay-detail-row">
                <span class="sepay-label"><i class="fa-solid fa-user"></i> Người thụ hưởng:</span>
                <span class="sepay-val">${bankInfo.accountName}</span>
              </div>
              <div class="sepay-detail-row">
                <span class="sepay-label"><i class="fa-solid fa-money-bill-wave"></i> Số tiền:</span>
                <div class="sepay-val-group">
                  <span class="sepay-val">${Number(numAmount).toLocaleString('en-US')} ₫</span>
                  <button type="button" class="sepay-copy-btn" id="copy-amt-btn" title="Sao chép số tiền" aria-label="Sao chép số tiền"><i class="fa-regular fa-copy" aria-hidden="true"></i></button>
                </div>
              </div>
              <div class="sepay-detail-row">
                <span class="sepay-label"><i class="fa-solid fa-comment-dots"></i> Nội dung CK:</span>
                <div class="sepay-val-group">
                  <span class="sepay-val highlight" id="sepay-code-val">${orderCode}</span>
                  <button type="button" class="sepay-copy-btn" id="copy-code-btn" title="Sao chép nội dung chuyển khoản" aria-label="Sao chép nội dung chuyển khoản"><i class="fa-regular fa-copy" aria-hidden="true"></i></button>
                </div>
              </div>
            </div>

            <div class="sepay-status-indicator" id="sepay-poll-status" role="status">
              <span class="pulsing-dot"></span>
              <span>Đang chờ hệ thống SePay quét giao dịch chuyển khoản...</span>
            </div>
            <p class="sepay-hold-countdown" id="sepay-hold-countdown" role="timer">
               Đang giữ tồn kho khi cửa sổ QR còn mở. Hệ thống sẽ tự gia hạn trong lúc bạn chờ thanh toán.
            </p>

            <div class="sepay-actions-group">
              <button class="btn-primary-luxury" id="btn-sepay-manual-check" style="width: 100%; justify-content: center; padding: 0.8rem;">
                <i class="fa-solid fa-rotate"></i> Tôi Đã Chuyển Khoản (Kiểm Tra Ngay)
              </button>
            </div>
          </div>
        `;
        document.body.appendChild(modal);
        checkoutBtn.dataset.submitting = '1';
        checkoutBtn.disabled = true;

        let paymentCompleted = false;
        let finished = false;
        let checkoutReleaseSent = false;
        let heartbeatTimer = null;
        const holdCountdown = modal.querySelector('#sepay-hold-countdown');
        let holdExpiresAt = orderData.holdExpiresAt ? new Date(orderData.holdExpiresAt).getTime() : (Date.now() + 15 * 60 * 1000);
        const updateHoldCountdown = () => {
          if (!holdCountdown || paymentCompleted) return;
          const remaining = Math.max(0, holdExpiresAt - Date.now());
          const minutes = Math.floor(remaining / 60000);
          const seconds = Math.floor((remaining % 60000) / 1000).toString().padStart(2, '0');
          holdCountdown.textContent = remaining > 0
            ? `Đang giữ tồn kho khi QR còn mở · gia hạn dự phòng ${minutes}:${seconds}`
            : 'Phiên giữ hàng đã mất kết nối. Vui lòng đóng cửa sổ và tạo lại đơn hàng.';
          if (remaining <= 0) holdCountdown.classList.add('is-expired');
        };
        updateHoldCountdown();
        const holdTimer = setInterval(updateHoldCountdown, 1000);

        const checkoutSessionUrl = `/api/v1/orders/${encodeURIComponent(orderCode)}`;
        const releaseCheckoutSession = ({ keepalive = false } = {}) => {
          if (checkoutReleaseSent || paymentCompleted) return Promise.resolve(null);
          checkoutReleaseSent = true;
          const token = sessionStorage.getItem('auralie_token');
          const options = {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            body: '{}',
            ...(keepalive ? { keepalive: true } : {})
          };
          if (keepalive) {
            return fetch(`${checkoutSessionUrl}/cancel`, options).catch(() => null);
          }
          return Commerce.request(`${checkoutSessionUrl}/cancel`, { method: 'POST', body: '{}' }).catch(() => null);
        };
        const releaseOnPageHide = () => {
          if (!paymentCompleted && !finished) void releaseCheckoutSession({ keepalive: true });
        };
        window.addEventListener('pagehide', releaseOnPageHide, { once: true });

        // Nút sao chép thông tin: dùng icon gọn, vẫn có tooltip và trạng thái đã sao chép.
        const bindCopyButton = (selector, value, label) => {
          const button = modal.querySelector(selector);
          if (!button) return;
          const defaultIcon = '<i class="fa-regular fa-copy" aria-hidden="true"></i>';
          button.addEventListener('click', async () => {
            try {
              await navigator.clipboard.writeText(String(value));
              button.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i>';
              button.classList.add('is-copied');
              button.title = 'Đã sao chép';
              button.setAttribute('aria-label', 'Đã sao chép');
              setTimeout(() => {
                if (!button.isConnected) return;
                button.innerHTML = defaultIcon;
                button.classList.remove('is-copied');
                button.title = label;
                button.setAttribute('aria-label', label);
              }, 2000);
            } catch (_) {
              void Commerce.notify('Không thể sao chép tự động. Vui lòng chọn và sao chép thủ công.');
            }
          });
        };
        bindCopyButton('#copy-acc-btn', bankInfo.accountNumber, 'Sao chép số tài khoản');
        bindCopyButton('#copy-amt-btn', numAmount, 'Sao chép số tiền');
        bindCopyButton('#copy-code-btn', orderCode, 'Sao chép nội dung chuyển khoản');

        // Hàm hiển thị giao diện thành công
        const renderPaymentSuccess = () => {
          if (!modal.isConnected || paymentCompleted) return;
          paymentCompleted = true;
          clearInterval(holdTimer);
          clearInterval(heartbeatTimer);
          window.removeEventListener('pagehide', releaseOnPageHide);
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
                Đơn hàng <strong style="color: var(--accent-gold); font-size: 1rem;">${orderCode}</strong> đã thanh toán thành công.
              </p>

              <div style="background: #fbf9f5; border: 1px solid #eee7dd; border-radius: 12px; padding: 1rem 1.25rem; margin-bottom: 1.5rem; text-align: left; font-size: 0.85rem;">
                <div style="display:flex; justify-content:space-between; margin-bottom: 0.4rem;">
                  <span style="color:#777;">Mã đơn hàng:</span>
                  <strong>${orderCode}</strong>
                </div>
                <div style="display:flex; justify-content:space-between; margin-bottom: 0.4rem;">
                  <span style="color:#777;">Số tiền thanh toán:</span>
              <strong style="color: var(--accent-gold); font-size: 1.05rem;">${Number(numAmount).toLocaleString('en-US')} ₫</strong>
                </div>
                <div style="display:flex; justify-content:space-between; margin-bottom: 0.4rem;">
                  <span style="color:#777;">Cổng thanh toán:</span>
                  <span>SePay VietQR 24/7 (${bankInfo.bankCode})</span>
                </div>
                <div style="display:flex; justify-content:space-between;">
                  <span style="color:#777;">Trạng thái đơn hàng:</span>
                   <span style="color: #2e7d32; font-weight: 700;"><i class="fa-solid fa-circle-check"></i> Đã thanh toán · Đang chờ kho xác nhận</span>
                </div>
              </div>

              <div class="sepay-success-actions">
                <a href="profile.html#orders" class="btn-primary-luxury" style="flex: 1; justify-content: center; text-decoration: none;">
                  <i class="fa-solid fa-box-archive"></i> Xem đơn hàng
                </a>
                <a href="index.html#catalog" class="btn-primary-luxury btn-vip-consult" style="flex: 1; justify-content: center; text-decoration: none;">
                  Tiếp tục mua sắm
                </a>
              </div>
            </div>
          `;
        };

        const manualCheck = modal.querySelector('#btn-sepay-manual-check');
        const statusText = modal.querySelector('#sepay-poll-status');
        let checking = false;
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

        const heartbeat = async () => {
          if (paymentCompleted || finished || !modal.isConnected) return;
          try {
            const data = await Commerce.request(`${checkoutSessionUrl}/checkout-heartbeat`, {
              method: 'POST',
              body: '{}',
              signal: AbortSignal.timeout(5000)
            });
            if (!modal.isConnected || paymentCompleted) return;
            if (data?.holdExpiresAt) {
              holdExpiresAt = new Date(data.holdExpiresAt).getTime();
              holdCountdown?.classList.remove('is-expired');
              updateHoldCountdown();
            }
            if (data?.status === 'CANCELLED') {
              finished = true;
              clearInterval(pollTimer);
              clearInterval(holdTimer);
              clearInterval(heartbeatTimer);
              statusText.textContent = 'Phiên thanh toán đã hết hạn. Đóng cửa sổ để nhận mã QR mới.';
            }
          } catch (_) {
            // expires_at là lease dự phòng; không đóng QR chỉ vì một heartbeat lỗi tạm thời.
          }
        };
        heartbeatTimer = setInterval(() => { void heartbeat(); }, 20000);
        void heartbeat();

        // Đóng QR sẽ hủy phiên và hoàn tồn kho ngay; pagehide xử lý trường hợp đóng tab/navigate.
        const closePayment = () => {
          finished = true;
          clearInterval(pollTimer);
          clearInterval(holdTimer);
          clearInterval(heartbeatTimer);
          document.removeEventListener('keydown', closeOnEscape);
          window.removeEventListener('pagehide', releaseOnPageHide);
          void releaseCheckoutSession({ keepalive: true });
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




