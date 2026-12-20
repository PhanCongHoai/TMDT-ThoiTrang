window.alert = msg => window.Commerce ? window.Commerce.notify(String(msg || '')) : undefined;
document.addEventListener('DOMContentLoaded', async () => {
  // 1. Kiểm tra quyền Quản Trị Viên (Access Control Guard)
  const userRole = localStorage.getItem('userRole');
  if (userRole !== 'ADMIN') {
    if (window.Commerce) {
      await window.Commerce.notify('Khu vực dành riêng cho Quản Trị Viên Executive! Vui lòng đăng nhập với tài khoản Admin.');
    }
    window.location.href = 'login.html';
    return;
  }

  // 2. Xử lý nút Đăng Xuất Admin
  const adminLogoutBtn = document.getElementById('admin-logout-btn');
  if (adminLogoutBtn) {
    adminLogoutBtn.addEventListener('click', (e) => {
      e.preventDefault();
      if (typeof window.logout === 'function') {
        window.logout();
      } else {
        sessionStorage.removeItem('auralie_token');
        sessionStorage.removeItem('auralie_user');
        sessionStorage.removeItem('cartReminderShownAfterLogin');
        sessionStorage.removeItem('commerce_return');
        localStorage.removeItem('userRole');
        localStorage.removeItem('userName');
        localStorage.removeItem('userEmail');
        localStorage.removeItem('userId');
        window.location.href = 'login.html';
      }
    });
  }

  const navLinks = document.querySelectorAll('.admin-nav .admin-tab-link');
  const bottomNavLinks = document.querySelectorAll('.admin-bottom-tab-link');

  // Mobile Drawer Elements
  const mobileToggleBtn = document.getElementById('admin-mobile-toggle');
  const sidebarCloseBtn = document.getElementById('admin-sidebar-close');
  const sidebarOverlay = document.getElementById('admin-sidebar-overlay');
  const sidebar = document.getElementById('admin-sidebar');

  const openMobileSidebar = () => {
    if (sidebar) sidebar.classList.add('open');
    if (sidebarOverlay) sidebarOverlay.classList.add('active');
    document.body.style.overflow = 'hidden';
  };

  const closeMobileSidebar = () => {
    if (sidebar) sidebar.classList.remove('open');
    if (sidebarOverlay) sidebarOverlay.classList.remove('active');
    document.body.style.overflow = '';
  };

  if (mobileToggleBtn) mobileToggleBtn.addEventListener('click', openMobileSidebar);
  if (sidebarCloseBtn) sidebarCloseBtn.addEventListener('click', closeMobileSidebar);
  if (sidebarOverlay) sidebarOverlay.addEventListener('click', closeMobileSidebar);

  const tabs = {
    'ai-quality': { title: 'Chất Lượng Tư Vấn AI', desc: 'Theo dõi phản hồi và các intent có nguy cơ trả lời chưa đúng' },
    dashboard: { title: 'Tổng quan quản trị AURALIÈ', desc: 'Doanh thu, đơn hàng, tồn kho và đánh giá' },
    revenue: { title: 'Doanh thu chi tiết', desc: 'Báo cáo theo thời gian, sản phẩm và khách hàng' },
    inventory: { title: 'Tồn kho và nhập kho', desc: 'Theo dõi tồn hiện tại và điều chỉnh theo biến thể' },
    'cash-flow': { title: 'Dòng tiền', desc: 'Tiền thu và tiền hoàn theo ngày giao dịch', parent: 'revenue' },
    refunds: { title: 'Hoàn tiền', desc: 'Bản ghi hoàn tiền và doanh thu sau hoàn', parent: 'revenue' },
    'warehouse-orders': { title: 'Kho đơn hàng', desc: 'Chuẩn bị, đóng gói và xác nhận các đơn đang chờ kho' },
    products: { title: 'Quản lý sản phẩm', desc: 'Danh sách sản phẩm và tình trạng bán' },
    categories: { title: 'Quản lý danh mục', desc: 'Thêm và chỉnh sửa danh mục sản phẩm' },
    orders: { title: 'Quản lý đơn hàng', desc: 'Theo dõi trạng thái thanh toán và vận chuyển' },
    reviews: { title: 'Quản lý đánh giá', desc: 'Kiểm duyệt đánh giá sản phẩm' },
    customers: { title: 'Quản lý khách hàng', desc: 'Hồ sơ, hạng thành viên và trạng thái tài khoản khách hàng' },
    'voucher-management': { title: 'Quản lý Voucher', desc: 'Tổng quan, chiến dịch, phát thủ công và lịch sử phát voucher' },
    behavior: { title: 'Phân Tích Hành Vi Khách Hàng', desc: 'Theo dõi phễu chuyển đổi, lượt xem, giỏ hàng và từ khóa tìm kiếm' },
    'ai-forecast': { title: 'AI Dự Báo Nhu Cầu & Quản Lý Mô Hình', desc: 'Dự báo LightGBM/Baseline 7-14-30 ngày, gợi ý nhập kho & giám sát drift' }
  };
  const requestedView = new URLSearchParams(location.search).get('view') ?? location.hash.slice(1);
  const legacyVoucherViews = new Set(['voucher-overview', 'voucher-campaigns', 'voucher-manual', 'voucher-history']);
  const view = Object.hasOwn(tabs, requestedView) ? requestedView : legacyVoucherViews.has(requestedView) ? 'voucher-management' : 'dashboard';
  window.__initialVoucherSection = legacyVoucherViews.has(requestedView) ? requestedView : 'voucher-overview';
  const current = tabs[view];
  document.querySelectorAll('.admin-section-tab').forEach(section => {
    section.hidden = section.id !== 'tab-sec-' + view;
  });
  for (const link of [...navLinks, ...bottomNavLinks]) {
    const linkedView = link.dataset.tab;
    link.classList.toggle('active', linkedView === (current.parent || view));
    if (linkedView === view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  document.title = current.title + ' | AURALIÈ Admin';
  // ==========================================================
  // LIVE DATABASE QUERIES & FUNCTIONAL BUTTON LOGIC (ADMIN PORTAL)
  // ==========================================================

  // 1. Thống Kê KPI Tổng Hợp Từ Database
  const loadAdminStats = () => view === 'dashboard' ? AdminDashboard.load() : undefined;

  // 2. Danh Sách Sản Phẩm Từ Database
  window.refreshAdminStats = loadAdminStats;
  let productLoadVersion = 0;
  const productSearch = document.getElementById('admin-product-search');
  const productCategoryFilter = document.getElementById('admin-product-category-filter');
  const productPageSize = document.getElementById('admin-product-page-size');
  const productPrevious = document.getElementById('admin-product-prev');
  const productNext = document.getElementById('admin-product-next');
  let productPage = 1;
  let productTotalPages = 1;
  let productSearchTimer = null;
  let productInventory = new Map();

  function renderProductStockSummary(stats) {
    if (!stats) return;
    const totalProducts = Math.max(0, Number(stats.totalProducts || 0));
    const totalStock = Math.max(0, Number(stats.totalStock || 0));
    const normalStock = Math.max(0, Number(stats.normalStockProducts || 0));
    const lowStock = Math.max(0, Number(stats.lowStockProducts || 0));
    const outOfStock = Math.max(0, Number(stats.outOfStockProducts || 0));
    const percent = value => totalProducts > 0 ? Math.round((value / totalProducts) * 100) : 0;
    const setText = (id, value) => {
      const element = document.getElementById(id);
      if (element) element.textContent = value;
    };
    const setBar = (id, value) => {
      const element = document.getElementById(id);
      if (element) element.style.width = `${Math.min(100, Math.max(0, value))}%`;
    };

    setText('admin-product-total-count', totalProducts.toLocaleString('vi-VN'));
    setText('admin-product-total-stock', totalStock.toLocaleString('vi-VN'));
    setText('admin-product-low-stock-count', lowStock.toLocaleString('vi-VN'));
    setText('admin-product-out-stock-count', outOfStock.toLocaleString('vi-VN'));
    setText('admin-product-normal-stock-percent', `${percent(normalStock)}%`);
    setText('admin-product-low-stock-percent', `${percent(lowStock)}%`);
    setText('admin-product-out-stock-percent', `${percent(outOfStock)}%`);
    setBar('admin-product-normal-stock-bar', percent(normalStock));
    setBar('admin-product-low-stock-bar', percent(lowStock));
    setBar('admin-product-out-stock-bar', percent(outOfStock));
  }

  const costPriceCell = inventory => {
    if (!inventory) return '<span class="admin-muted">Chưa tải được</span>';
    const prices = String(inventory.cost_prices || '')
      .split('|')
      .map(value => Number(value))
      .filter(value => Number.isFinite(value) && value > 0);
    if (!prices.length) return '<span class="admin-muted">Chưa có</span>';
    return `<div class="admin-cost-list">${prices.map(value => `<span class="admin-cost-price">${value.toLocaleString('vi-VN')} ₫</span>`).join('')}</div>`;
  };

  function renderProducts(pagination = null) {
    const visibleProducts = [...AdminUI.productRows.values()];
    const size = Number(productPageSize.value) || 10;
    const pg = pagination || {
      page: productPage,
      limit: size,
      total: visibleProducts.length,
      totalPages: Math.max(1, Math.ceil(visibleProducts.length / size))
    };
    productPage = Math.max(1, Number(pg.page) || 1);
    productTotalPages = Math.max(1, Number(pg.totalPages) || 1);
    const total = Number(pg.total || 0);
    const offset = (productPage - 1) * (Number(pg.limit) || size);
    document.getElementById('admin-product-page-info').textContent = total
      ? `Sản phẩm ${offset + 1}–${Math.min(offset + visibleProducts.length, total)} / ${total} · Trang ${productPage}/${productTotalPages}`
      : '0 sản phẩm';
    productPrevious.disabled = productPage <= 1;
    productNext.disabled = productPage >= productTotalPages;
    const tbody = document.getElementById('admin-products-tbody');
    const inventory = productInventory;
    if (visibleProducts.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 2rem;">Không có sản phẩm phù hợp.</td></tr>`;
      return;
    }

    tbody.innerHTML = visibleProducts.map(p => `
      <tr>
        <td>${costPriceCell(inventory.get(Number(p.id)))}</td>
        <td><img src="${p.img || 'assets/card_1.jpg'}" style="width: 42px; height: 42px; object-fit: cover; border-radius: 6px;"></td>
        <td><strong>${AdminUI.escape(p.name)}</strong></td>
        <td>${AdminUI.escape(p.category || 'Thời Trang')}</td>
        <td>${Number(p.price).toLocaleString('en-US')} ₫</td>
        <td>${AdminUI.stockCell(inventory.get(Number(p.id)))}</td>
        <td>${Number(p.is_active) === 0 ? '<span class="status-badge delete">Đã ẩn</span>' : !inventory.has(Number(p.id)) ? '<span class="status-badge pending">Chưa tải được tồn kho</span>' : Number(inventory.get(Number(p.id)).remaining_quantity) > 0 ? '<span class="status-badge active">Đang Bán</span>' : '<span class="status-badge pending">Chưa hiển thị / Hết hàng</span>'}</td>
        <td>
          <div class="table-actions-cell">
            <button class="admin-action-btn btn-approve open-admin-preview-btn"
              data-title="${AdminUI.escape(p.name)}"
              data-category="${AdminUI.escape(p.category || 'Thời Trang')}"
              data-price="${Number(p.price).toLocaleString('en-US')} ₫"
              data-img="${p.img || 'assets/card_1.jpg'}"
              data-tag="${AdminUI.escape(p.tag || '')}"
              data-rating="${p.reviewCount > 0 ? Number(p.rating).toFixed(1) : ''}"
              data-review-count="${Number(p.reviewCount || 0)}"
              data-listing-status="${Number(p.is_active) === 0 ? 'Đã ẩn' : !inventory.has(Number(p.id)) ? 'Chưa tải được tồn kho' : Number(inventory.get(Number(p.id)).remaining_quantity) > 0 ? 'Đang bán' : 'Hết hàng'}"
              data-desc="${AdminUI.escape(p.description || '')}">
              <i class="fa-solid fa-eye"></i> Xem
            </button>
            <button type="button" class="admin-action-btn btn-edit" onclick="editProduct(${Number(p.id)})">
              <i class="fa-solid fa-pen-to-square"></i> Sửa
            </button>
            <button type="button" class="admin-action-btn ${Number(p.is_active) === 0 ? 'btn-approve' : 'btn-delete'}" onclick="toggleProductVisibility(${Number(p.id)}, ${Number(p.is_active) === 0})">
              <i class="fa-solid ${Number(p.is_active) === 0 ? 'fa-eye' : 'fa-eye-slash'}"></i> ${Number(p.is_active) === 0 ? 'Hiện sản phẩm' : 'Ẩn sản phẩm'}
            </button>
          </div>
        </td>
      </tr>
    `).join('');

    bindPreviewButtons();
  }
  productPrevious.onclick = () => { if (productPage > 1) void window.loadAdminProducts(productPage - 1); };
  productNext.onclick = () => { if (productPage < productTotalPages) void window.loadAdminProducts(productPage + 1); };
  productPageSize.onchange = () => void window.loadAdminProducts(1);
  productSearch.oninput = () => {
    clearTimeout(productSearchTimer);
    productSearchTimer = setTimeout(() => void window.loadAdminProducts(1), 250);
  };
  if (productCategoryFilter) productCategoryFilter.onchange = () => void window.loadAdminProducts(1);

  async function loadProductCategoryFilter() {
    if (!productCategoryFilter) return;
    try {
      const categories = await AdminDashboard.get('/api/v1/categories/admin?all=1');
      const activeCategories = (Array.isArray(categories) ? categories : [])
        .filter(category => category.is_active !== false && Number(category.is_active) !== 0)
        .sort((left, right) => String(left.name).localeCompare(String(right.name), 'vi'));
      productCategoryFilter.innerHTML = '<option value="">Tất cả danh mục</option>'
        + activeCategories.map(category => `<option value="${AdminUI.escape(category.slug)}">${AdminUI.escape(category.name)}</option>`).join('');
      productCategoryFilter.disabled = false;
    } catch (error) {
      productCategoryFilter.innerHTML = '<option value="">Không tải được danh mục</option>';
      productCategoryFilter.disabled = true;
      const notice = document.getElementById('admin-products-notice');
      if (notice) notice.textContent = 'Không tải được danh mục lọc: ' + error.message;
    }
  }

  const setProductSelectValue = (id, value) => {
    const select = document.getElementById(id);
    if (!select || value === undefined || value === null || String(value) === '') return;
    const target = String(value);
    let option = [...select.options].find(item => item.value === target);
    if (!option) {
      option = document.createElement('option');
      option.value = target;
      option.textContent = target;
      select.appendChild(option);
    }
    select.value = target;
  };

  const setVariantColor = (card, color) => {
    const select = card.querySelector('.variant-color-select');
    const custom = card.querySelector('.variant-color-custom');
    if (!select || !color) return;
    const option = [...select.options].find(item => item.value === String(color));
    if (option) {
      select.value = option.value;
      if (custom) { custom.hidden = true; custom.required = false; custom.value = ''; }
      return;
    }
    select.value = '__custom__';
    if (custom) {
      custom.hidden = false;
      custom.required = true;
      custom.value = String(color);
    }
  };

  const productSizeMode = product => {
    const sizes = (product.variants || []).map(variant => String(variant.size || ''));
    if (product.category_slug === 'tui-xach') {
      return sizes.some(size => /\(/.test(size) || /mini|small|medium|large/i.test(size)) ? 'dimensions' : 'freesize';
    }
    return 'apparel';
  };

  const populateProductVariantForm = product => {
    const variantStock = variant => Number(variant?.stock_quantity ?? variant?.stockQuantity ?? variant?.stock ?? variant?.quantity ?? 0);
    const variantPrice = variant => Number(variant?.variant_price ?? variant?.variantPrice ?? variant?.price ?? 0);
    const groups = new Map();
    (product.variants || []).forEach(variant => {
      const color = String(variant.color || 'Đen Tuyền');
      if (!groups.has(color)) groups.set(color, []);
      groups.get(color).push(variant);
    });
    if (!groups.size) groups.set('Đen Tuyền', []);

    const addGroupButton = document.getElementById('btn-add-variant-color-group');
    while (document.querySelectorAll('#variant-color-groups .variant-color-card').length < groups.size) {
      addGroupButton?.click();
    }

    [...groups.entries()].forEach(([color, variants], index) => {
      const card = document.querySelectorAll('#variant-color-groups .variant-color-card')[index];
      if (!card) return;
      if (card.querySelector('.variant-bag-dim')) {
        const variant = variants[0];
        const dimension = String(variant?.color || '').match(/\(([^)]+)\)$/)?.[1];
        setVariantColor(card, color.replace(/\s*\([^)]*\)\s*$/, ''));
        if (dimension) setProductSelectValueForElement(card.querySelector('.variant-bag-dim'), dimension);
        card.dataset.variantId = Number(variant?.id || 0) || '';
        const stock = card.querySelector('.variant-bag-stock');
        const price = card.querySelector('.variant-bag-price');
        if (stock) { stock.value = variantStock(variant); stock.dataset.variantId = card.dataset.variantId; }
        if (price && variantPrice(variant) > 0) { price.value = variantPrice(variant).toLocaleString('en-US'); price.dataset.variantId = card.dataset.variantId; }
        return;
      }
      setVariantColor(card, color);
      variants.forEach(variant => {
        const size = String(variant.size || '').trim();
        let stock = [...card.querySelectorAll('.attr-size-stock')].find(input => String(input.dataset.size || '').trim() === size);
        let price = [...card.querySelectorAll('.attr-size-price')].find(input => String(input.dataset.size || '').trim() === size);
        if (!stock && !card.querySelector('.variant-bag-stock')) {
          const grid = card.querySelector('.variant-size-grid');
          if (grid) {
            const cell = document.createElement('div');
            cell.className = 'variant-size-cell';
            cell.innerHTML = `
              <div style="display:flex; align-items:center; justify-content:space-between; gap:0.35rem;">
                <span style="font-weight:700; font-size:0.8rem;">Size ${Commerce.escape(size)}</span>
                <input type="number" class="attr-size-stock" data-size="${Commerce.escape(size)}" value="0" min="0" aria-label="Tồn kho size ${Commerce.escape(size)}" style="width:68px; padding:0.22rem 0.35rem; font-size:0.78rem; border:1px solid #ccc; border-radius:3px;">
              </div>
              <input type="text" inputmode="numeric" data-format-number="thousands" class="attr-size-price" data-size="${Commerce.escape(size)}" placeholder="Giá bán nếu có hàng" min="1000" step="1000" aria-label="Giá bán size ${Commerce.escape(size)}" style="width:100%; padding:0.22rem 0.35rem; font-size:0.73rem; border:1px solid #e2e8f0; border-radius:3px;">
            `;
            grid.appendChild(cell);
            Commerce.initFormattedNumberInputs(cell);
            stock = cell.querySelector('.attr-size-stock');
            price = cell.querySelector('.attr-size-price');
          }
        }
        if (stock) { stock.value = variantStock(variant); stock.dataset.variantId = Number(variant.id || 0) || ''; }
        if (price && variantPrice(variant) > 0) { price.value = variantPrice(variant).toLocaleString('en-US'); price.dataset.variantId = Number(variant.id || 0) || ''; }
      });
    });
  };

  const setProductSelectValueForElement = (select, value) => {
    if (!select || value === undefined || value === null || String(value) === '') return;
    const target = String(value);
    if (![...select.options].some(option => option.value === target)) {
      const option = document.createElement('option');
      option.value = target;
      option.textContent = target;
      select.appendChild(option);
    }
    select.value = target;
  };

  window.editProduct = async id => {
    if (!AdminUI.productRows.get(Number(id))) return;
    try {
      const product = await AdminDashboard.get(`/api/v1/admin/products/${Number(id)}`);
      await window.openAddProductModal({ mode: 'edit', product });
    } catch (error) {
      await Commerce.notify(error.message);
    }
  };

  window.loadAdminProducts = (page = productPage) => {
    const version = ++productLoadVersion;
    productPage = Math.max(1, Number(page) || 1);
    const limit = Number(productPageSize.value) || 10;
    const search = productSearch.value.trim();
    const category = productCategoryFilter?.value || '';
    const tbody = document.getElementById('admin-products-tbody');
    if (!tbody) return;
    productPrevious.disabled = productNext.disabled = true;
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 2rem; color: var(--accent-gold);"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải dữ liệu sản phẩm từ CSDL...</td></tr>`;

    const notice = document.getElementById('admin-products-notice');
    if (notice) notice.textContent = '';
    const stockSummaryPromise = AdminDashboard.get('/api/v1/admin/stats').catch(error => {
      console.warn('Không tải được tổng quan tồn kho sản phẩm:', error);
      return null;
    });
    return Promise.all([
      AdminUI.loadProductsData({ page: productPage, limit, search, category }),
      stockSummaryPromise
    ])
      .then(([{ result, inventoryResult }, stockSummary]) => {
        if (version !== productLoadVersion) return;
        renderProductStockSummary(stockSummary);
        if (notice) notice.textContent = inventoryResult.status === 'success' ? '' : 'Chưa tải được số lượng tồn kho: ' + inventoryResult.message;
        if (result.status !== 'success') throw new Error(result.message);
        const inventory = new Map((inventoryResult.status === 'success' ? inventoryResult.data : []).map(row => [Number(row.product_id), row]));
        if (result.status === 'success' && result.data) {
          const prods = result.data;
          AdminUI.productRows.clear();
          prods.forEach(product => AdminUI.productRows.set(Number(product.id), product));
          productInventory = inventory;
          renderProducts(result.pagination || null);
        }
      })
      .catch(err => {
        if (version !== productLoadVersion) return;
        console.error('Lỗi tải sản phẩm admin:', err);
        AdminUI.productLoadError(err, tbody);
      });
  };

  // Ẩn/hiện sản phẩm bằng trạng thái, không xóa dữ liệu khỏi CSDL.
  window.toggleProductVisibility = AdminUI.toggleProductVisibility;

  // ===================================================================
  // 2. PHÂN HỆ QUẢN LÝ ĐƠN HÀNG (BỘ LỌC ĐA TIÊU CHÍ & REAL-TIME STATUS)
  // ===================================================================
  window.currentOrderStatusFilter = 'ALL';

  window.setOrderFilterStatus = (status) => {
    window.currentOrderStatusFilter = status;
    const container = document.getElementById('admin-orders-status-pills');
    if (container) {
      container.querySelectorAll('.review-pill').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-status') === status);
      });
    }
    void window.loadAdminOrders(1);
  };

  window.updateOrderPillCounts = (countsOrOrders) => {
    const counts = Array.isArray(countsOrOrders)
      ? {
          ALL: countsOrOrders.length,
          PENDING: countsOrOrders.filter(o => (o.status || '').toUpperCase() === 'PENDING').length,
          CONFIRMED: countsOrOrders.filter(o => ['CONFIRMED', 'PROCESSING'].includes((o.status || '').toUpperCase())).length,
          SHIPPED: countsOrOrders.filter(o => (o.status || '').toUpperCase() === 'SHIPPED').length,
          COMPLETED: countsOrOrders.filter(o => (o.status || '').toUpperCase() === 'COMPLETED').length,
          CANCELLED: countsOrOrders.filter(o => (o.status || '').toUpperCase() === 'CANCELLED').length
        }
      : (countsOrOrders || {});

    const elAll = document.getElementById('count-order-all');
    const elPending = document.getElementById('count-order-pending');
    const elConfirmed = document.getElementById('count-order-confirmed');
    const elShipped = document.getElementById('count-order-shipped');
    const elCompleted = document.getElementById('count-order-completed');
    const elCancelled = document.getElementById('count-order-cancelled');

    if (elAll) elAll.textContent = `(${Number(counts.ALL || 0)})`;
    if (elPending) elPending.textContent = `(${Number(counts.PENDING || 0)})`;
    if (elConfirmed) elConfirmed.textContent = `(${Number(counts.CONFIRMED || 0)})`;
    if (elShipped) elShipped.textContent = `(${Number(counts.SHIPPED || 0)})`;
    if (elCompleted) elCompleted.textContent = `(${Number(counts.COMPLETED || 0)})`;
    if (elCancelled) elCancelled.textContent = `(${Number(counts.CANCELLED || 0)})`;
  };

  let orderPage = 1;
  let orderTotalPages = 1;
  let orderLoadVersion = 0;
  let orderSearchTimer = null;
  const pageSize = document.getElementById('admin-order-page-size');
  const pageInfo = document.getElementById('admin-order-page-info');
  const previous = document.getElementById('admin-order-prev');
  const next = document.getElementById('admin-order-next');
  previous.onclick = () => { if (orderPage > 1) void window.loadAdminOrders(orderPage - 1); };
  next.onclick = () => { if (orderPage < orderTotalPages) void window.loadAdminOrders(orderPage + 1); };
  pageSize.onchange = () => void window.loadAdminOrders(1);

  window.filterAdminOrders = (reset = true) => {
    clearTimeout(orderSearchTimer);
    orderSearchTimer = setTimeout(() => void window.loadAdminOrders(reset ? 1 : orderPage), 220);
  };

  function renderAdminOrdersTable(filtered, pagination) {
    const tbody = document.getElementById('admin-orders-tbody');
    if (!tbody) return;
    const limit = Number(pagination?.limit || pageSize.value || 10);
    orderPage = Math.max(1, Number(pagination?.page) || 1);
    orderTotalPages = Math.max(1, Number(pagination?.totalPages) || 1);
    const total = Number(pagination?.total ?? filtered.length);
    const offset = (orderPage - 1) * limit;
    window.filteredAdminOrders = filtered;
    previous.disabled = orderPage <= 1;
    next.disabled = orderPage >= orderTotalPages;
    pageInfo.textContent = total
      ? `Đơn ${offset + 1}–${Math.min(offset + filtered.length, total)} / ${total} · Trang ${orderPage}/${orderTotalPages}`
      : '0 đơn hàng';

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding: 2.5rem; color: var(--text-muted);"><i class="fa-solid fa-inbox" style="font-size: 1.8rem; display:block; margin-bottom: 0.5rem; opacity: 0.4;"></i>Không tìm thấy đơn hàng nào khớp với bộ lọc hiện tại.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map(o => {
      const statusUpper = (o.status || '').toUpperCase();
      const statusClass = statusUpper === 'COMPLETED' ? 'active' : (statusUpper === 'SHIPPED' ? 'shipped' : (['CONFIRMED', 'PROCESSING'].includes(statusUpper) ? 'gold' : (statusUpper === 'CANCELLED' ? 'delete' : 'pending')));
      const statusLabel = AdminDashboard.status(statusUpper, o);

      const isPaid = (o.payment_status || '').toUpperCase() === 'PAID';
      const payBadge = o.refund_pending
        ? '<a class="status-badge pending" href="admin.html?view=refunds">Chờ hoàn tiền</a>'
        : o.payment_status === 'REFUNDED' ? '<span class="status-badge gold">Đã hoàn tiền</span>'
        : isPaid
        ? '<span style="background: #e8f5e9; color: #2e7d32; padding: 2px 8px; border-radius: 10px; font-size: 0.72rem; font-weight: 700; white-space: nowrap;">Đã TT</span>'
        : '<span style="background: #ffebee; color: #c62828; padding: 2px 8px; border-radius: 10px; font-size: 0.72rem; font-weight: 700; white-space: nowrap;">Chưa TT</span>';

      const isFinal = ['COMPLETED', 'CANCELLED'].includes(statusUpper);

      return `
        <tr>
          <td><strong style="color: var(--primary-dark);">${o.order_code}</strong></td>
          <td>${AdminUI.escape(o.customer_name || 'Khách Hàng')} </td>
          <td>${AdminUI.escape(o.phone_number || o.customer_phone || 'Chưa cung cấp')}</td>
          <td style="max-width: 200px; font-size: 0.82rem; color: var(--text-muted);" title="${AdminUI.escape(o.shipping_address || '')}">${AdminUI.escape(o.shipping_address || 'Chưa cung cấp')}</td>
          <td><strong>${Number(o.items_count || 0)}</strong> mặt hàng</td>
          <td><strong>${Number(o.total_amount).toLocaleString('en-US')} ₫</strong></td>
          <td>${o.payment_method} ${payBadge}</td>
          <td><span class="status-badge ${statusClass}">${statusLabel}</span></td>
          <td>
            <div class="table-actions-cell" style="flex-wrap: nowrap; gap: 6px;">
              <select aria-label="Cập nhật đơn ${AdminUI.escape(o.order_code)}" onchange="updateOrderStatus(${Number(o.id)}, this)" ${isFinal ? 'disabled title="Đơn hàng đã kết thúc"' : ''}
                style="padding: 0.35rem 0.5rem; font-size:0.78rem; border-radius:4px; border:1px solid var(--border-light); background: ${isFinal ? '#f5f5f5' : '#fff'}; cursor: ${isFinal ? 'not-allowed' : 'pointer'};">
                <option value="${statusUpper}" selected>${AdminUI.escape(statusLabel)}</option>
                ${(orderTransitions[statusUpper] || []).filter(value => value !== 'CONFIRMED' || statusLabel !== 'Chờ thanh toán')
                  .map(value => `<option value="${value}">${AdminDashboard.status(value, o)}</option>`).join('') || ''}
              </select>
              <button class="admin-action-btn btn-edit" onclick="generatePDFInvoice(${Number(o.id)})" title="Xem chi tiết và in hóa đơn">
                <i class="fa-solid fa-eye" style="color:#8a6a2f;"></i> Chi tiết
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  };

  window.loadAdminOrders = async (page = orderPage) => {
    const version = ++orderLoadVersion;
    orderPage = Math.max(1, Number(page) || 1);
    const tbody = document.getElementById('admin-orders-tbody');
    tbody.innerHTML = '<tr><td colspan="9" role="status"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải danh sách đơn hàng…</td></tr>';
    previous.disabled = next.disabled = true;
    try {
      const searchVal = (document.getElementById('admin-orders-search')?.value || '').trim();
      const payVal = document.getElementById('admin-orders-pay-filter')?.value || 'ALL';
      const params = {
        page: orderPage,
        limit: Number(pageSize.value) || 10,
        status: window.currentOrderStatusFilter || 'ALL',
        search: searchVal,
        paymentStatus: (payVal === 'PAID' || payVal === 'UNPAID') ? payVal : '',
        paymentMethod: (payVal === 'COD' || payVal === 'SEPAY_QR') ? payVal : '',
        startDate: document.getElementById('admin-orders-start-date')?.value || '',
        endDate: document.getElementById('admin-orders-end-date')?.value || ''
      };
      const envelope = await AdminDashboard.orders(params);
      if (version !== orderLoadVersion) return;
      const orders = Array.isArray(envelope?.data) ? envelope.data : [];
      window.adminOrdersData = orders;
      window.updateOrderPillCounts(envelope?.statusCounts || orders);
      renderAdminOrdersTable(orders, envelope?.pagination);
    } catch (error) {
      if (version !== orderLoadVersion) return;
      tbody.innerHTML = '<tr><td colspan="9">Không tải được danh sách đơn hàng.</td></tr>';
      if (await Commerce.dialog('Không tải được đơn hàng', `<p>${Commerce.escape(error.message)}</p>`, 'Thử lại')) {
        void window.loadAdminOrders(orderPage);
      }
    }
  };

  const orderTransitions = {
    // The order-management screen cannot perform the warehouse hand-off.
    // Confirmation remains a separate warehouse action in the fulfilment flow.
    PENDING: ['CANCELLED'],
    CONFIRMED: ['SHIPPED', 'CANCELLED'],
    PROCESSING: ['SHIPPED', 'CANCELLED'],
    SHIPPED: ['COMPLETED']
  };
  const pendingStatusUpdates = new Set();
  window.updateOrderStatus = async (orderId, select) => {
    const order = window.adminOrdersData?.find(item => Number(item.id) === orderId);
    if (!order) return;
    const currentStatus = order.status.toUpperCase();
    const nextStatus = select.value;
    const nextLabel = select.selectedOptions[0].textContent;
    const currentLabel = [...select.options].find(option => option.value === currentStatus)?.textContent || currentStatus;
    select.value = currentStatus;
    if (currentStatus === nextStatus || pendingStatusUpdates.has(orderId)) return;

    const code = AdminUI.escape(order.order_code || ('#' + orderId));
    pendingStatusUpdates.add(orderId);
    select.disabled = true;
    try {
      const confirmed = await Commerce.dialog('Xác nhận cập nhật đơn hàng', `
        <dl class="commerce-details">
          <dt>Mã đơn</dt><dd>${code}</dd>
          <dt>Hiện tại</dt><dd>${AdminUI.escape(currentLabel)}</dd>
          <dt>Trạng thái mới</dt><dd>${AdminUI.escape(nextLabel)}</dd>
        </dl>
        ${nextStatus === 'CONFIRMED' ? '<p class="admin-warning"><i class="fa-solid fa-warehouse"></i> Xác nhận rằng kho đã kiểm đủ hàng. Thao tác này sẽ ghi nhận xuất kho và chuyển đơn sang trạng thái chờ bên vận chuyển lấy.</p>' : ''}
        ${nextStatus === 'SHIPPED' ? `<label>Mã vận đơn<input name="trackingCode" required maxlength="50" value="${AdminUI.escape(order.tracking_code || '')}" placeholder="Nhập mã do đơn vị vận chuyển cấp"></label><p class="admin-muted">Nhập mã vận đơn sau khi bàn giao cho đơn vị vận chuyển.</p>` : ''}`, 'Xác nhận cập nhật');
      if (!confirmed) return;

      select.selectedOptions[0].textContent = 'Đang cập nhật…';
      const result = await AdminDashboard.request(`/api/v1/orders/${orderId}/status`, {
        method: 'PUT', body: JSON.stringify({ status: nextStatus, trackingCode: confirmed?.trackingCode?.trim() || undefined })
      });
      window.loadAdminOrders();
      loadAdminStats();
      await Commerce.dialog('Đã cập nhật đơn hàng', `<p>Đơn <strong>${code}</strong> đã chuyển sang <strong>${AdminUI.escape(nextLabel)}</strong>.</p>${result?.refundPending ? '<p>Khoản đã thanh toán đang chờ hoàn tiền.</p>' : ''}`, 'Đã hiểu');
    } catch (error) {
      await Commerce.dialog('Không thể cập nhật đơn hàng', `<p>${AdminUI.escape(error.message)}</p>`, 'Đã hiểu');
    } finally {
      pendingStatusUpdates.delete(orderId);
      if (select.selectedOptions[0]) select.selectedOptions[0].textContent = currentLabel;
      select.disabled = false;
    }
  };

  // Kho đơn hàng: chỉ hiển thị PENDING để kho chuẩn bị và xác nhận theo lô.
  let warehouseOrderPage = 1;
  let warehouseOrderTotalPages = 1;
  let warehouseOrderLoadVersion = 0;
  const warehouseOrderPendingActions = new Set();
  const warehouseOrderTbody = document.getElementById('warehouse-orders-tbody');
  const warehouseOrderPageInfo = document.getElementById('warehouse-order-page-info');
  const warehouseOrderPrevious = document.getElementById('warehouse-order-prev');
  const warehouseOrderNext = document.getElementById('warehouse-order-next');
  const warehouseOrderPageSize = document.getElementById('warehouse-order-page-size');
  const warehouseOrderReload = document.getElementById('warehouse-orders-reload');

  const warehousePaymentLabel = order => {
    if (order.payment_method === 'COD') return `COD · ${order.payment_status === 'PAID' ? 'Đã thanh toán' : 'Chưa thanh toán'}`;
    return `SePay VietQR · ${order.payment_status === 'PAID' ? 'Đã thanh toán' : 'Chờ thanh toán'}`;
  };

  function renderWarehouseOrders(orders, pagination) {
    if (!warehouseOrderTbody) return;
    warehouseOrderPage = Math.max(1, Number(pagination?.page) || 1);
    warehouseOrderTotalPages = Math.max(1, Number(pagination?.totalPages) || 1);
    const total = Number(pagination?.total || orders.length);
    const limit = Number(pagination?.limit || warehouseOrderPageSize?.value || 10);
    const offset = (warehouseOrderPage - 1) * limit;
    if (warehouseOrderPageInfo) {
      warehouseOrderPageInfo.textContent = total
        ? `Đơn ${offset + 1}–${Math.min(offset + orders.length, total)} / ${total} · Trang ${warehouseOrderPage}/${warehouseOrderTotalPages}`
        : 'Không có đơn đang chờ kho';
    }
    if (warehouseOrderPrevious) warehouseOrderPrevious.disabled = warehouseOrderPage <= 1;
    if (warehouseOrderNext) warehouseOrderNext.disabled = warehouseOrderPage >= warehouseOrderTotalPages;

    if (!orders.length) {
      warehouseOrderTbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:2.5rem;color:var(--text-muted);"><i class="fa-solid fa-box-open" style="font-size:1.8rem;display:block;margin-bottom:.6rem;opacity:.45;"></i>Hiện không có đơn nào đang chờ kho xác nhận.</td></tr>';
      return;
    }

    warehouseOrderTbody.innerHTML = orders.map(order => `
      <tr>
        <td><strong style="color:var(--primary-dark);">${AdminUI.escape(order.order_code || '')}</strong></td>
        <td>${AdminUI.escape(order.customer_name || 'Khách hàng')}<br><small>${AdminUI.escape(order.phone_number || order.customer_phone || '')}</small></td>
        <td><strong>${Number(order.items_count || 0)}</strong> mặt hàng</td>
        <td><strong>${Number(order.total_amount || 0).toLocaleString('en-US')} ₫</strong></td>
        <td>${AdminUI.escape(warehousePaymentLabel(order))}</td>
        <td>${AdminUI.escape(new Date(order.created_at).toLocaleString('vi-VN'))}</td>
        <td>
          <div class="table-actions-cell" style="flex-wrap:wrap;gap:6px;">
            <button type="button" class="btn-primary-luxury warehouse-confirm-order-btn" data-warehouse-order-id="${Number(order.id)}" style="padding:.45rem .7rem;font-size:.72rem;">
              <i class="fa-solid fa-clipboard-check"></i> Xác nhận kho
            </button>
            <button type="button" class="admin-action-btn btn-edit" onclick="generatePDFInvoice(${Number(order.id)})" title="Xem và in hóa đơn">
              <i class="fa-solid fa-file-invoice"></i> Hóa đơn
            </button>
          </div>
        </td>
      </tr>
    `).join('');
  }

  window.loadWarehouseOrders = async (page = warehouseOrderPage) => {
    if (!warehouseOrderTbody) return;
    const version = ++warehouseOrderLoadVersion;
    warehouseOrderPage = Math.max(1, Number(page) || 1);
    warehouseOrderTbody.innerHTML = '<tr><td colspan="7" role="status" style="text-align:center;padding:2rem;"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải đơn chờ kho...</td></tr>';
    if (warehouseOrderPrevious) warehouseOrderPrevious.disabled = true;
    if (warehouseOrderNext) warehouseOrderNext.disabled = true;
    try {
      const envelope = await AdminDashboard.orders({
        page: warehouseOrderPage,
        limit: Number(warehouseOrderPageSize?.value) || 10,
        status: 'PENDING'
      });
      if (version !== warehouseOrderLoadVersion) return;
      const orders = Array.isArray(envelope?.data) ? envelope.data : [];
      window.warehouseOrdersData = orders;
      renderWarehouseOrders(orders, envelope?.pagination);
    } catch (error) {
      if (version !== warehouseOrderLoadVersion) return;
      warehouseOrderTbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:2rem;color:#b91c1c;">Không tải được đơn kho: ${AdminUI.escape(error.message)}</td></tr>`;
      if (warehouseOrderPageInfo) warehouseOrderPageInfo.textContent = 'Không tải được dữ liệu';
    }
  };

  window.confirmWarehouseOrder = async (orderId, button) => {
    const order = window.warehouseOrdersData?.find(item => Number(item.id) === Number(orderId));
    if (!order || warehouseOrderPendingActions.has(Number(orderId))) return;
    warehouseOrderPendingActions.add(Number(orderId));
    if (button) button.disabled = true;
    try {
      const confirmed = await Commerce.dialog(
        'Xác nhận kho',
        `<p>Kho đã kiểm đủ hàng cho đơn <strong>${AdminUI.escape(order.order_code || `#${orderId}`)}</strong> chưa?</p>
         <p class="admin-warning"><i class="fa-solid fa-boxes-packing"></i> Xác nhận sẽ ghi nhận xuất kho, chuyển đơn sang <strong>Đã xác nhận</strong> và chờ đơn vị vận chuyển lấy hàng.</p>`,
        'Xác nhận đã chuẩn bị hàng'
      );
      if (!confirmed) return;
      await AdminDashboard.request(`/api/v1/orders/${Number(orderId)}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status: 'CONFIRMED' })
      });
      await Commerce.dialog('Đã xác nhận kho', `<p>Đơn <strong>${AdminUI.escape(order.order_code || `#${orderId}`)}</strong> đã chuyển sang <strong>Đã xác nhận</strong> và ghi nhận xuất kho.</p>`, 'Đã hiểu');
      void window.loadWarehouseOrders(warehouseOrderPage);
    } catch (error) {
      await Commerce.dialog('Không thể xác nhận kho', `<p>${AdminUI.escape(error.message)}</p>`, 'Đã hiểu');
    } finally {
      warehouseOrderPendingActions.delete(Number(orderId));
      if (button) button.disabled = false;
    }
  };

  warehouseOrderTbody?.addEventListener('click', event => {
    const button = event.target.closest('[data-warehouse-order-id]');
    if (button) void window.confirmWarehouseOrder(Number(button.dataset.warehouseOrderId), button);
  });
  if (warehouseOrderPrevious) warehouseOrderPrevious.onclick = () => { if (warehouseOrderPage > 1) void window.loadWarehouseOrders(warehouseOrderPage - 1); };
  if (warehouseOrderNext) warehouseOrderNext.onclick = () => { if (warehouseOrderPage < warehouseOrderTotalPages) void window.loadWarehouseOrders(warehouseOrderPage + 1); };
  if (warehouseOrderPageSize) warehouseOrderPageSize.onchange = () => void window.loadWarehouseOrders(1);
  if (warehouseOrderReload) warehouseOrderReload.onclick = () => void window.loadWarehouseOrders(warehouseOrderPage);

  // 4. Danh Sách Đánh Giá Khách Hàng Từ Database (10 đánh giá mỗi trang)
  let currentReviewsPage = 1;
  window.loadAdminReviews = (page = currentReviewsPage) => {
    const tbody = document.getElementById('admin-reviews-tbody');
    const paginationEl = document.getElementById('admin-reviews-pagination');
    if (!tbody) return;
    currentReviewsPage = Math.max(1, Number(page) || 1);
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding: 2rem; color: var(--accent-gold);"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải đánh giá từ CSDL...</td></tr>`;
    if (paginationEl) paginationEl.hidden = true;

    window.ApiClient.get(`/api/v1/admin/reviews?page=${currentReviewsPage}&limit=10`)
      .then(result => {
        if (result.status === 'success' && result.data) {
          const reviews = result.data;
          if (reviews.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding: 2rem;">Chưa có đánh giá nào trong CSDL.</td></tr>`;
            Commerce.renderPagination(paginationEl, null);
            return;
          }

          tbody.innerHTML = reviews.map(r => `
            <tr>
              <td><strong>${AdminUI.escape(r.user_name)}</strong><br><span style="font-size:0.7rem; color:#2e7d32;">✓ ${r.is_verified_buyer ? 'Đã Mua Hàng' : 'Khách Mới'}</span></td>
              <td>${AdminUI.escape(r.product_name || ('Sản phẩm #' + r.product_id))}</td>
              <td><span style="color:var(--accent-gold);">${'★'.repeat(r.rating || 5)} ${r.rating}.0</span></td>
              <td>"${AdminUI.escape(r.comment)}"</td>
              <td>${r.created_at ? new Date(r.created_at).toLocaleDateString('vi-VN') : 'Mới đây'}</td>
              <td><span class="status-badge ${r.is_verified_buyer ? 'active' : 'pending'}">${r.is_verified_buyer ? 'Đã Duyệt' : 'Chờ Duyệt'}</span></td>
              <td>
                <div class="table-actions-cell">
                  ${!r.is_verified_buyer ? `<button class="admin-action-btn btn-approve" onclick="approveReview(${r.id})"><i class="fa-solid fa-check"></i> Duyệt</button>` : ''}
                  <button class="admin-action-btn btn-delete" onclick="deleteReview(${r.id})"><i class="fa-solid fa-trash"></i> Xóa</button>
                </div>
              </td>
            </tr>
          `).join('');

          Commerce.renderPagination(paginationEl, result.pagination, nextPage => window.loadAdminReviews(nextPage), 'đánh giá');
        }
      })
      .catch(err => {
        console.error('Lỗi tải đánh giá admin:', err);
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:red;">Lỗi tải đánh giá từ CSDL.</td></tr>`;
        Commerce.renderPagination(paginationEl, null);
      });
  };

  window.approveReview = async (id) => {
    try {
      const data = await window.ApiClient.put(`/api/v1/reviews/${id}/approve`);
      if (data.status !== 'success') throw new Error(data.message);
      await Commerce.notify(data.message || 'Đã duyệt đánh giá thành công!');
      window.loadAdminReviews();
      loadAdminStats();
    } catch (err) {
      await Commerce.notify('Lỗi duyệt đánh giá: ' + err.message);
    }
  };

  window.deleteReview = async (id) => {
    const confirmed = await Commerce.dialog('Xác nhận xóa đánh giá', `<p>Bạn có chắc chắn muốn xóa đánh giá <strong>#${id}</strong> này?</p>`, 'Xác nhận xóa');
    if (!confirmed) return;
    try {
      const data = await window.ApiClient.delete(`/api/v1/reviews/${id}`);
      if (data.status !== 'success') throw new Error(data.message);
      await Commerce.notify(data.message || 'Đã xóa đánh giá thành công!');
      window.loadAdminReviews();
      loadAdminStats();
    } catch (err) {
      await Commerce.notify('Lỗi xóa đánh giá: ' + err.message);
    }
  };

  // 5. Danh Sách Khách Hàng & Quản Lý Khách Hàng Từ Database
  let allAdminCustomers = [];
  let currentCustomersPage = 1;
  const CUSTOMERS_PAGE_SIZE = 10;

  function escapeCsvFormula(value) {
    const str = String(value ?? '');
    const safe = /^[=+\-@\t\r]/.test(str.trimStart()) ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
  }

  window.renderAdminCustomersTable = (customers, pagination = null) => {
    const tbody = document.getElementById('admin-customers-tbody');
    if (!tbody) return;

    const totalCount = pagination ? pagination.total : (customers?.length || 0);
    const countSubtitle = document.getElementById('admin-customers-count-subtitle');
    if (countSubtitle) {
      countSubtitle.textContent = `Tổng cộng ${totalCount} khách hàng phù hợp trong hệ thống`;
    }

    if (!customers || customers.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding: 2rem; color: var(--text-muted);"><i class="fa-solid fa-circle-info"></i> Không tìm thấy khách hàng nào phù hợp với bộ lọc.</td></tr>`;
    } else {
      tbody.innerHTML = customers.map(u => {
        const initials = (u.full_name || 'KH').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
        const tier = (u.vip_tier || 'STANDARD').toUpperCase();
        let tierBadge = `<span class="status-badge" style="background:#f1f1f1; color:#555;">Tiêu Chuẩn</span>`;
        if (tier === 'VIP' || tier.includes('DIAMOND')) {
          tierBadge = `<span class="status-badge" style="background:linear-gradient(135deg, #121212, #43341b); color:var(--accent-gold); font-weight:700; border:1px solid var(--accent-gold);"><i class="fa-solid fa-gem"></i> VIP Thượng Khách</span>`;
        } else if (tier.includes('PLATINUM')) {
          tierBadge = `<span class="status-badge gold" style="font-weight:700;"><i class="fa-solid fa-crown"></i> Platinum VIP</span>`;
        } else if (tier.includes('GOLD')) {
          tierBadge = `<span class="status-badge" style="background:#fef3c7; color:#92400e; font-weight:700; border:1px solid #fcd34d;"><i class="fa-solid fa-medal"></i> Gold VIP</span>`;
        } else if (tier.includes('SILVER')) {
          tierBadge = `<span class="status-badge" style="background:#f3f4f6; color:#4b5563; font-weight:600;"><i class="fa-solid fa-star"></i> Silver VIP</span>`;
        }

        const isActive = u.is_active !== false && u.is_active !== 0;
        const statusBadge = isActive
          ? `<span class="status-badge active">Hoạt động</span>`
          : `<span class="status-badge" style="background:#fee2e2; color:#b91c1c; font-weight:700;" title="${AdminUI.escape(u.locked_reason || 'Đã bị khóa')}"><i class="fa-solid fa-lock"></i> Đã khóa</span>`;

        const safeUserJson = encodeURIComponent(JSON.stringify(u));

        return `
          <tr>
            <td>
              <div style="display:flex; align-items:center; gap:0.6rem;">
                <div style="width:34px; height:34px; border-radius:50%; background:var(--primary-dark); color:var(--accent-gold); display:flex; align-items:center; justify-content:center; font-weight:bold; font-size:0.78rem;">${AdminUI.escape(initials)}</div>
                <div>
                  <strong>${AdminUI.escape(u.full_name)}</strong>
                  <div style="font-size:0.74rem; color:var(--text-muted);">ID: #${Number(u.id)}</div>
                </div>
              </div>
            </td>
            <td>${tierBadge}</td>
            <td>${AdminUI.escape(u.phone || 'Chưa cung cấp')}</td>
            <td>${AdminUI.escape(u.email)}</td>
            <td><strong style="color:var(--accent-gold);">${Number(u.total_spent || 0).toLocaleString('en-US')} ₫</strong></td>
            <td>${statusBadge}</td>
            <td style="text-align: center;">
              <div style="display:inline-flex; gap:0.35rem; flex-wrap:wrap; justify-content:center;">
                <button type="button" class="admin-action-btn btn-edit" title="Chỉnh sửa hạng thành viên" data-action="edit" data-user="${safeUserJson}">
                  <i class="fa-solid fa-pen-to-square"></i> Sửa
                </button>
                <button type="button" class="admin-action-btn btn-edit" title="Xem chi tiết hồ sơ & đơn hàng" data-action="details" data-id="${Number(u.id)}">
                  <i class="fa-solid fa-circle-info"></i> Chi Tiết
                </button>
                <button type="button" class="admin-action-btn" title="${isActive ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}"
                  style="${isActive ? 'background:#fee2e2; color:#b91c1c; border:1px solid #fca5a5;' : 'background:#dcfce7; color:#166534; border:1px solid #86efac;'}"
                  data-action="toggle-status" data-id="${Number(u.id)}" data-name="${AdminUI.escape(u.full_name)}" data-email="${AdminUI.escape(u.email)}" data-active="${isActive ? '1' : '0'}">
                  <i class="fa-solid ${isActive ? 'fa-lock' : 'fa-unlock'}"></i> ${isActive ? 'Khóa' : 'Mở Khóa'}
                </button>
              </div>
            </td>
          </tr>
        `;
      }).join('');
    }

    const pagEl = document.getElementById('admin-customers-pagination');
    if (pagEl && pagination) {
      pagEl.innerHTML = `
        <span style="color:var(--text-muted);">Trang <strong>${pagination.page}</strong> / ${pagination.totalPages} (${pagination.total} tài khoản)</span>
        <div style="display:flex; gap:0.45rem;">
          <button type="button" class="admin-action-btn" ${pagination.page <= 1 ? 'disabled' : ''} data-page="${pagination.page - 1}">← Trước</button>
          <button type="button" class="admin-action-btn" ${pagination.page >= pagination.totalPages ? 'disabled' : ''} data-page="${pagination.page + 1}">Sau →</button>
        </div>
      `;
      pagEl.querySelectorAll('button[data-page]').forEach(btn => {
        btn.addEventListener('click', () => window.loadAdminCustomers(Number(btn.dataset.page)));
      });
    }
  };

  function getCustomerFilterParams() {
    return {
      search: (document.getElementById('admin-customer-search-input')?.value || '').trim(),
      tier: (document.getElementById('admin-customer-filter-tier')?.value || '').trim(),
      status: (document.getElementById('admin-customer-filter-status')?.value || '').trim()
    };
  }

  let customerSearchTimer = null;
  window.filterAdminCustomers = () => {
    clearTimeout(customerSearchTimer);
    customerSearchTimer = setTimeout(() => window.loadAdminCustomers(1), 220);
  };

  window.loadAdminCustomers = (page = currentCustomersPage) => {
    const tbody = document.getElementById('admin-customers-tbody');
    if (!tbody) return;
    currentCustomersPage = Math.max(1, Number(page) || 1);
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding: 2rem; color: var(--accent-gold);"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải danh sách khách hàng từ CSDL...</td></tr>`;

    const filters = getCustomerFilterParams();
    const params = new URLSearchParams({
      page: String(currentCustomersPage),
      limit: String(CUSTOMERS_PAGE_SIZE)
    });
    if (filters.search) params.set('search', filters.search);
    if (filters.tier) params.set('tier', filters.tier);
    if (filters.status) params.set('status', filters.status);

    window.ApiClient.get(`/api/v1/users?${params.toString()}`)
      .then(result => {
        if (result.status === 'success' && result.data) {
          allAdminCustomers = result.data;
          window.renderAdminCustomersTable(result.data, result.pagination || null);
        }
      })
      .catch(err => {
        console.error('Lỗi tải khách hàng admin:', err);
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:red;">Lỗi tải khách hàng từ CSDL.</td></tr>`;
      });
  };

  // Modal Sửa Khách Hàng
  window.openEditCustomerModal = (userJsonEncoded) => {
    try {
      const user = JSON.parse(decodeURIComponent(userJsonEncoded));
      document.getElementById('edit-cust-id').value = user.id;
      document.getElementById('edit-cust-id-display').textContent = user.id;
      document.getElementById('edit-cust-fullname').value = user.full_name || '';
      document.getElementById('edit-cust-email').value = user.email || '';
      document.getElementById('edit-cust-phone').value = user.phone || '';
      document.getElementById('edit-cust-address').value = user.address || '';
      document.getElementById('edit-cust-tier').value = user.vip_tier_floor || 'STANDARD';
      document.getElementById('edit-cust-reason').value = '';
      document.getElementById('edit-cust-effective-tier').textContent =
        'Hạng hiện tại: ' + (user.vip_tier || 'STANDARD') + ' · Đã chi ' + Number(user.total_spent || 0).toLocaleString('en-US') + ' ₫';

      const modal = document.getElementById('admin-edit-customer-modal');
      if (modal) {
        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
      }
    } catch (e) {
      console.error('Lỗi mở modal sửa khách hàng:', e);
    }
  };

  window.closeEditCustomerModal = () => {
    const modal = document.getElementById('admin-edit-customer-modal');
    if (modal) {
      modal.classList.remove('active');
      document.body.style.overflow = '';
    }
  };

  // Khóa / Mở Khóa Tài Khoản Khách Hàng (Kèm Lý Do + Gửi Gmail)
  window.toggleAdminCustomerStatus = async (userId, userName, userEmail, isCurrentlyActive) => {
    const nextActive = !isCurrentlyActive;
    const actionLabel = nextActive ? 'Mở khóa' : 'Khóa';

    const dialogResult = await Commerce.dialog(
      `${actionLabel} tài khoản khách hàng`,
      `<p>Bạn đang chọn <strong>${actionLabel.toLowerCase()}</strong> tài khoản <strong>${AdminUI.escape(userName)}</strong> (${AdminUI.escape(userEmail)}).</p>
       <div style="margin-top:0.75rem;">
         <label for="cust-status-reason-input" style="display:block;font-weight:700;margin-bottom:0.35rem;">
           ${nextActive ? 'Lý do mở khóa (tùy chọn):' : 'Lý do khóa tài khoản * (bắt buộc & gửi về Gmail người dùng):'}
         </label>
         <textarea id="cust-status-reason-input" name="reason" rows="3" ${nextActive ? '' : 'required minlength="3"'} maxlength="500"
           placeholder="${nextActive ? 'Ví dụ: Đã xác minh thông tin tài khoản.' : 'Ví dụ: Phát hiện hành vi đặt đơn ảo nhiều lần không nhận hàng.'}"
           style="width:100%;padding:0.55rem;border:1px solid #d4cbb8;border-radius:6px;font:inherit;"></textarea>
       </div>`,
      `Xác nhận ${actionLabel.toLowerCase()}`
    );
    if (!dialogResult) return;

    const capturedReason = String(dialogResult.reason || '').trim();
    if (!nextActive && capturedReason.length < 3) {
      await Commerce.notify('Vui lòng nhập lý do khóa tài khoản (tối thiểu 3 ký tự).');
      return;
    }

    try {
      const res = await AdminDashboard.request(`/api/v1/users/${Number(userId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextActive, reason: capturedReason })
      });
      await Commerce.notify(res.message || `Đã ${actionLabel.toLowerCase()} tài khoản thành công!`);
      window.loadAdminCustomers(currentCustomersPage);
    } catch (err) {
      await Commerce.notify('Lỗi: ' + err.message);
    }
  };

  // Xuất Excel Khách Hàng (CSV - xuất toàn bộ theo bộ lọc & chống Formula Injection)
  window.exportCustomersCSV = async () => {
    try {
      const filters = getCustomerFilterParams();
      const params = new URLSearchParams({ all: '1' });
      if (filters.search) params.set('search', filters.search);
      if (filters.tier) params.set('tier', filters.tier);
      if (filters.status) params.set('status', filters.status);
      const res = await window.ApiClient.get(`/api/v1/users?${params.toString()}`);
      const rowsToExport = (res.data || []).filter(user => String(user.role_name || 'CUSTOMER').toUpperCase() === 'CUSTOMER');
      if (rowsToExport.length === 0) {
        await Commerce.notify('Không có dữ liệu khách hàng để xuất.');
        return;
      }
      let csvContent = "\uFEFFMã Khách Hàng,Họ Và Tên,Email,Số Điện Thoại,Địa Chỉ,Hạng Thành Viên,Điểm VIP,Tổng Chi Tiêu (VNĐ),Trạng Thái,Lý Do Khóa,Ngày Tham Gia\n";
      rowsToExport.forEach(u => {
        const isActive = u.is_active !== false && u.is_active !== 0;
        const row = [
          Number(u.id),
          escapeCsvFormula(u.full_name || ''),
          escapeCsvFormula(u.email || ''),
          escapeCsvFormula(u.phone || ''),
          escapeCsvFormula(u.address || ''),
          escapeCsvFormula(u.vip_tier || 'STANDARD'),
          Number(u.vip_points || 0),
          Number(u.total_spent || 0),
          escapeCsvFormula(isActive ? 'Hoạt động' : 'Đã khóa'),
          escapeCsvFormula(u.locked_reason || ''),
          escapeCsvFormula((u.created_at || '').substring(0, 10))
        ];
        csvContent += row.join(",") + "\n";
      });
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Danh_Sach_Khach_Hang_AURALIE_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      await Commerce.notify('Lỗi xuất CSV: ' + err.message);
    }
  };

  let currentJourneyUserId = null;
  const CJ_EVENT_LABELS = {
    login: 'Đăng nhập',
    logout: 'Đăng xuất',
    register: 'Đăng ký',
    page_view: 'Xem trang',
    page_exit: 'Rời trang',
    category_view: 'Xem danh mục',
    product_view: 'Xem sản phẩm',
    product_variant_select: 'Chọn màu/size',
    add_to_cart: 'Thêm vào giỏ',
    remove_from_cart: 'Xóa khỏi giỏ',
    update_cart_quantity: 'Đổi SL giỏ',
    cart_view: 'Xem giỏ hàng',
    wishlist_add: 'Yêu thích SP',
    search: 'Tìm kiếm',
    search_no_result: 'Tìm 0 kết quả',
    checkout_start: 'Bắt đầu thanh toán',
    checkout_information_submit: 'Gửi TT giao hàng',
    payment_method_select: 'Chọn PT thanh toán',
    coupon_apply: 'Áp mã ưu đãi',
    purchase: 'Hoàn tất đơn hàng',
    banner_view: 'Xem banner',
    banner_click: 'Nhấp banner'
  };

  function formatJourneyProperties(raw) {
    if (!raw) return '-';
    try {
      const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!obj || typeof obj !== 'object') return String(raw);
      const parts = [];
      if (obj.title) parts.push(obj.title);
      if (obj.name) parts.push(obj.name);
      if (obj.keyword) parts.push(`Từ khóa: "${obj.keyword}" (${obj.result_count ?? 0} KQ)`);
      if (obj.category_slug) parts.push(`Danh mục: ${obj.category_slug}`);
      if (obj.size || obj.color) parts.push([obj.size && `Size ${obj.size}`, obj.color, obj.quantity && `SL ${obj.quantity}`].filter(Boolean).join(' · '));
      if (obj.order_code) parts.push(`Đơn: ${obj.order_code} (${Number(obj.total_amount || 0).toLocaleString('en-US')} ₫ · ${obj.payment_method || ''})`);
      if (obj.coupon_code) parts.push(`Mã: ${obj.coupon_code}${obj.discount_amount ? ` (-${Number(obj.discount_amount).toLocaleString('en-US')} ₫)` : ''}`);
      if (obj.payment_method && !obj.order_code) parts.push(`PT: ${obj.payment_method}`);
      if (obj.duration_sec !== undefined) parts.push(`Ở lại ${obj.duration_sec}s · Cuộn ${obj.max_scroll_pct || 0}%`);
      if (obj.banner_title) parts.push(obj.banner_title);
      return parts.length ? parts.join(' | ') : JSON.stringify(obj);
    } catch {
      return String(raw);
    }
  }

  window.openCustomerJourney = (userId) => {
    currentJourneyUserId = userId;
    const modal = document.getElementById('admin-customer-journey-modal');
    if (!modal) return;
    document.getElementById('cj-filter-event').value = '';
    document.getElementById('cj-filter-session').innerHTML = '<option value="">Tất cả phiên (Sessions)</option>';
    document.getElementById('cj-filter-from').value = '';
    document.getElementById('cj-filter-to').value = '';
    modal.style.display = 'flex';
    window.loadCustomerJourneyPage(1);
  };

  window.resetCustomerJourneyFilters = () => {
    document.getElementById('cj-filter-event').value = '';
    document.getElementById('cj-filter-session').value = '';
    document.getElementById('cj-filter-from').value = '';
    document.getElementById('cj-filter-to').value = '';
    window.loadCustomerJourneyPage(1);
  };

  window.closeCustomerJourney = () => {
    const modal = document.getElementById('admin-customer-journey-modal');
    if (modal) modal.style.display = 'none';
  };

  window.loadCustomerJourneyPage = async (page = 1) => {
    if (!currentJourneyUserId) return;
    const tbody = document.getElementById('cj-events-tbody');
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:1.5rem;">Đang tải hành trình...</td></tr>';

    const params = new URLSearchParams({ page: String(page), limit: '10' });
    const ev = document.getElementById('cj-filter-event').value;
    const sess = document.getElementById('cj-filter-session').value;
    const from = document.getElementById('cj-filter-from').value;
    const to = document.getElementById('cj-filter-to').value;
    if (ev) params.set('eventName', ev);
    if (sess) params.set('sessionId', sess);
    if (from) params.set('from', from);
    if (to) params.set('to', to);

    try {
      const res = await window.ApiClient.get(`/api/admin/analytics/customer/${currentJourneyUserId}?${params.toString()}`);
      const data = res.data || res;
      const c = data.customer || {};
      const s = data.summary || {};

      document.getElementById('cj-modal-title').textContent = `Hành Trình: ${c.full_name || 'Khách hàng #' + currentJourneyUserId}`;
      const lastAt = s.last_event_at ? ` · Hoạt động gần nhất: ${new Date(s.last_event_at).toLocaleString('vi-VN')}` : '';
      document.getElementById('cj-modal-subtitle').textContent = `${c.email || ''}${c.phone ? ' | ' + c.phone : ''}${c.vip_tier ? ' · Hạng ' + c.vip_tier : ''}${lastAt}`;

      document.getElementById('cj-kpi-grid').innerHTML = [
        ['Tổng Sự Kiện', s.total_events || 0],
        ['Số Phiên', s.total_sessions || 0],
        ['Xem SP', s.products_viewed || 0],
        ['Thêm Giỏ', s.cart_adds || 0],
        ['Đơn Hàng', `${s.active_orders ?? s.total_orders ?? 0} đơn${s.cancelled_orders ? ` (${s.cancelled_orders} hủy)` : ''}`],
        ['Tổng Chi Tiêu', `${Number(s.total_spent || 0).toLocaleString('en-US')} ₫`]
      ].map(([lbl, val]) => `
        <div style="background:#faf8f5; border:1px solid #eee; border-radius:8px; padding:0.6rem 0.75rem;">
          <div style="font-size:0.72rem; color:var(--text-muted);">${lbl}</div>
          <div style="font-size:1rem; font-weight:700; color:var(--primary-dark);">${val}</div>
        </div>
      `).join('');

      const insightBox = document.getElementById('cj-insight-box');
      if (insightBox) {
        const topProd = Array.isArray(data.topProducts) && data.topProducts[0] ? data.topProducts[0].product_name : null;
        const abCount = Number(s.abandoned_cart_count || 0);
        const parts = [];
        if ((s.total_events || 0) === 0 && (s.total_orders || 0) > 0) {
          parts.push(`Khách đã có <strong>${s.total_orders}</strong> đơn hàng (${Number(s.total_spent || 0).toLocaleString('en-US')} ₫) nhưng chưa phát sinh sự kiện web gắn tài khoản (đơn tạo trước khi bật tracking hoặc qua phiên ẩn danh cũ).`);
        } else if ((s.total_events || 0) === 0) {
          parts.push('Khách hàng chưa có hoạt động duyệt web hoặc đơn hàng nào được ghi nhận.');
        } else {
          const pv = Number(s.products_viewed || 0);
          const ca = Number(s.cart_adds || 0);
          const convTxt = pv > 0 ? `Tỷ lệ Xem → Thêm giỏ: <strong>${Math.round((ca / pv) * 100)}%</strong>.` : '';
          parts.push(`Đã ghi nhận <strong>${s.total_events}</strong> sự kiện qua <strong>${s.total_sessions}</strong> phiên. ${convTxt}`);
          if (topProd) parts.push(`Quan tâm nhất: <strong>${AdminUI.escape(topProd)}</strong>.`);
        }
        if (abCount > 0) {
          parts.push(`<span style="color:#b45309;font-weight:600;">Đang có ${abCount} sản phẩm bỏ quên trong giỏ chưa thanh toán.</span>`);
        }
        insightBox.innerHTML = `<i class="fa-solid fa-compass" style="color:var(--accent-gold);"></i> ${parts.join(' ')}`;
      }

      const sessSelect = document.getElementById('cj-filter-session');
      if (sessSelect.options.length <= 1 && Array.isArray(data.sessions)) {
        data.sessions.forEach(ss => {
          const opt = document.createElement('option');
          opt.value = ss.session_id;
          const dt = ss.started_at ? new Date(ss.started_at).toLocaleDateString('vi-VN') : '';
          opt.textContent = `${ss.session_id.slice(0, 14)}... (${ss.device_type || 'web'} · ${ss.events_count || ss.page_views_count || 0} sk · ${dt})`;
          sessSelect.appendChild(opt);
        });
        if (sess) sessSelect.value = sess;
      }

      const events = data.events || [];
      if (!events.length) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:1.5rem; color:var(--text-muted);">Chưa có sự kiện hành vi nào khớp bộ lọc.</td></tr>';
      } else {
        tbody.innerHTML = events.map(e => {
          const friendlyEvent = CJ_EVENT_LABELS[e.event_name] || e.event_name;
          const detailText = formatJourneyProperties(e.event_properties);
          return `
          <tr>
            <td>${AdminUI.escape(new Date(e.event_timestamp).toLocaleString('vi-VN'))}</td>
            <td><span class="status-badge active" title="${AdminUI.escape(e.event_name)}">${AdminUI.escape(friendlyEvent)}</span></td>
            <td>${AdminUI.escape(e.product_name || (e.product_id ? '#' + e.product_id : '-'))}</td>
            <td style="max-width:180px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${AdminUI.escape(e.page_url || '-')}</td>
            <td>${AdminUI.escape([e.device_type, e.browser].filter(Boolean).join(' / ') || '-')}</td>
            <td style="max-width:240px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${AdminUI.escape(detailText)}">${AdminUI.escape(detailText)}</td>
          </tr>
        `;
        }).join('');
      }

      const pg = data.pagination || { page: 1, totalPages: 1, total: events.length };
      document.getElementById('cj-pagination').innerHTML = `
        <span>Trang ${Number(pg.page)} / ${Number(pg.totalPages)} (${Number(pg.total)} sự kiện)</span>
        <div style="display:flex; gap:0.5rem;">
          <button class="admin-action-btn" ${pg.page <= 1 ? 'disabled' : ''} onclick="window.loadCustomerJourneyPage(${Number(pg.page) - 1})">Trước</button>
          <button class="admin-action-btn" ${pg.page >= pg.totalPages ? 'disabled' : ''} onclick="window.loadCustomerJourneyPage(${Number(pg.page) + 1})">Sau</button>
        </div>
      `;

      const orders = data.recentOrders || [];
      document.getElementById('cj-orders-list').innerHTML = orders.length
        ? orders.map(o => `<div style="padding:0.25rem 0; border-bottom:1px dashed #eee;"><strong>${AdminUI.escape(o.order_code)}</strong> · ${Number(o.total_amount).toLocaleString('en-US')} ₫ · <em>${AdminUI.escape(o.status)}</em> (${AdminUI.escape(o.payment_status)})</div>`).join('')
        : '<span style="color:var(--text-muted);">Chưa có đơn hàng.</span>';

      const searches = data.recentSearches || [];
      document.getElementById('cj-searches-list').innerHTML = searches.length
        ? searches.map(sr => `<div style="padding:0.25rem 0; border-bottom:1px dashed #eee;">"${AdminUI.escape(sr.keyword)}" · ${Number(sr.result_count)} kết quả</div>`).join('')
        : '<span style="color:var(--text-muted);">Chưa có lịch sử tìm kiếm.</span>';

      const topProducts = data.topProducts || [];
      const topProdEl = document.getElementById('cj-top-products-list');
      if (topProdEl) {
        topProdEl.innerHTML = topProducts.length
          ? topProducts.map(tp => `<div style="padding:0.25rem 0; border-bottom:1px dashed #eee;"><strong>${AdminUI.escape(tp.product_name)}</strong> · Xem: ${Number(tp.view_count || 0)}, Thêm giỏ: ${Number(tp.cart_count || 0)}</div>`).join('')
          : '<span style="color:var(--text-muted);">Chưa có dữ liệu tương tác sản phẩm.</span>';
      }

      const abandonedEl = document.getElementById('cj-abandoned-list');
      if (abandonedEl) {
        const abItems = data.abandonedCart?.items || [];
        abandonedEl.innerHTML = abItems.length
          ? abItems.map(it => `<div style="padding:0.25rem 0; border-bottom:1px dashed #eee;"><strong>${AdminUI.escape(it.name || 'Sản phẩm')}</strong> (${AdminUI.escape(it.size || '-')} / ${AdminUI.escape(it.color || '-')}) × ${Number(it.qty || 1)}</div>`).join('')
          : '<span style="color:var(--text-muted);">Không có sản phẩm bỏ quên trong giỏ.</span>';
      }
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:red;">Lỗi tải dữ liệu: ${err.message}</td></tr>`;
    }
  };

  // Modal Thêm Sản Phẩm Mới (Lưu Trực Tiếp Vào SQL Server)
  window.openAddProductModal = async ({ mode = 'add', product = null } = {}) => {
    const form = document.getElementById('admin-add-product-form');
    const modalTitle = document.getElementById('admin-product-modal-title');
    const submitButton = document.getElementById('admin-product-submit-btn');
    const submitLabel = submitButton?.querySelector('span');
    const editIdInput = document.getElementById('admin-product-edit-id');
    const isEditing = mode === 'edit' && product;
    form?.reset();
    AdminUI.clearProductValidation?.(form);
    delete form?.dataset.mode;
    delete form?.dataset.productId;
    if (editIdInput) {
      editIdInput.value = '';
    }
    AdminUI.resetImage?.();
    try {
      const res = await window.ApiClient.get('/api/v1/categories/admin?all=1');
      const categories = (res.data || []).filter(c => c.is_active !== false && Number(c.is_active) !== 0);
      const prodCatSelect = document.getElementById('add-prod-category');
      if (prodCatSelect && categories.length) {
        const selectedCategory = isEditing ? String(product.category_id) : prodCatSelect.value;
        prodCatSelect.innerHTML = categories.map(c => `<option value="${Number(c.id)}" data-slug="${AdminUI.escape(c.slug)}">${AdminUI.escape(c.name)}</option>`).join('');
        if (categories.some(category => String(category.id) === selectedCategory)) prodCatSelect.value = selectedCategory;
      }
    } catch {}

    if (isEditing) {
      form.dataset.mode = 'edit';
      form.dataset.productId = String(product.id);
      if (editIdInput) {
        editIdInput.value = String(product.id);
      }
      if (modalTitle) modalTitle.textContent = 'CHỈNH SỬA ĐẦY ĐỦ THÔNG TIN SẢN PHẨM';
      if (submitButton) submitButton.querySelector('i')?.classList.replace('fa-plus', 'fa-save');
      if (submitLabel) submitLabel.textContent = 'Lưu sản phẩm';
      document.getElementById('add-prod-name').value = product.name || '';
      document.getElementById('add-prod-origin').value = product.origin || '';
      document.getElementById('add-prod-desc').value = product.description || '';
      window.renderCategoryAttributes?.('shoes', productSizeMode(product), product.attributes || []);
      setProductSelectValue('attr-fit', product.fit);
      setProductSelectValue('attr-material', product.material);
      setProductSelectValue('attr-lining', product.lining);
      setProductSelectValue('attr-hardware', product.hardware);
      populateProductVariantForm(product);
      AdminUI.setProductImages?.(product.images || []);
    } else {
      if (modalTitle) modalTitle.textContent = 'THÊM THIẾT KẾ MỚI VÀO CƠ SỞ DỮ LIỆU';
      if (submitButton) submitButton.querySelector('i')?.classList.replace('fa-save', 'fa-plus');
      if (submitLabel) submitLabel.textContent = 'Thêm sản phẩm';
      window.renderCategoryAttributes?.();
    }
    const modal = document.getElementById('admin-add-product-modal');
    if (modal) {
      modal.classList.add('active');
      document.body.style.overflow = 'hidden';
    }
  };

  window.closeAddProductModal = () => {
    const modal = document.getElementById('admin-add-product-modal');
    if (modal) {
      modal.classList.remove('active');
      document.body.style.overflow = '';
    }
  };

  const btnAddModal = document.getElementById('btn-open-add-product-modal');
  if (btnAddModal) btnAddModal.addEventListener('click', openAddProductModal);

  const addProductForm = document.getElementById('admin-add-product-form');
  if (addProductForm) {
    addProductForm.addEventListener('submit', AdminUI.addProduct);
    addProductForm.addEventListener('input', event => {
      const field = event.target.closest('input, select, textarea');
      if (field) AdminUI.clearProductFieldError?.(field);
    });
    addProductForm.addEventListener('change', event => {
      const field = event.target.closest('input, select, textarea');
      if (field?.matches('.variant-bag-stock, .attr-size-stock')) AdminUI.normalizeProductQuantity?.(field);
      if (field) AdminUI.clearProductFieldError?.(field);
    });
    addProductForm.addEventListener('blur', event => {
      const field = event.target.closest('input, select, textarea');
      if (field?.matches('.variant-bag-stock, .attr-size-stock')) AdminUI.normalizeProductQuantity?.(field);
    }, true);
  }

  // Quản Lý Khách Hàng: Events & Forms
  const custTbody = document.getElementById('admin-customers-tbody');
  if (custTbody) {
    custTbody.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === 'edit') window.openEditCustomerModal(btn.dataset.user);
      else if (action === 'details') AdminUI.customerDetails(Number(btn.dataset.id));
      else if (action === 'toggle-status') {
        window.toggleAdminCustomerStatus(
          Number(btn.dataset.id),
          btn.dataset.name,
          btn.dataset.email,
          btn.dataset.active === '1'
        );
      }
    });
  }

  const custSearchInput = document.getElementById('admin-customer-search-input');
  if (custSearchInput) custSearchInput.addEventListener('input', window.filterAdminCustomers);

  const custTierFilter = document.getElementById('admin-customer-filter-tier');
  if (custTierFilter) custTierFilter.addEventListener('change', () => window.loadAdminCustomers(1));

  const custStatusFilter = document.getElementById('admin-customer-filter-status');
  if (custStatusFilter) custStatusFilter.addEventListener('change', () => window.loadAdminCustomers(1));

  const editCustForm = document.getElementById('admin-edit-customer-form');
  if (editCustForm) {
    editCustForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const userId = document.getElementById('edit-cust-id').value;
      const vipTier = document.getElementById('edit-cust-tier').value;
      const reason = document.getElementById('edit-cust-reason')?.value.trim() || '';
      const payload = { vipTier, ...(reason ? { reason } : {}) };

      const submit = editCustForm.querySelector('button[type=submit]');
      const caption = submit.innerHTML;
      submit.disabled = true;
      submit.textContent = 'Đang cập nhật…';
      try {
        await AdminDashboard.request(`/api/v1/users/${userId}`, { method: 'PUT', body: JSON.stringify(payload) });
        window.closeEditCustomerModal();
        window.loadAdminCustomers(currentCustomersPage);
        await Commerce.notify('Đã cập nhật hạng thành viên khách hàng.');
      } catch (err) {
        await Commerce.notify(err.message);
      } finally {
        submit.disabled = false;
        submit.innerHTML = caption;
      }
    });
  }

  const loadPage = {
    'ai-quality': window.loadAIQuality,
    dashboard: loadAdminStats,
    'warehouse-orders': window.loadWarehouseOrders,
    products: window.loadAdminProducts,
    categories: window.loadAdminCategories,
    orders: window.loadAdminOrders,
    reviews: window.loadAdminReviews,
    customers: window.loadAdminCustomers,
    'voucher-management': () => window.AdminVouchers?.load('voucher-management'),
    behavior: window.loadBehaviorAnalytics,
    'ai-forecast': window.loadAIForecasting
  };
  if (view === 'products') {
    void loadProductCategoryFilter().finally(() => window.loadAdminProducts());
  } else if (loadPage[view]) loadPage[view]();
  else AdminDashboard.openView(view);

  // Helper preview buttons
  function bindPreviewButtons() {
    document.querySelectorAll('.open-admin-preview-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const title = btn.getAttribute('data-title') || 'Sản Phẩm';
        const cat = btn.getAttribute('data-category') || 'Danh Mục';
        const price = btn.getAttribute('data-price') || '10.000.000 ₫';
        const img = btn.getAttribute('data-img') || 'assets/card_1.jpg';
        const tag = btn.dataset.tag;
        const desc = btn.getAttribute('data-desc') || 'Mô tả sản phẩm xa xỉ.';

        const previewTitle = document.getElementById('admin-preview-title');
        const previewCat = document.getElementById('admin-preview-cat');
        const previewPrice = document.getElementById('admin-preview-price');
        const previewImg = document.getElementById('admin-preview-img');
        const previewTag = document.getElementById('admin-preview-tag');
        const previewStatus = document.getElementById('admin-preview-status');
        const previewRating = document.getElementById('admin-preview-rating');
        const previewDesc = document.getElementById('admin-preview-desc');
        const previewModal = document.getElementById('admin-product-preview-modal');

        if (previewTitle) previewTitle.textContent = title;
        if (previewCat) previewCat.textContent = cat;
        if (previewPrice) previewPrice.textContent = price;
        if (previewImg) previewImg.src = img;
        if (previewTag) {
          previewTag.textContent = tag;
          previewTag.hidden = !tag;
        }
        if (previewStatus) {
          previewStatus.textContent = btn.dataset.listingStatus;
          previewStatus.classList.toggle('active', btn.dataset.listingStatus === 'Đang bán');
        }
        if (previewRating) {
          previewRating.hidden = !btn.dataset.rating;
          previewRating.querySelector('.rating-num').textContent = btn.dataset.rating;
          previewRating.querySelector('.review-count-badge').textContent = `(${btn.dataset.reviewCount} đánh giá)`;
          previewRating.querySelector('.stars-stars').innerHTML = Array.from({ length: 5 }, (_, index) =>
            `<i class="fa-${index < Math.round(Number(btn.dataset.rating)) ? 'solid' : 'regular'} fa-star"></i>`).join('');
        }
        if (previewDesc) previewDesc.textContent = desc;

        if (previewModal) {
          previewModal.classList.add('active');
          previewModal.setAttribute('aria-hidden', 'false');
          document.body.style.overflow = 'hidden';
        }
      });
    });
  }

  window.closeAdminPreviewModal = () => {
    const previewModal = document.getElementById('admin-product-preview-modal');
    if (previewModal) {
      previewModal.classList.remove('active');
      previewModal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
    }
  };

  const closeAdminPreviewBtn = document.getElementById('close-admin-preview-modal');
  if (closeAdminPreviewBtn) closeAdminPreviewBtn.addEventListener('click', window.closeAdminPreviewModal);

  const previewModalOverlay = document.getElementById('admin-product-preview-modal');
  if (previewModalOverlay) {
    previewModalOverlay.addEventListener('click', (e) => {
      if (e.target === previewModalOverlay) window.closeAdminPreviewModal();
    });
  }

  // PDF Invoice Generator Function
  window.generatePDFInvoice = AdminUI.invoice;

  window.exportToExcel = (type) => {
    let csvContent = "data:text/csv;charset=utf-8,\uFEFF"; // UTF-8 BOM
    if (type === 'orders') {
      csvContent += "Mã Đơn Hàng,Tên Khách Hàng VIP,Số Điện Thoại,Địa Chỉ Giao Hàng,Tổng Tiền,Hình Thức Thanh Toán,Trạng Thái\n";
      const list = (window.filteredAdminOrders || []);
      if (list.length > 0) {
        list.forEach(o => {
          const name = (o.customer_name || 'Khách Hàng').replace(/"/g, '""');
          const phone = o.phone_number || o.customer_phone || '';
          const addr = (o.shipping_address || '').replace(/"/g, '""');
          const total = Number(o.total_amount).toLocaleString('en-US') + ' ₫';
          const payment = o.payment_method || 'SEPAY_QR';
          const status = o.status || 'PENDING';
          csvContent += `"${o.order_code}","${name}","${phone}","${addr}","${total}","${payment}","${status}"\n`;
        });
      } else {
        void Commerce.notify('Không có đơn hàng phù hợp để xuất.');
        return;
      }
    }
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Bao_Cao_Doanh_Thu_AURALIE_${type.toUpperCase()}_2026.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    Commerce.notify('Đã xuất báo cáo danh sách ' + type.toUpperCase() + ' ra file Excel thành công!');
  };


});



