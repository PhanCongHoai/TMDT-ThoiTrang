(() => {
  const esc = value => Commerce.escape(value);
  const money = value => Number(value || 0).toLocaleString('en-US') + ' ₫';
  const text = value => value === null || value === undefined || value === '' ? 'Chưa cung cấp' : esc(value);
  const date = value => value && Commerce.formatVietnamDateTime(value) || 'Chưa cung cấp';
  const status = value => ({PENDING:'Đang chờ kho xác nhận',CONFIRMED:'Đã xác nhận',PROCESSING:'Kho đang xử lý',SHIPPED:'Đang giao',COMPLETED:'Hoàn thành',CANCELLED:'Đã hủy'}[value] || value || 'Chưa có');
  const productRows = new Map();
  async function getAdminArray(url, attempt = 0) {
    let response;
    try {
      response = await fetch(url, { cache:'no-store', signal:AbortSignal.timeout(10000), headers:{Authorization:`Bearer ${sessionStorage.getItem('auralie_token') || ''}`} });
    } catch (error) {
      if (attempt === 0) return getAdminArray(url, 1);
      throw new Error('Không kết nối được backend. Vui lòng kiểm tra máy chủ và bấm Tải lại dữ liệu.');
    }
    if (response.status === 401) {
      sessionStorage.removeItem('auralie_token'); sessionStorage.removeItem('auralie_user');
      location.href='login.html';
      throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    }
    if (response.status === 403) throw new Error('Tài khoản hiện tại không có quyền quản trị sản phẩm.');
    if (response.status >= 500 && attempt === 0) return getAdminArray(url, 1);
    let result;
    try { result=await response.json(); }
    catch { throw new Error(`API trả dữ liệu không hợp lệ (HTTP ${response.status}). Vui lòng tải lại.`); }
    if (!response.ok || result.status !== 'success') throw new Error(result.message || `Yêu cầu không thành công (HTTP ${response.status}).`);
    if (!Array.isArray(result.data)) throw new Error('Dữ liệu danh sách từ API không đúng định dạng.');
    return result;
  }
  function createSearchCombobox(host, { options = [], placeholder = 'Tìm hoặc chọn...', onSearch, onSelect, disabled = false } = {}) {
    if (!host) return null;
    const input = host.querySelector('[data-search-input]');
    const valueInput = host.querySelector('[data-search-value]');
    const menu = host.querySelector('[data-search-menu]');
    let currentOptions = [];
    let searchTimer = null;
    let searchVersion = 0;
    const normalize = value => String(value || '').normalize('NFC').toLowerCase().trim();
    const normalizeOptions = values => (Array.isArray(values) ? values : []).map(option => ({
      value: String(option?.value ?? ''),
      label: String(option?.label ?? option?.value ?? ''),
      search: normalize(option?.search || option?.label || option?.value)
    }));
    const positionMenu = () => {
      if (!host.classList.contains('is-open') || !input || !menu) return;
      const rect = input.getBoundingClientRect();
      menu.style.left = `${rect.left}px`;
      menu.style.top = `${rect.bottom + 4}px`;
      menu.style.width = `${rect.width}px`;
    };
    const render = (values, emptyText = 'Không tìm thấy kết quả') => {
      if (!menu) return;
      const items = normalizeOptions(values).filter(option => option.value);
      menu.innerHTML = items.length
        ? items.map(option => `<button type="button" class="admin-search-combobox-option" role="option" data-search-option="${esc(option.value)}">${esc(option.label)}</button>`).join('')
        : `<div class="admin-search-combobox-empty">${esc(emptyText)}</div>`;
      menu.querySelectorAll('[data-search-option]').forEach(button => {
        button.onclick = () => {
          const option = items.find(item => item.value === button.dataset.searchOption);
          if (!option) return;
          valueInput.value = option.value;
          input.value = option.label;
          host.classList.remove('is-open');
          valueInput.dispatchEvent(new Event('input', { bubbles: true }));
          valueInput.dispatchEvent(new Event('change', { bubbles: true }));
          onSelect?.(option);
        };
      });
      positionMenu();
    };
    const filterLocal = query => {
      const needle = normalize(query);
      return needle ? currentOptions.filter(option => option.search.includes(needle)).slice(0, 60) : currentOptions.slice(0, 60);
    };
    const open = () => {
      if (!input || input.disabled) return;
      host.classList.add('is-open');
      render(filterLocal(input.value), input.value ? 'Đang tìm...' : 'Gõ để tìm sản phẩm');
      positionMenu();
    };
    const searchRemote = async query => {
      if (typeof onSearch !== 'function' || normalize(query).length < 2) return;
      const version = ++searchVersion;
      if (menu) menu.innerHTML = '<div class="admin-search-combobox-empty">Đang tìm...</div>';
      host.classList.add('is-open');
      try {
        const remoteOptions = normalizeOptions(await onSearch(query));
        if (version !== searchVersion) return;
        currentOptions = remoteOptions;
        render(currentOptions, 'Không tìm thấy sản phẩm');
      } catch (error) {
        if (version !== searchVersion) return;
        render([], error.message || 'Không tìm thấy kết quả');
      }
    };
    const setOptions = values => {
      currentOptions = normalizeOptions(values);
      if (host.classList.contains('is-open')) render(filterLocal(input?.value || ''));
    };
    const clear = () => {
      if (valueInput) valueInput.value = '';
      if (input) input.value = '';
      onSelect?.(null);
    };
    const setDisabled = nextDisabled => {
      host.classList.toggle('is-disabled', Boolean(nextDisabled));
      if (input) input.disabled = Boolean(nextDisabled);
      if (valueInput) valueInput.disabled = Boolean(nextDisabled);
      if (nextDisabled) host.classList.remove('is-open');
    };
    input.placeholder = placeholder;
    input.onfocus = open;
    input.onclick = open;
    input.oninput = () => {
      if (valueInput) valueInput.value = '';
      open();
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => void searchRemote(input.value), 220);
    };
    input.onkeydown = event => {
      if (event.key === 'Escape') host.classList.remove('is-open');
      if (event.key === 'ArrowDown') { event.preventDefault(); open(); menu?.querySelector('[data-search-option]')?.focus(); }
    };
    const closeOnOutsideClick = event => { if (!host.contains(event.target) && !menu?.contains(event.target)) host.classList.remove('is-open'); };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    window.addEventListener('scroll', positionMenu, true);
    window.addEventListener('resize', positionMenu);
    setOptions(options);
    setDisabled(disabled);
    const destroy = () => {
      clearTimeout(searchTimer);
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      window.removeEventListener('scroll', positionMenu, true);
      window.removeEventListener('resize', positionMenu);
    };
    return { setOptions, setDisabled, clear, input, valueInput, destroy };
  }
  async function loadProductsData({ page = 1, limit = 10, search = '', category = '' } = {}) {
    const params = new URLSearchParams({ page: String(Math.max(1, Number(page) || 1)), limit: String(Math.max(1, Number(limit) || 10)) });
    if (search && String(search).trim()) params.set('search', String(search).trim());
    if (category && String(category).trim()) params.set('category', String(category).trim());
    const result = await getAdminArray(`/api/v1/admin/products?${params.toString()}`);
    const ids = result.data.map(p => Number(p.id)).filter(id => Number.isInteger(id) && id > 0);
    let inventoryResult = { status: 'success', data: [] };
    if (ids.length > 0) {
      try {
        inventoryResult = await getAdminArray(`/api/v1/admin/products/inventory?productIds=${ids.join(',')}`);
      } catch (err) {
        inventoryResult = { status: 'error', message: err.message };
      }
    }
    return { result, inventoryResult };
  }
  function productLoadError(error, tbody) {
    tbody.innerHTML=`<tr><td colspan="8" class="admin-product-load-error"><strong>Không tải được danh sách sản phẩm</strong><p>${esc(error.message || 'Vui lòng thử tải lại dữ liệu.')}</p><button type="button" class="btn-primary-luxury" id="retry-admin-products">Thử lại</button></td></tr>`;
    tbody.querySelector('#retry-admin-products').onclick=()=>window.loadAdminProducts();
  }
  const visibilityUpdating = new Set();
  async function toggleProductVisibility(id, nextIsActive) {
    if (visibilityUpdating.has(id)) return;
    visibilityUpdating.add(id);
    try {
      const product = productRows.get(Number(id));
      const actionLabel = nextIsActive ? 'hiện lại' : 'ẩn';
      const confirmed = await Commerce.dialog(`Xác nhận ${actionLabel} sản phẩm`, `<p>Bạn có chắc muốn <strong>${actionLabel}</strong> sản phẩm <strong>${esc(product?.name || `#${id}`)}</strong>?</p><p>Dữ liệu sản phẩm, đơn hàng và doanh thu vẫn được giữ nguyên.</p>`, `Xác nhận ${actionLabel}`);
      if (!confirmed) return;
      await Commerce.request(`/api/v1/admin/products/${id}/visibility`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: nextIsActive })
      });
      await Commerce.notify(nextIsActive ? 'Đã hiện lại sản phẩm.' : 'Đã ẩn sản phẩm khỏi cửa hàng.');
      window.loadAdminProducts();
      window.refreshAdminStats?.();
    } catch (error) { await Commerce.notify(error.message); }
    finally { visibilityUpdating.delete(id); }
  }
  function stockCell(inventory) {
    if (!inventory) return '<span class="admin-muted">Chưa tải được</span>';
    return `<strong class="stock-remaining">${Number(inventory.remaining_quantity).toLocaleString('en-US')}</strong><small class="stock-breakdown">Tổng: ${Number(inventory.total_quantity).toLocaleString('en-US')}<br>Đã đi đơn: ${Number(inventory.allocated_quantity).toLocaleString('en-US')}</small>`;
  }
  let stockDialogOpen=false;
  async function adjustStock() {
    if(stockDialogOpen)return;
    stockDialogOpen=true;
    const trigger=document.getElementById('btn-open-stock-modal');
    if(trigger)trigger.disabled=true;
    let removeBusyGuard=()=>{};
    try {
      const firstPage = await getAdminArray('/api/v1/admin/products?page=1&limit=10');
      const products = firstPage.data;
      if(!products.length && (!firstPage.pagination || firstPage.pagination.total === 0)){await Commerce.notify('Chưa có sản phẩm để điều chỉnh tồn kho. Vui lòng thêm sản phẩm trước.');return;}
      const result=await Commerce.dialog('Điều chỉnh tồn kho', `<div class="inventory-adjust-grid">
        <div class="inventory-full-row" style="display:flex;gap:0.45rem;align-items:center;flex-wrap:wrap;">
          <input type="search" id="stock-prod-search" placeholder="Tìm sản phẩm (tải 10 SP/lần)..." style="flex:1;min-width:180px;">
          <div id="stock-prod-pagination" class="store-pagination-bar" hidden></div>
        </div>
        <label class="inventory-full-row">Sản phẩm<select name="productId" required><option value="">Chọn sản phẩm</option>${products.map(p=>`<option value="${Number(p.id)}">#${Number(p.id)} — ${esc(p.name)}</option>`).join('')}</select></label>
        <label>Kích thước<input name="size" list="stock-size-options" required maxlength="20" placeholder="Chọn hoặc nhập kích thước" disabled><datalist id="stock-size-options"></datalist></label>
        <label>Màu sắc<input name="color" list="stock-color-options" required maxlength="100" placeholder="Chọn hoặc nhập màu sắc" disabled><datalist id="stock-color-options"></datalist></label>
        <label>Thao tác<select name="operation"><option value="IMPORT">Nhập kho (+)</option><option value="WRITE_OFF">Hao hụt / loại bỏ (−)</option></select></label>
        <label>Số lượng<input name="quantity" type="number" min="1" max="2147483647" step="1" value="1" required></label>
        <div class="inventory-preview inventory-full-row"><span>Tồn hiện tại<strong id="stock-current">—</strong></span><span>Sau điều chỉnh<strong id="stock-after">—</strong></span></div>
        <p id="stock-variant-note" class="inventory-full-row admin-muted" role="status">Chọn sản phẩm để tải kích thước, màu sắc và số tồn mới nhất.</p>
        <label class="inventory-full-row">Ghi chú<textarea name="reason" maxlength="500" rows="2" placeholder="Ví dụ: Nhập hàng mới, loại bỏ hàng hỏng..."></textarea></label>
        <p id="stock-adjust-error" class="inventory-full-row inventory-error" role="alert"></p>
      </div>`, 'Lưu điều chỉnh', (form,close)=>{
        const fields=form.elements,submit=form.querySelector('button[type=submit]');
        const overlay=form.closest('.commerce-overlay');overlay.id='admin-stock-modal';
        const errorNode=form.querySelector('#stock-adjust-error');
        let variants=[],loadedProductId=null,loading=false,busy=false,version=0,requestId=crypto.randomUUID();
        let prodListPage = 1, prodListTotalPages = firstPage.pagination?.totalPages || 1, prodSearchTimer = null;
        const prodSearchInput = form.querySelector('#stock-prod-search');
        const prodPagination = form.querySelector('#stock-prod-pagination');
        const refreshProductOptions = async (nextPage = 1) => {
          prodListPage = Math.max(1, nextPage);
          const q = new URLSearchParams({ page: String(prodListPage), limit: '10' });
          if (prodSearchInput?.value.trim()) q.set('search', prodSearchInput.value.trim());
          try {
            const res = await getAdminArray(`/api/v1/admin/products?${q.toString()}`);
            if (!form.isConnected) return;
            const pg = res.pagination || { page: prodListPage, totalPages: 1 };
            prodListTotalPages = pg.totalPages || 1;
            fields.productId.innerHTML = `<option value="">Chọn sản phẩm</option>${res.data.map(p => `<option value="${Number(p.id)}">#${Number(p.id)} — ${esc(p.name)}</option>`).join('')}`;
            Commerce.renderPagination(prodPagination, pg, page => void refreshProductOptions(page), 'sản phẩm');
            requestId = crypto.randomUUID();
            void loadVariants();
          } catch (err) {
            errorNode.textContent = err.message;
          }
        };
        Commerce.renderPagination(prodPagination, firstPage.pagination || { page: 1, limit: 10, total: products.length, totalPages: prodListTotalPages }, page => void refreshProductOptions(page), 'sản phẩm');
        prodSearchInput?.addEventListener('input', () => {
          clearTimeout(prodSearchTimer);
          prodSearchTimer = setTimeout(() => void refreshProductOptions(1), 250);
        });
        const normalize=value=>String(value||'').trim().normalize('NFC').toLowerCase();
        const state=()=>{
          const variant=variants.find(v=>normalize(v.size)===normalize(fields.size.value)&&normalize(v.color)===normalize(fields.color.value));
          const before=variant?Number(variant.stock_quantity):0,quantity=Number(fields.quantity.value);
          const after=before+(fields.operation.value==='IMPORT'?quantity:-quantity);
          const valid=!!loadedProductId&&!loading&&!busy&&!!fields.size.value.trim()&&!!fields.color.value.trim()&&Number.isInteger(quantity)&&quantity>0&&quantity<=2147483647&&after>=0&&after<=2147483647&&(fields.operation.value==='IMPORT'||!!variant);
          return{variant,before,quantity,after,valid};
        };
        const preview=()=>{
          const current=state();
          form.querySelector('#stock-current').textContent=loadedProductId&&!loading?current.before.toLocaleString('en-US'):'—';
          form.querySelector('#stock-after').textContent=loadedProductId&&!loading&&Number.isInteger(current.quantity)?current.after.toLocaleString('en-US'):'—';
          form.querySelector('#stock-after').classList.toggle('inventory-negative',current.after<0);
          form.querySelector('#stock-variant-note').textContent=loading?'Đang tải tồn kho...':!loadedProductId?'Chọn sản phẩm để tải tồn kho.':!fields.size.value.trim()||!fields.color.value.trim()?'Chọn kích thước và màu sắc. Khi nhập kho, có thể nhập size/màu mới.':current.variant?'Tồn kho của đúng kích thước và màu sắc đã chọn.':fields.operation.value==='IMPORT'?'Biến thể mới sẽ được tạo khi bạn xác nhận nhập kho.':'Chưa có biến thể này để xuất kho.';
          submit.disabled=!current.valid;
          fields.size.disabled=fields.color.disabled=!loadedProductId||loading||busy;
          for(const name of ['productId','operation','quantity','reason'])fields[name].disabled=busy;
          overlay.querySelector('.commerce-close').disabled=busy;
          overlay.querySelector('.commerce-cancel').disabled=busy;
        };
        const fillColors=()=>{form.querySelector('#stock-color-options').innerHTML=[...new Set(variants.filter(v=>normalize(v.size)===normalize(fields.size.value)).map(v=>v.color))].map(color=>`<option value="${esc(color)}"></option>`).join('');};
        const loadVariants=async(preserve=false,keepError=false)=>{
          const currentVersion=++version,productId=Number(fields.productId.value);
          loadedProductId=null;variants=[];loading=!!productId;
          if(!keepError)errorNode.textContent='';
          if(!preserve){fields.size.value='';fields.color.value='';}
          preview();
          if(!productId)return;
          try {
            const data=await Commerce.request(`/api/v1/admin/products/${productId}/variants`,{signal:AbortSignal.timeout(10000)});
            if(currentVersion!==version||!form.isConnected)return;
            if(!Array.isArray(data.variants))throw new Error('Không tải được dữ liệu biến thể sản phẩm.');
            variants=data.variants;loadedProductId=productId;
            form.querySelector('#stock-size-options').innerHTML=[...new Set(variants.map(v=>v.size))].map(size=>`<option value="${esc(size)}"></option>`).join('');
            fillColors();
          }catch(error){if(currentVersion===version&&form.isConnected)errorNode.textContent=error.message;}
          finally{if(currentVersion===version&&form.isConnected){loading=false;preview();}}
        };
        fields.productId.onchange=()=>{requestId=crypto.randomUUID();void loadVariants();};
        fields.size.oninput=()=>{fields.color.value='';fillColors();};
        form.oninput=()=>{if(!busy){requestId=crypto.randomUUID();errorNode.textContent='';preview();}};
        fields.operation.onchange=()=>{requestId=crypto.randomUUID();errorNode.textContent='';preview();};
        const busyGuard=event=>{if(busy&&event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();}};
        document.addEventListener('keydown',busyGuard,true);
        removeBusyGuard=()=>document.removeEventListener('keydown',busyGuard,true);
        overlay.onclick=event=>{if(event.target===overlay&&!busy)close(null);};
        form.onsubmit=async event=>{
          event.preventDefault();
          const current=state();
          if(!current.valid||!form.reportValidity())return;
          const payload={productId:loadedProductId,size:fields.size.value.trim(),color:fields.color.value.trim(),operation:fields.operation.value,quantity:current.quantity,expectedStock:current.before,reason:fields.reason.value.trim(),requestId};
          busy=true;preview();submit.textContent='Đang lưu...';
          try {
            const saved=await Commerce.request('/api/v1/admin/inventory/adjust',{method:'POST',body:JSON.stringify(payload),signal:AbortSignal.timeout(20000)});
            close(saved);
          }catch(error){errorNode.textContent=error.message;if(form.isConnected)await loadVariants(true,true);}
          finally{busy=false;if(form.isConnected){submit.textContent='Lưu điều chỉnh';preview();}}
        };
        preview();
      });
      if(result){
        const inventoryPage = document.getElementById('tab-sec-inventory');
        if (inventoryPage && !inventoryPage.hidden) await window.AdminDashboard.loadInventory();
        else await window.loadAdminProducts();
        window.refreshAdminStats?.();
        await Commerce.notify(`Đã ${result.operation==='IMPORT'?'nhập':'loại bỏ'} ${result.quantity} sản phẩm (${result.size} / ${result.color}). Tồn sau điều chỉnh: ${result.stockQuantity}.`);
      }
    }catch(error){await Commerce.notify(error.message);}
    finally{removeBusyGuard();stockDialogOpen=false;if(trigger)trigger.disabled=false;}
  }
  async function importBatch() {
    const trigger = document.getElementById('btn-open-batch-modal');
    if (trigger) trigger.disabled = true;
    try {
      const result = await getAdminArray('/api/v1/admin/products?page=1&limit=100');
      const products = result.data || [];
      if (!products.length) { await Commerce.notify('Chưa có sản phẩm để nhập kho.'); return; }
      const productOptions = products.map(product => ({ value: Number(product.id), label: `#${Number(product.id)} — ${product.name}`, search: `${product.name} ${product.id}` }));
      const productSearchCache = new Map();
      const searchProducts = async query => {
        const key = String(query || '').trim().toLowerCase();
        if (!key) return productOptions;
        if (productSearchCache.has(key)) return productSearchCache.get(key);
        const searched = await getAdminArray(`/api/v1/admin/products?page=1&limit=50&search=${encodeURIComponent(query.trim())}`);
        const found = (searched.data || []).map(product => ({ value: Number(product.id), label: `#${Number(product.id)} — ${product.name}`, search: `${product.name} ${product.id}` }));
        productSearchCache.set(key, found);
        return found;
      };
      const row = index => `<div class="batch-import-row" data-batch-row="${index}">
        <span class="batch-import-row-number" aria-hidden="true">${index + 1}</span>
        <label>Sản phẩm<div class="admin-search-combobox" data-batch-product-combobox><input type="search" class="admin-search-combobox-input" data-search-input autocomplete="off" placeholder="Tìm tên / mã sản phẩm..."><input type="hidden" data-search-value data-batch-product required><div class="admin-search-combobox-menu" data-search-menu role="listbox"></div></div><small class="batch-field-error" data-batch-error></small></label>
        <label>Biến thể<div class="admin-search-combobox is-disabled" data-batch-variant-combobox><input type="search" class="admin-search-combobox-input" data-search-input autocomplete="off" placeholder="Chọn sản phẩm trước" disabled><input type="hidden" data-search-value data-batch-variant required disabled><div class="admin-search-combobox-menu" data-search-menu role="listbox"></div></div><small class="batch-field-error" data-batch-error></small></label>
        <label>Số lượng<input data-batch-quantity type="number" min="1" step="1" value="1" required><small class="batch-field-error" data-batch-error></small></label>
        <label>Giá vốn / sản phẩm<input data-batch-unit-cost type="number" min="0" step="0.01" value="0" required><small class="batch-field-error" data-batch-error></small></label>
        <button type="button" class="batch-import-remove" data-batch-remove aria-label="Xóa dòng nhập kho">×</button>
      </div>`;
      const saved = await Commerce.dialog('Nhập lô hàng vào kho', `<p class="admin-muted">Thêm bao nhiêu biến thể tùy lô hàng. Hệ thống sẽ kiểm tra trùng biến thể, sinh mã unit và ghi sổ trong cùng một giao dịch.</p>
        <div class="batch-import-fields"><label>Mã lô hàng<input name="batchCode" required maxlength="50" placeholder="VD: LOT-2026-001"><small class="batch-field-error" data-batch-error></small></label><label>Nhà cung cấp<input name="supplier" maxlength="150" placeholder="Tên nhà cung cấp"></label><label>Ghi chú<textarea name="notes" maxlength="500" rows="3" placeholder="Ví dụ: Nhập hàng BST Thu Đông, hóa đơn INV-001..."></textarea></label></div>
        <div class="batch-import-controls">
          <button type="button" class="review-pill" data-batch-add-row>+ Thêm dòng</button>
          <button type="button" class="review-pill" data-batch-add-five>+ 5 dòng</button>
          <span class="admin-muted" data-batch-row-count>1 dòng</span>
          <strong class="batch-import-summary" data-batch-summary>0 sản phẩm · 0 ₫</strong>
        </div>
        <div class="batch-import-list" data-batch-list>${row(0)}</div>`, 'Ghi nhận nhập kho', async (form, close) => {
        const MAX_BATCH_ROWS = 100;
        const list = form.querySelector('[data-batch-list]');
        const countNode = form.querySelector('[data-batch-row-count]');
        const summaryNode = form.querySelector('[data-batch-summary]');
        const formError = document.createElement('div');
        formError.className = 'batch-import-form-error';
        formError.setAttribute('role', 'alert');
        formError.hidden = true;
        form.querySelector('.batch-import-controls')?.before(formError);
        const loadVariants = async rowEl => {
          const productId = Number(rowEl.querySelector('[data-batch-product]').value);
          const variantCombo = rowEl._batchVariantCombo;
          variantCombo?.setDisabled(true);
          variantCombo?.clear();
          variantCombo?.setOptions([]);
          if (variantCombo?.input) variantCombo.input.placeholder = 'Chọn sản phẩm trước';
          if (!productId) return;
          try {
            const data = await Commerce.request(`/api/v1/admin/products/${productId}/variants`);
            const variants = (data.variants || []).map(variant => ({
              value: Number(variant.id),
              label: `${variant.size} / ${variant.color} · tồn ${Number(variant.stock_quantity || 0)}`,
              search: `${variant.size} ${variant.color} ${variant.id}`
            }));
            variantCombo?.setOptions(variants);
            if (variantCombo?.input) variantCombo.input.placeholder = 'Tìm size / màu biến thể...';
            variantCombo?.setDisabled(false);
          } catch (error) {
            variantCombo?.setOptions([{ value: '', label: error.message }]);
          }
        };
        const getRows = () => [...form.querySelectorAll('[data-batch-row]')];
        const clearFieldError = field => {
          if (!field) return;
          field.classList.remove('batch-field-invalid');
          field.removeAttribute('aria-invalid');
          const errorNode = field.closest('label')?.querySelector('[data-batch-error]');
          if (errorNode) errorNode.textContent = '';
        };
        const setFieldError = (field, message, invalidFields) => {
          if (!field) return;
          field.classList.add('batch-field-invalid');
          field.setAttribute('aria-invalid', 'true');
          const errorNode = field.closest('label')?.querySelector('[data-batch-error]');
          if (errorNode) errorNode.textContent = message;
          invalidFields.push(field);
        };
        const clearAllFieldErrors = () => {
          form.querySelectorAll('.batch-field-invalid').forEach(clearFieldError);
          formError.hidden = true;
          formError.textContent = '';
        };
        const updateSummary = () => {
          const rows = getRows();
          const quantity = rows.reduce((sum, rowEl) => sum + (Number(rowEl.querySelector('[data-batch-quantity]').value) || 0), 0);
          const cost = rows.reduce((sum, rowEl) => sum + ((Number(rowEl.querySelector('[data-batch-quantity]').value) || 0) * (Number(rowEl.querySelector('[data-batch-unit-cost]').value) || 0)), 0);
          if (countNode) countNode.textContent = `${rows.length} dòng`;
          if (summaryNode) summaryNode.textContent = `${quantity.toLocaleString('en-US')} sản phẩm · ${cost.toLocaleString('en-US')} ₫`;
        };
        const bindRow = rowEl => {
          rowEl._batchProductCombo = createSearchCombobox(rowEl.querySelector('[data-batch-product-combobox]'), {
            options: productOptions,
            placeholder: 'Tìm tên / mã sản phẩm...',
            onSearch: searchProducts,
            onSelect: () => void loadVariants(rowEl)
          });
          rowEl._batchVariantCombo = createSearchCombobox(rowEl.querySelector('[data-batch-variant-combobox]'), {
            options: [],
            placeholder: 'Chọn sản phẩm trước',
            disabled: true
          });
          rowEl.querySelectorAll('input,select').forEach(field => {
            field.addEventListener('input', () => { clearFieldError(field); updateSummary(); });
            field.addEventListener('change', () => { clearFieldError(field); updateSummary(); });
          });
          rowEl.querySelector('[data-batch-remove]').onclick = () => {
            if (getRows().length <= 1) return;
            rowEl._batchProductCombo?.destroy();
            rowEl._batchVariantCombo?.destroy();
            rowEl.remove();
            getRows().forEach((entry, index) => {
              entry.dataset.batchRow = String(index);
              const numberNode = entry.querySelector('.batch-import-row-number');
              if (numberNode) numberNode.textContent = String(index + 1);
            });
            updateSummary();
          };
        };
        const addRows = count => {
          const current = getRows().length;
          const amount = Math.max(0, Math.min(Number(count) || 0, MAX_BATCH_ROWS - current));
          if (!amount) {
            if (current >= MAX_BATCH_ROWS) void Commerce.notify(`Một phiếu nhập tối đa ${MAX_BATCH_ROWS} dòng biến thể.`);
            return;
          }
          for (let index = 0; index < amount; index += 1) list.insertAdjacentHTML('beforeend', row(current + index));
          getRows().slice(current).forEach(bindRow);
          updateSummary();
        };
        form.querySelector('[data-batch-add-row]').onclick = () => addRows(1);
        form.querySelector('[data-batch-add-five]').onclick = () => addRows(5);
        form.elements.batchCode.addEventListener('input', () => clearFieldError(form.elements.batchCode));
        bindRow(getRows()[0]);
        updateSummary();
        form.onsubmit = async event => {
          event.preventDefault();
          clearAllFieldErrors();
          const rows = getRows();
          const invalidFields = [];
          if (!form.elements.batchCode.value.trim()) setFieldError(form.elements.batchCode, 'Vui lòng nhập mã lô hàng.', invalidFields);
          rows.forEach(rowEl => {
            const productField = rowEl.querySelector('[data-batch-product]');
            const variantField = rowEl.querySelector('[data-batch-variant]');
            const quantityField = rowEl.querySelector('[data-batch-quantity]');
            const unitCostField = rowEl.querySelector('[data-batch-unit-cost]');
            if (!productField.value) setFieldError(productField, 'Chọn sản phẩm.', invalidFields);
            if (!variantField.value) setFieldError(variantField, 'Chọn biến thể.', invalidFields);
            if (!Number.isInteger(Number(quantityField.value)) || Number(quantityField.value) < 1) setFieldError(quantityField, 'Số lượng phải từ 1.', invalidFields);
            if (!Number.isFinite(Number(unitCostField.value)) || Number(unitCostField.value) < 0) setFieldError(unitCostField, 'Giá vốn không hợp lệ.', invalidFields);
          });
          const items = rows.map(rowEl => ({
            variantId: Number(rowEl.querySelector('[data-batch-variant]').value),
            quantity: Number(rowEl.querySelector('[data-batch-quantity]').value),
            unitCost: Number(rowEl.querySelector('[data-batch-unit-cost]').value)
          })).filter(item => item.variantId > 0 && Number.isInteger(item.quantity) && item.quantity > 0 && Number.isFinite(item.unitCost) && item.unitCost >= 0);
          const duplicate = items.find((item, index) => items.findIndex(candidate => candidate.variantId === item.variantId) !== index);
          if (duplicate) {
            rows.forEach(rowEl => {
              const variantField = rowEl.querySelector('[data-batch-variant]');
              if (items.filter(item => item.variantId === Number(variantField.value)).length > 1) setFieldError(variantField, 'Biến thể bị trùng.', invalidFields);
            });
          }
          if (!items.length && !invalidFields.length) formError.textContent = 'Vui lòng thêm ít nhất một biến thể hợp lệ.';
          if (invalidFields.length || !items.length) {
            formError.textContent = formError.textContent || 'Vui lòng kiểm tra các ô đang báo đỏ.';
            formError.hidden = false;
            invalidFields[0]?.focus();
            return;
          }
          const submit = form.querySelector('button[type="submit"]');
          submit.disabled = true;
          try {
            const response = await Commerce.request('/api/v1/admin/inventory/batch-import', { method: 'POST', body: JSON.stringify({
              batchCode: form.elements.batchCode.value.trim(), supplier: form.elements.supplier.value.trim(), notes: form.elements.notes.value.trim(), items
            }) });
            close(response);
          } catch (error) { await Commerce.notify(error.message); submit.disabled = false; }
        };
      });
      if (saved) {
        await window.AdminDashboard.loadInventory?.();
        window.refreshAdminStats?.();
        await Commerce.notify(`Đã nhập lô ${saved.batchCode || ''}: ${Number(saved.quantity || 0).toLocaleString('en-US')} sản phẩm.`);
      }
    } catch (error) { await Commerce.notify(error.message); }
    finally { if (trigger) trigger.disabled = false; }
  }
  const MAX_PRODUCT_IMAGES = 5;
  let selectedImages = [];

  function readImageFile(file) {
    if (!file) return Promise.resolve(undefined);
    if (!['image/png','image/jpeg','image/webp'].includes(file.type)) {
      return Promise.reject(new Error(`Ảnh "${file.name}": Chỉ chọn PNG, JPEG hoặc WebP.`));
    }
    if (file.size > 2 * 1024 * 1024 || !file.size) {
      return Promise.reject(new Error(`Ảnh "${file.name}": Dung lượng tối đa 2 MB.`));
    }
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error(`Không đọc được ảnh "${file.name}", vui lòng chọn lại.`));
      reader.readAsDataURL(file);
    });
  }

  async function readImage() {
    if (selectedImages.length > 0) {
      const thumb = selectedImages.find(img => img.isThumbnail) || selectedImages[0];
      return thumb?.imageData;
    }
    const file = document.getElementById('add-prod-image')?.files[0];
    if (!file) return undefined;
    return readImageFile(file);
  }

  function renderImageGalleryPreview() {
    const preview = document.getElementById('add-prod-image-preview');
    const icon = document.getElementById('add-prod-image-icon');
    const statusEl = document.getElementById('add-prod-image-status');
    const galleryEl = document.getElementById('add-prod-gallery-preview');

    if (selectedImages.length === 0) {
      if (preview) { preview.hidden = true; preview.removeAttribute('src'); }
      if (icon) icon.hidden = false;
      if (galleryEl) { galleryEl.hidden = true; galleryEl.innerHTML = ''; }
      if (statusEl) statusEl.textContent = '';
      return;
    }

    if (!selectedImages.some(img => img.isThumbnail)) {
      selectedImages[0].isThumbnail = true;
    }
    const thumb = selectedImages.find(img => img.isThumbnail) || selectedImages[0];
    if (preview && thumb) {
      preview.src = thumb.imageData || thumb.imageUrl || '';
      preview.hidden = false;
    }
    if (icon) icon.hidden = true;
    if (statusEl) {
      statusEl.textContent = `Đã chọn ${selectedImages.length}/${MAX_PRODUCT_IMAGES} ảnh (ảnh đại diện: ${thumb.name})`;
    }

    if (galleryEl) {
      galleryEl.hidden = false;
      galleryEl.innerHTML = selectedImages.map((img, idx) => `
        <div class="product-gallery-item ${img.isThumbnail ? 'is-thumb' : ''}" data-idx="${idx}">
          <img src="${img.imageData || img.imageUrl || ''}" alt="${esc(img.name)}">
          <div class="product-gallery-actions">
            <button type="button" class="product-gallery-thumb-btn" data-action="thumb" data-idx="${idx}">
              ${img.isThumbnail ? '★ Ảnh chính' : 'Đặt chính'}
            </button>
            <button type="button" class="product-gallery-remove-btn" data-action="remove" data-idx="${idx}" title="Xóa ảnh">&times;</button>
          </div>
        </div>
      `).join('');

      galleryEl.querySelectorAll('button[data-action]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.idx);
          if (btn.dataset.action === 'thumb' && selectedImages[idx]) {
            selectedImages.forEach((item, i) => { item.isThumbnail = i === idx; });
          } else if (btn.dataset.action === 'remove') {
            selectedImages.splice(idx, 1);
            if (selectedImages.length && !selectedImages.some(item => item.isThumbnail)) {
              selectedImages[0].isThumbnail = true;
            }
          }
          renderImageGalleryPreview();
        });
      });
    }
  }

  function resetImage() {
    selectedImages = [];
    const input = document.getElementById('add-prod-image');
    if (input) input.value = '';
    renderImageGalleryPreview();
  }

  function setProductImages(images = []) {
    selectedImages = (Array.isArray(images) ? images : [])
      .filter(image => image && (image.image_url || image.imageUrl || image.imageData))
      .slice(0, MAX_PRODUCT_IMAGES)
      .map((image, index) => ({
        name: image.name || `Ảnh hiện tại ${index + 1}`,
        imageData: image.imageData,
        imageUrl: image.image_url || image.imageUrl,
        isThumbnail: image.is_thumbnail !== undefined
          ? Boolean(image.is_thumbnail)
          : image.isThumbnail !== undefined ? Boolean(image.isThumbnail) : index === 0
      }));
    if (selectedImages.length && !selectedImages.some(image => image.isThumbnail)) selectedImages[0].isThumbnail = true;
    renderImageGalleryPreview();
  }

  document.addEventListener('DOMContentLoaded', () => {
    const input = document.getElementById('add-prod-image');
    input?.addEventListener('change', async () => {
      const files = [...(input.files || [])];
      if (!files.length) return;
      const statusEl = document.getElementById('add-prod-image-status');
      const remaining = MAX_PRODUCT_IMAGES - selectedImages.length;
      if (remaining <= 0) {
        if (statusEl) statusEl.textContent = `Đã đủ tối đa ${MAX_PRODUCT_IMAGES} ảnh. Vui lòng xóa bớt nếu muốn đổi.`;
        input.value = '';
        return;
      }

      const filesToLoad = files.slice(0, remaining);
      const errors = [];
      for (const file of filesToLoad) {
        try {
          const imageData = await readImageFile(file);
          if (imageData) {
            selectedImages.push({
              name: file.name,
              imageData,
              isThumbnail: selectedImages.length === 0
            });
          }
        } catch (err) {
          errors.push(err.message);
        }
      }
      input.value = '';
      renderImageGalleryPreview();
      if (errors.length && statusEl) {
        statusEl.textContent = errors[0];
      } else if (files.length > remaining && statusEl) {
        statusEl.textContent = `Đã giữ ${MAX_PRODUCT_IMAGES} ảnh đầu tiên (tối đa ${MAX_PRODUCT_IMAGES} ảnh/sản phẩm).`;
      }
    });
  });

  // ==============================================================
  // CẤU HÌNH THUỘC TÍNH THỰC TẾ RIÊNG BIỆT CHO TỪNG DANH MỤC (ADMIN)
  // ==============================================================
  const CATEGORY_ATTR_SCHEMES = {
    'vest-blazer': {
      title: 'Thông Số Âu Phục & May Đo (Suits & Blazers)',
      badge: 'Haute Tailoring',
      fits: ['European Tailored Fit', 'Slim Structured Cut', 'Savile Row Regular Fit', 'Double-Breasted Tailored', 'Black Tie Velvet Tuxedo'],
      materials: ['100% Cashmere Lụa Ý', 'Len Cừu Merinos & Silk', '100% Italian Virgin Wool', 'Nhung Velvet Cashmere Cao Cấp'],
      linings: ['Lụa Cupro Thượng Hạng Nhập Ý', 'Lụa Satin Silk Họa Tiết Monogram', 'Lụa Tơ Tằm Tự Nhiên'],
      hardwares: ['Khuy Sừng Tự Nhiên Khắc Logo', 'Khuy Kim Loại Mạ Vàng 18K', 'Khuy Bọc Nhung Đồng Màu'],
      colors: ['Đen Tuyền (Jet Black)', 'Xanh Navy Ý', 'Xám Than Lịch Lãm', 'Đỏ Đô Burgundy', 'Vàng Hoàng Gia'],
      sizes: ['S', 'M', 'L', 'XL'],
      isBag: false,
      isShoe: false
    },
    'vay-dam': {
      title: 'Thông Số Váy & Đầm Dạ Hội (Evening Gowns)',
      badge: 'Haute Couture Gown',
      fits: ['Fitted Mermaid Silhouette (Đầm đuôi cá)', 'Floor-Length Evening Cut (Đầm dạ hội suông dài)', 'A-Line Pleated Silhouette (Đầm xòe chữ A dập ly)', 'One-Shoulder High Slit Cut (Lệch vai xẻ tà)', 'Cocktail Midi Cut (Đầm tiệc lửng)'],
      materials: ['100% Lụa Tơ Tằm Tự Nhiên (Mulberry Silk)', 'Nhung Lụa Pháp Thượng Hạng', 'Satin Duchesse Nhập Khẩu', 'Chiffon Dập Ly & Pha Lê Swarovski', 'Lụa Mikado Ý'],
      linings: ['Lụa Tơ Tằm Thoáng Mát', 'Lớp Lót Satin Mềm Mại', 'Lót Lưới Tạo Phom Xòe'],
      hardwares: ['Khóa Kéo Ẩn YKK Mạ Vàng', 'Đính Kết Pha Lê Thủ Công Atelier Đồng Khởi', 'Móc Khóa Bạc Đính Đá'],
      colors: ['Ngọc Lục Bảo (Emerald Green)', 'Đỏ Ruby Quý Phái', 'Xanh Đêm Midnight', 'Trắng Lụa Ngọc Trai', 'Hồng Phấn Nữ Tính'],
      sizes: ['S', 'M', 'L'],
      isBag: false,
      isShoe: false
    },
    'ao-khoac': {
      title: 'Thông Số Áo Khoác Thu Đông (Winter Outerwear)',
      badge: 'Luxury Winter',
      fits: ['Long Trench Classic Cut (Trench coat dáng dài)', 'Straight Flowing Overcoat (Overcoat dạ ép suông)', 'Modern Cropped Tailored (Áo khoác dạ lửng)', 'Relaxed Oversized Fit (Form rộng áo len Cashmere)', 'Slim Longline Puffer (Áo phao lông vũ)'],
      materials: ['100% Cashmere Sợi Đôi Thượng Hạng', 'Len Lông Cừu Hai Mặt Double-Faced', 'Dạ Len Lông Cừu Dày Dặn Scotland', '90% Lông Vũ Ngỗng & Vải Kỹ Thuật Chống Thấm', 'Da Cừu Nappa & Lông Cừu Tự Nhiên'],
      linings: ['Lụa Cupro Thấm Hút & Giữ Nhiệt', 'Dạ Ép 2 Mặt Thủ Công (Không lót)', 'Lót Lông Cừu Tự Nhiên Ấm Áp'],
      hardwares: ['Đai Da Bò Thật Khóa Mạ Vàng', 'Khuy Sừng Tự Nhiên Khắc Logo', 'Khóa Đồng Cổ YKK'],
      colors: ['Nâu Camel (Camel Brown)', 'Kem Yến Mạch (Oatmeal Cream)', 'Xám Khói Heather Grey', 'Xanh Navy Cổ Điển', 'Xám Than'],
      sizes: ['S', 'M', 'L', 'FreeSize'],
      isBag: false,
      isShoe: false
    },
    'tui-xach': {
      title: 'Thông Số Túi Xách Da Cao Cấp (Không có size quần áo)',
      badge: 'Leather Craft',
      fits: ['Structured Luxury Handbag (Túi xách tay / Kelly)', 'Spacious Luxury Tote (Túi tote cỡ lớn)', 'Compact Flap Crossbody (Túi đeo chéo nắp gập)', 'Rigid Evening Clutch (Ví cầm tay dạ tiệc)', 'Curved Saddle Shoulder Bag (Túi yên ngựa)', 'Slim Shoulder Baguette (Túi kẹp nách)'],
      materials: ['Da Bê Hạt Mịn Caviar (Chống trầy)', 'Da Bò Thuộc Thảo Mộc Nappa Ý', 'Da Đà Điểu Nam Phi (Exotic Leather)', '100% Da Cừu Non Lambskin', 'Da Bò Ý Dập Vân Cá Sấu Nappa', 'Da Bò Thuộc Thảo Mộc Box Calf', 'Da Bò Dập Vân Thằn Lằn (Lizard)'],
      linings: ['Da Cừu Nappa Mềm Mại', 'Vải Canvas Dệt Jacquard Chống Thấm', 'Nhung Đỏ Sang Trọng'],
      hardwares: ['Khóa Xoay Hợp Kim Mạ Vàng 18K', 'Khóa Mạ Bạc Palladium Chống Xước', 'Khung Đồng Thau Chạm Khắc Cổ Điển'],
      colors: ['Đen Caviar (Caviar Black)', 'Nâu Di Sản (Heritage Tan)', 'Nâu Cognac Cổ Điển', 'Trắng Ngà Ivory', 'Đỏ Rượu Burgundy', 'Xanh Lục Bảo', 'Xám Taupe Thanh Lịch', 'Nâu Caramel'],
      dimensions: ['Mini (18cm x 12cm x 6cm)', 'Small (22cm x 15cm x 8cm)', 'Medium (28cm x 20cm x 10cm)', 'Large Tote (36cm x 28cm x 14cm)'],
      isBag: true,
      isShoe: false
    },
  };
  const ACCESSORY_SCHEMES = {
    shoes: {
      title: 'Thông Số Giày Dép',
      badge: 'Giày dép',
      fits: ['Giày Cao Gót Stiletto (Mũi nhọn 9cm)', 'Bốt Cổ Cao / Chelsea Boots Da Bê', 'Giày Lười Loafers Cổ Điển', 'Sandals Dạ Hội Quai Mảnh'],
      materials: ['Da Bê Ý Nhập Khẩu Nguyên Tấm', 'Da Lộn Suede Ý Cao Cấp', 'Da Bóng Patent Leather (Đế đỏ)', 'Lụa Satin Láng Mịn & Pha Lê Swarovski'],
      linings: ['Lót Da Bê Êm Ái', 'Lót Lụa Satin'],
      colors: ['Đen Tuyền / Đen Bóng', 'Nâu Cognac Cổ Điển', 'Đỏ Mận / Đế Đỏ', 'Trắng Sữa Milky White', 'Vàng Hoàng Gia 18K'],
      sizes: ['36', '37', '38', '39', '40', '41', '42', '43'],
      isShoe: true
    },
    scarves: {
      title: 'Thông Số Khăn',
      badge: 'Khăn',
      fits: ['Khăn Vuông 90 × 90 cm', 'Khăn Dài'],
      materials: ['100% Lụa Tơ Tằm Twill', 'Lụa Satin'],
      colors: ['Đen Tuyền', 'Trắng Ngà', 'Xanh Navy', 'Đỏ Burgundy'],
      sizes: ['FreeSize']
    },
    jewelry: {
      title: 'Thông Số Trang Sức & Phụ Kiện Kim Loại',
      badge: 'Trang sức & phụ kiện kim loại',
      fits: ['Khuyên Khăn', 'Khuy Măng Sét'],
      materials: ['Đồng Thau Mạ Vàng 18K Khảm Xà Cừ', 'Hợp Kim Chống Ô-xy Hóa', 'Da Bê Ý'],
      hardwares: ['Chi Tiết Mạ Vàng 18K', 'Chi Tiết Mạ Bạc'],
      colors: ['Vàng Hoàng Gia 18K', 'Bạc', 'Đen Tuyền'],
      sizes: ['FreeSize']
    },
    belts: {
      title: 'Thông Số Thắt Lưng',
      badge: 'Thắt lưng',
      fits: ['Thắt Lưng Bản Nhỏ', 'Thắt Lưng Bản Cổ Điển'],
      materials: ['Da Bê Ý', 'Da Bò Nappa'],
      hardwares: ['Khóa Mạ Vàng', 'Khóa Mạ Bạc'],
      colors: ['Đen Tuyền', 'Nâu Cognac'],
      sizes: ['85', '90', '95', '100', '105']
    }
  };
  const CUSTOM_SIZE_MODES = {
    apparel: { label: 'Trang phục (S, M, L, XL, FreeSize)', sizes: ['S', 'M', 'L', 'XL', 'FreeSize'], isBag: false, isShoe: false },
    shoes: { label: 'Giày dép (EU 36 - 43)', sizes: ['36', '37', '38', '39', '40', '41', '42', '43'], isBag: false, isShoe: true },
    freesize: { label: 'Phụ kiện / Nước hoa / Kính (FreeSize)', sizes: ['FreeSize'], isBag: false, isShoe: false },
    dimensions: { label: 'Túi / Đồ da theo kích thước (Mini - Large)', dimensions: ['Mini (18cm x 12cm x 6cm)', 'Small (22cm x 15cm x 8cm)', 'Medium (28cm x 20cm x 10cm)', 'Large (36cm x 28cm x 14cm)'], isBag: true, isShoe: false }
  };

  function createVariantGroupCard(scheme, index = 0) {
    const colorOptions = [
      ...scheme.colors.map((c, colorIndex) => `<option value="${esc(c)}" ${colorIndex === (index % scheme.colors.length) ? 'selected' : ''}>${esc(c)}</option>`),
      `<option value="__custom__">+ Nhập tên màu tùy chỉnh...</option>`
    ].join('');

    const bodyHtml = scheme.isBag ? `
      <div class="admin-attribute-grid">
        <div>
          <label style="font-weight:700; display:block; margin-bottom:0.25rem; font-size:0.78rem;">Kích Thước (Dimension)</label>
          <select class="variant-bag-dim" style="width:100%; padding:0.45rem; border:1px solid var(--border-light); border-radius:4px;">
            ${scheme.dimensions.map(d => `<option value="${esc(d)}">${esc(d)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label style="font-weight:700; display:block; margin-bottom:0.25rem; font-size:0.78rem;">Tồn Kho (Chiếc) *</label>
          <input type="number" class="variant-bag-stock" value="0" min="0" required style="width:100%; padding:0.45rem; border:1px solid var(--border-light); border-radius:4px;">
        </div>
        <div>
          <label style="font-weight:700; display:block; margin-bottom:0.25rem; font-size:0.78rem;">Giá Bán (VNĐ) *</label>
          <input type="text" inputmode="numeric" data-format-number="thousands" class="variant-bag-price" placeholder="Bắt buộc nếu có hàng" min="1000" step="1000" style="width:100%; padding:0.45rem; border:1px solid var(--border-light); border-radius:4px;">
        </div>
      </div>
    ` : `
      <div style="font-size:0.76rem; color:#475569; margin-bottom:0.2rem;">
        <i class="fa-solid ${scheme.isShoe ? 'fa-shoe-prints' : 'fa-ruler-combined'}"></i>
        ${scheme.isShoe ? 'Bảng Size, Giá Bán & Tồn Kho (EU 36 - 43)' : 'Kích Cỡ, Tồn Kho & Giá Bán Theo Size'}
      </div>
      <div class="variant-size-grid">
        ${scheme.sizes.map(s => `
          <div class="variant-size-cell">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:0.35rem;">
              <span style="font-weight:700; font-size:0.8rem;">Size ${esc(s)}</span>
              <input type="number" class="attr-size-stock" data-size="${esc(s)}" value="0" min="0" aria-label="Tồn kho size ${esc(s)}" style="width:68px; padding:0.22rem 0.35rem; font-size:0.78rem; border:1px solid #ccc; border-radius:3px;">
            </div>
            <input type="text" inputmode="numeric" data-format-number="thousands" class="attr-size-price" data-size="${esc(s)}" placeholder="Giá bán nếu có hàng" min="1000" step="1000" aria-label="Giá bán size ${esc(s)}" style="width:100%; padding:0.22rem 0.35rem; font-size:0.73rem; border:1px solid #e2e8f0; border-radius:3px;">
          </div>
        `).join('')}
      </div>
    `;

    return `
      <div class="variant-color-card">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem; flex-wrap:wrap;">
          <div style="flex:1 1 220px; display:flex; flex-direction:column; gap:0.35rem;">
            <label style="font-weight:700; font-size:0.8rem;">Tông Màu Biến Thể *</label>
            <select class="variant-color-select" style="width:100%; padding:0.48rem; border:1px solid var(--border-light); border-radius:4px;">
              ${colorOptions}
            </select>
            <input type="text" class="variant-color-custom" placeholder="Nhập tên màu, ví dụ: Đỏ Rượu Vang" hidden style="width:100%; padding:0.45rem; border:1px solid #b79a5d; border-radius:4px;">
          </div>
          <button type="button" class="btn-remove-variant-group" style="align-self:flex-start; background:#fee2e2; color:#991b1b; border:1px solid #fecaca; border-radius:6px; padding:0.35rem 0.6rem; font-size:0.75rem; font-weight:700; cursor:pointer;" ${index === 0 ? 'hidden' : ''}>
            <i class="fa-solid fa-trash-can"></i> Xóa màu
          </button>
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  function wireVariantGroupEvents(container, scheme) {
    const groupsWrap = container.querySelector('#variant-color-groups');
    if (!groupsWrap) return;

    const refreshRemoveButtons = () => {
      const cards = [...groupsWrap.querySelectorAll('.variant-color-card')];
      cards.forEach(card => {
        const btn = card.querySelector('.btn-remove-variant-group');
        if (btn) btn.hidden = cards.length <= 1;
      });
    };

    const bindCard = card => {
      const colorSelect = card.querySelector('.variant-color-select');
      const colorCustom = card.querySelector('.variant-color-custom');
      colorSelect?.addEventListener('change', () => {
        const isCustom = colorSelect.value === '__custom__';
        if (colorCustom) {
          colorCustom.hidden = !isCustom;
          colorCustom.required = isCustom;
          if (isCustom) colorCustom.focus();
        }
      });
      card.querySelector('.btn-remove-variant-group')?.addEventListener('click', () => {
        if (groupsWrap.querySelectorAll('.variant-color-card').length <= 1) return;
        card.remove();
        refreshRemoveButtons();
      });
    };

    groupsWrap.querySelectorAll('.variant-color-card').forEach(bindCard);
    refreshRemoveButtons();

    container.querySelector('#btn-add-variant-color-group')?.addEventListener('click', () => {
      const nextIndex = groupsWrap.querySelectorAll('.variant-color-card').length;
      const wrapper = document.createElement('div');
      wrapper.innerHTML = createVariantGroupCard(scheme, nextIndex);
      const newCard = wrapper.firstElementChild;
      if (newCard) {
        groupsWrap.appendChild(newCard);
        bindCard(newCard);
        Commerce.initFormattedNumberInputs(newCard);
        refreshRemoveButtons();
      }
    });
  }

  const CUSTOM_ATTRIBUTE_VALUE = '__custom__';

  function renderEditableAttributeField({ id, label, options = [], placeholder, emptyLabel = null }) {
    const uniqueOptions = [...new Set((options || []).map(value => String(value || '').trim()).filter(Boolean))];
    const emptyOption = emptyLabel !== null
      ? `<option value="">${esc(emptyLabel)}</option>`
      : '';
    const optionMarkup = uniqueOptions
      .map(value => `<option value="${esc(value)}">${esc(value)}</option>`)
      .join('');

    return `<div>
      <label for="${id}" style="font-weight:bold;display:block;margin-bottom:0.3rem;">${esc(label)}</label>
      <select id="${id}" style="width:100%;padding:0.55rem;border:1px solid var(--border-light);border-radius:4px;outline:none;">
        ${emptyOption}
        ${optionMarkup}
        <option value="${CUSTOM_ATTRIBUTE_VALUE}">+ Nhập ${esc(placeholder)} tùy chỉnh...</option>
      </select>
      <input id="${id}-custom" class="product-custom-attribute" type="text"
        placeholder="Nhập ${esc(placeholder)}..." hidden
        style="width:100%;margin-top:0.45rem;padding:0.55rem;border:1px solid #b79a5d;border-radius:4px;outline:none;">
    </div>`;
  }

  function getEditableAttributeValue(id, fallback = '') {
    const select = document.getElementById(id);
    if (!select) return '';
    if (select.value === CUSTOM_ATTRIBUTE_VALUE) {
      return document.getElementById(`${id}-custom`)?.value.trim() || '';
    }
    return select.value.trim() || fallback;
  }

  function wireEditableAttributeField(id) {
    const select = document.getElementById(id);
    const customInput = document.getElementById(`${id}-custom`);
    if (!select || !customInput) return;

    const sync = () => {
      const isCustom = select.value === CUSTOM_ATTRIBUTE_VALUE;
      customInput.hidden = !isCustom;
      customInput.required = isCustom;
      if (isCustom) customInput.focus();
    };

    select.addEventListener('change', sync);
    sync();
  }

  let dynamicAttributeRenderToken = 0;

  function dynamicAttributeValue(field) {
    if (!field) return '';
    if (field.type === 'checkbox') return field.checked ? 'true' : 'false';
    return String(field.value ?? '').trim();
  }

  function renderDatabaseAttributeField(attribute, currentValue = '') {
    const id = `db-attribute-${Number(attribute.id)}`;
    const type = String(attribute.data_type || 'text').toLowerCase();
    const required = attribute.is_required ? 'required' : '';
    const value = String(currentValue ?? '');
    const common = `data-db-attribute-id="${Number(attribute.id)}" data-db-attribute-code="${esc(attribute.attribute_code)}" data-db-type="${esc(type)}" data-db-required="${attribute.is_required ? '1' : '0'}"`;
    if (type === 'boolean') {
      return `<label style="display:flex;align-items:center;gap:0.5rem;padding:0.55rem 0;">
        <input id="${id}" type="checkbox" ${common} ${/^(true|1)$/i.test(value) ? 'checked' : ''}>
        <span>${esc(attribute.attribute_name)}${attribute.is_required ? ' *' : ''}</span>
      </label>`;
    }
    const label = `<label for="${id}" style="font-weight:bold;display:block;margin-bottom:0.3rem;">${esc(attribute.attribute_name)}${attribute.is_required ? ' *' : ''}</label>`;
    if (type === 'textarea') {
      return `<div>${label}<textarea id="${id}" ${common} ${required} rows="2" style="width:100%;padding:0.55rem;border:1px solid var(--border-light);border-radius:4px;outline:none;resize:vertical;">${esc(value)}</textarea></div>`;
    }
    if (type === 'select') {
      const options = Array.isArray(attribute.options) ? attribute.options : [];
      const optionMarkup = options.map(option => `<option value="${esc(option)}" ${String(option) === value ? 'selected' : ''}>${esc(option)}</option>`).join('');
      const customValue = value && !options.some(option => String(option) === value);
      return `<div>${label}<select id="${id}" ${common} ${required} style="width:100%;padding:0.55rem;border:1px solid var(--border-light);border-radius:4px;outline:none;">
        <option value="">-- Chọn ${esc(attribute.attribute_name)} --</option>${optionMarkup}${customValue ? `<option value="${esc(value)}" selected>${esc(value)}</option>` : ''}
      </select></div>`;
    }
    return `<div>${label}<input id="${id}" type="${type === 'number' ? 'number' : 'text'}" ${common} ${required} value="${esc(value)}" style="width:100%;padding:0.55rem;border:1px solid var(--border-light);border-radius:4px;outline:none;"></div>`;
  }

  async function loadDatabaseProductAttributes(categoryId, productAttributes = [], renderToken = dynamicAttributeRenderToken) {
    const target = document.getElementById('dynamic-db-attributes');
    if (!target || !categoryId) return;
    try {
      const response = await window.ApiClient.get(`/api/v1/categories/${Number(categoryId)}/attributes?includeSystem=0`);
      if (renderToken !== dynamicAttributeRenderToken || !document.getElementById('dynamic-db-attributes')) return;
      const definitions = (response.data || []).filter(attribute => attribute.is_active !== false && !attribute.is_system);
      const values = new Map((Array.isArray(productAttributes) ? productAttributes : []).map(item => [Number(item.attribute_id), item.value_text ?? '']));
      target.innerHTML = definitions.length
        ? `<div class="admin-attribute-grid" style="border-top:1px dashed #cbd5e1;padding-top:0.85rem;">
            ${definitions.map(attribute => renderDatabaseAttributeField(attribute, values.get(Number(attribute.id)) ?? '')).join('')}
          </div>`
        : '';
    } catch (error) {
      if (renderToken === dynamicAttributeRenderToken) target.innerHTML = '';
      console.warn('[Admin] Không tải được thuộc tính động:', error.message);
    }
  }

  function collectDatabaseProductAttributes(form) {
    return [...(form?.querySelectorAll('[data-db-attribute-id]') || [])].map(field => ({
      attributeId: Number(field.dataset.dbAttributeId),
      attributeCode: field.dataset.dbAttributeCode,
      value: dynamicAttributeValue(field)
    }));
  }

  function renderCategoryAttributes(type = 'shoes', customMode = 'apparel', productAttributes = []) {
    const container = document.getElementById('dynamic-category-fields');
    if (!container) return;
    const renderToken = ++dynamicAttributeRenderToken;
    const categoryId = Number(document.getElementById('add-prod-category')?.value || 0);
    const category = document.getElementById('add-prod-category')?.selectedOptions[0]?.dataset.slug;
    const isShoeCategory = category === 'giay-phu-kien';
    const chooseType = false;
    const categoryScheme = Object.hasOwn(CATEGORY_ATTR_SCHEMES, category) ? CATEGORY_ATTR_SCHEMES[category] : null;
    const isCustomCategory = !isShoeCategory && !categoryScheme;
    const customConfig = CUSTOM_SIZE_MODES[customMode] || CUSTOM_SIZE_MODES.apparel;
    const scheme = (isShoeCategory ? ACCESSORY_SCHEMES.shoes : categoryScheme) || {
      title: 'Thông Số Đặc Trưng Sản Phẩm (Danh mục mới)',
      badge: 'Couture Item',
      fits: ['Tiêu chuẩn Atelier', 'Regular Fit', 'Slim Fit', 'Oversized / Relaxed Fit'],
      materials: ['Chất liệu cao cấp nhập khẩu', '100% Lụa tơ tằm tự nhiên', 'Da bò Nappa Ý', 'Cashmere & Wool thượng hạng'],
      linings: ['Không lót', 'Lụa lót cao cấp', 'Lớp lót Da Nappa', 'Satin Silk'],
      hardwares: ['Khóa / Khuy mạ vàng 18K', 'Khóa mạ bạc Palladium', 'Phụ kiện đồng cổ'],
      colors: ['Đen Tuyền', 'Trắng Ngà Ivory', 'Xanh Navy', 'Nâu Camel', 'Đỏ Burgundy'],
      sizes: customConfig.sizes || ['S', 'M', 'L', 'FreeSize'],
      dimensions: customConfig.dimensions,
      isBag: Boolean(customConfig.isBag),
      isShoe: Boolean(customConfig.isShoe)
    };

    container.innerHTML = `
      ${chooseType ? `<div>
        <label for="attr-product-type"><strong>Loại sản phẩm</strong></label>
        <select id="attr-product-type" class="admin-attribute-select">
          ${Object.entries(ACCESSORY_SCHEMES).map(([key, subtype]) => `<option value="${key}" ${key === type ? 'selected' : ''}>${subtype.badge}</option>`).join('')}
        </select>
      </div>` : ''}
      ${isCustomCategory ? `<div>
        <label for="attr-custom-mode"><strong>Kiểu kích cỡ áp dụng cho danh mục mới</strong></label>
        <select id="attr-custom-mode" class="admin-attribute-select">
          ${Object.entries(CUSTOM_SIZE_MODES).map(([key, cfg]) => `<option value="${key}" ${key === customMode ? 'selected' : ''}>${cfg.label}</option>`).join('')}
        </select>
      </div>` : ''}
      <div style="display:flex; align-items:center; justify-content:space-between; border-bottom:1px dashed #cbd5e1; padding-bottom:0.4rem;">
        <span style="font-weight:700; color:var(--primary-dark); font-size:0.88rem;">
          <i class="fa-solid fa-sliders"></i> ${scheme.title}
        </span>
        <span style="background:var(--accent-gold); color:#000; font-size:0.68rem; font-weight:700; padding:2px 8px; border-radius:12px;">${scheme.badge}</span>
      </div>

      <div id="dynamic-db-attributes" style="display:flex;flex-direction:column;gap:0.75rem;"></div>

      ${!isCustomCategory ? `<div class="admin-attribute-grid">
        ${renderEditableAttributeField({
          id: 'attr-fit',
          label: 'Phom Dáng / Thiết Kế (Fit) *',
          options: scheme.fits,
          placeholder: 'phom dáng / thiết kế'
        })}
        ${renderEditableAttributeField({
          id: 'attr-material',
          label: 'Chất Liệu Cao Cấp *',
          options: scheme.materials,
          placeholder: 'chất liệu'
        })}
      </div>

      ${scheme.linings?.length || scheme.hardwares?.length ? `<div class="admin-attribute-grid">
        ${scheme.linings?.length ? renderEditableAttributeField({
          id: 'attr-lining',
          label: 'Lớp Lót (Lining)',
          options: scheme.linings,
          placeholder: 'lớp lót'
        }) : ''}
        ${scheme.hardwares?.length ? renderEditableAttributeField({
          id: 'attr-hardware',
          label: type === 'jewelry' && chooseType ? 'Chi tiết kim loại' : 'Khóa / Chi Tiết',
          options: scheme.hardwares,
          placeholder: 'khóa / chi tiết',
          emptyLabel: 'Không áp dụng'
        }) : ''}
      </div>` : ''}` : ''}

      <div id="variant-color-groups" style="display:flex; flex-direction:column; gap:0.75rem;">
        ${createVariantGroupCard(scheme, 0)}
      </div>

      <div>
        <button type="button" id="btn-add-variant-color-group" style="background:#fff; color:var(--primary-dark); border:1px dashed #b79a5d; border-radius:6px; padding:0.5rem 0.9rem; font-size:0.8rem; font-weight:700; cursor:pointer;">
          <i class="fa-solid fa-plus"></i> Thêm Biến Thể Màu / Kích Thước Khác
        </button>
      </div>
    `;
    void loadDatabaseProductAttributes(categoryId, productAttributes, renderToken);
    ['attr-fit', 'attr-material', 'attr-lining', 'attr-hardware'].forEach(wireEditableAttributeField);
    container.querySelector('#attr-product-type')?.addEventListener('change', event => {
      renderCategoryAttributes(event.target.value, customMode);
      container.querySelector('#attr-product-type')?.focus();
    });
    container.querySelector('#attr-custom-mode')?.addEventListener('change', event => {
      renderCategoryAttributes(type, event.target.value);
      container.querySelector('#attr-custom-mode')?.focus();
    });
    wireVariantGroupEvents(container, scheme);
    Commerce.initFormattedNumberInputs(container);
    container.querySelectorAll('.variant-bag-price, .attr-size-price').forEach(input => {
      input.addEventListener('input', () => input.setCustomValidity(''));
    });
  }

  // Khởi tạo và lắng nghe thay đổi danh mục
  document.addEventListener('DOMContentLoaded', () => {
    const catSelect = document.getElementById('add-prod-category');
    if (catSelect) {
      catSelect.addEventListener('change', () => {
        renderCategoryAttributes();
      });
      renderCategoryAttributes();
    }
  });

  function clearProductFieldError(field) {
    if (!field) return;
    field.classList.remove('is-invalid');
    field.removeAttribute('aria-invalid');
    const host = field.classList.contains('variant-size-cell') || field.classList.contains('variant-color-card')
      ? field
      : field.parentElement;
    const error = host && [...host.children].find(child => child.classList?.contains('product-field-error'));
    error?.remove();
    if (field.matches?.('input, select, textarea')) field.setCustomValidity('');
  }

  function clearProductValidation(form) {
    form?.querySelectorAll('.is-invalid').forEach(field => {
      field.classList.remove('is-invalid');
      field.removeAttribute('aria-invalid');
    });
    form?.querySelectorAll('.product-field-error').forEach(error => error.remove());
    form?.querySelectorAll('input, select, textarea').forEach(field => field.setCustomValidity(''));
    const summary = form?.querySelector('#admin-product-validation-summary');
    if (summary) {
      summary.hidden = true;
      summary.innerHTML = '';
    }
  }

  function normalizeProductQuantity(input) {
    if (!input) return;
    const raw = String(input.value ?? '').trim();
    if (/^\d+$/.test(raw)) input.value = String(Number(raw));
  }

  function markProductFieldError(field, message, errors) {
    if (!field) return;
    field.classList.add('is-invalid');
    field.setAttribute?.('aria-invalid', 'true');
    const host = field.classList.contains('variant-size-cell') || field.classList.contains('variant-color-card')
      ? field
      : field.parentElement || field;
    let error = [...host.children].find(child => child.classList?.contains('product-field-error'));
    if (!error) {
      error = document.createElement('small');
      error.className = 'product-field-error';
      host.appendChild(error);
    }
    error.textContent = message;
    errors.push({ field, message });
  }

  function showProductValidation(form, errors) {
    const summary = form.querySelector('#admin-product-validation-summary');
    if (summary) {
      const visible = errors.slice(0, 6).map(item => `<li>${esc(item.message)}</li>`).join('');
      const extra = errors.length > 6 ? `<li>Vui lòng kiểm tra thêm ${errors.length - 6} ô được tô đỏ.</li>` : '';
      summary.innerHTML = `<strong>Chưa thể lưu sản phẩm</strong><span>Hãy sửa các thông tin được đánh dấu màu đỏ:</span><ul>${visible}${extra}</ul>`;
      summary.hidden = false;
    }
    const first = errors[0]?.field;
    first?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    first?.focus?.({ preventScroll: true });
  }

  function validateProductForm(form, isEditing) {
    clearProductValidation(form);
    const errors = [];
    const parseMoney = value => {
      const digits = String(value ?? '').replace(/[^0-9-]/g, '');
      return digits ? Number(digits) : undefined;
    };
    const valueOf = selector => form.querySelector(selector)?.value.trim() || '';
    const valueOfEditableAttribute = id => {
      const select = form.querySelector(`#${id}`);
      if (select?.value === CUSTOM_ATTRIBUTE_VALUE) {
        return form.querySelector(`#${id}-custom`)?.value.trim() || '';
      }
      return select?.value.trim() || '';
    };
    const name = form.querySelector('#add-prod-name');
    const category = form.querySelector('#add-prod-category');
    const fit = form.querySelector('#attr-fit');
    const material = form.querySelector('#attr-material');
    if (!valueOf('#add-prod-name')) markProductFieldError(name, 'Nhập tên sản phẩm.', errors);
    if (!category?.value || !Number.isInteger(Number(category.value)) || Number(category.value) <= 0) {
      markProductFieldError(category, 'Chọn danh mục sản phẩm hợp lệ.', errors);
    }
    if (fit && !valueOfEditableAttribute('attr-fit')) {
      markProductFieldError(fit?.value === CUSTOM_ATTRIBUTE_VALUE ? form.querySelector('#attr-fit-custom') : fit, 'Chọn hoặc nhập phom dáng / thiết kế.', errors);
    }
    if (material && !valueOfEditableAttribute('attr-material')) {
      markProductFieldError(material?.value === CUSTOM_ATTRIBUTE_VALUE ? form.querySelector('#attr-material-custom') : material, 'Chọn hoặc nhập chất liệu sản phẩm.', errors);
    }

    form.querySelectorAll('[data-db-attribute-id]').forEach(field => {
      if (field.dataset.dbRequired === '1' && !dynamicAttributeValue(field)) {
        markProductFieldError(field, `Nhập thuộc tính "${field.dataset.dbAttributeCode || 'sản phẩm'}".`, errors);
      }
    });

    const cards = [...form.querySelectorAll('.variant-color-card')];
    let variantCount = 0;
    let hasPositiveStock = false;
    const seenVariantKeys = new Set();
    for (const card of cards) {
      const colorSelect = card.querySelector('.variant-color-select');
      const customColor = card.querySelector('.variant-color-custom');
      const selectedColor = colorSelect?.value || '';
      const color = selectedColor === '__custom__' ? customColor?.value.trim() || '' : selectedColor;
      if (!color) {
        markProductFieldError(selectedColor === '__custom__' ? customColor : colorSelect, 'Chọn màu hoặc nhập tên màu tùy chỉnh.', errors);
      }

      const bagDim = card.querySelector('.variant-bag-dim');
      if (bagDim) {
        const stockInput = card.querySelector('.variant-bag-stock');
        const priceInput = card.querySelector('.variant-bag-price');
        const rawStock = stockInput?.value.trim() || '';
        const stock = Number(rawStock);
        const rawPrice = priceInput?.value.trim() || '';
        const price = parseMoney(rawPrice);
        variantCount += 1;
        if (rawStock === '' || !Number.isInteger(stock) || stock < 0) {
          markProductFieldError(stockInput, 'Nhập tồn kho là số nguyên từ 0 trở lên.', errors);
        } else if (stock > 0) {
          hasPositiveStock = true;
          if (stock > 0 && (!rawPrice || !Number.isFinite(price) || price <= 0)) {
            markProductFieldError(priceInput, 'Tồn kho lớn hơn 0 phải có giá bán lớn hơn 0.', errors);
          }
        } else if (rawPrice && (!Number.isFinite(price) || price <= 0)) {
          markProductFieldError(priceInput, 'Giá bán phải lớn hơn 0 hoặc để trống khi hết hàng.', errors);
        }
        const key = `FreeSize::${color.toLowerCase()}::${bagDim.value}`;
        if (color && seenVariantKeys.has(key)) markProductFieldError(colorSelect, 'Biến thể màu / kích thước này đang bị trùng.', errors);
        if (color) seenVariantKeys.add(key);
      } else {
        const sizeInputs = [...card.querySelectorAll('.attr-size-stock')];
        for (const stockInput of sizeInputs) {
          const size = stockInput.dataset.size || '';
          const priceInput = card.querySelector(`.attr-size-price[data-size="${CSS.escape(size)}"]`);
          const rawStock = stockInput.value.trim();
          const stock = Number(rawStock);
          const rawPrice = priceInput?.value.trim() || '';
          const price = parseMoney(rawPrice);
          variantCount += 1;
          if (rawStock === '' || !Number.isInteger(stock) || stock < 0) {
            markProductFieldError(stockInput, `Tồn kho size ${size} phải là số nguyên từ 0 trở lên.`, errors);
          } else if (stock > 0) {
            hasPositiveStock = true;
            if (stock > 0 && (!rawPrice || !Number.isFinite(price) || price <= 0)) {
              markProductFieldError(priceInput, `Size ${size} có tồn kho lớn hơn 0 phải có giá bán lớn hơn 0.`, errors);
            }
          } else if (rawPrice && (!Number.isFinite(price) || price <= 0)) {
            markProductFieldError(priceInput, `Giá size ${size} phải lớn hơn 0 hoặc để trống khi hết hàng.`, errors);
          }
          const key = `${size}::${color.toLowerCase()}`;
          if (color && seenVariantKeys.has(key)) markProductFieldError(stockInput, `Biến thể ${color} - size ${size} đang bị trùng.`, errors);
          if (color) seenVariantKeys.add(key);
        }
      }
    }
    if (!cards.length || !variantCount) {
      markProductFieldError(form.querySelector('#dynamic-category-fields'), 'Thêm ít nhất một biến thể màu / kích thước.', errors);
    } else if (!isEditing && !hasPositiveStock) {
      const firstStock = form.querySelector('.variant-bag-stock, .attr-size-stock');
      markProductFieldError(firstStock, 'Nhập tồn kho lớn hơn 0 cho ít nhất một biến thể khi thêm sản phẩm.', errors);
    }
    if (errors.length) showProductValidation(form, errors);
    return errors.length === 0;
  }

  async function addProduct(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (form.dataset.submitting === '1') return;
    const button = form.querySelector('button[type="submit"]');
    const label = button.innerHTML;
    form.dataset.submitting = '1'; button.disabled = true;
    try {
      const editId = Number(form.dataset.productId || document.getElementById('admin-product-edit-id')?.value || 0);
      const isEditing = Number.isInteger(editId) && editId > 0;
      form.querySelectorAll('.variant-bag-stock, .attr-size-stock').forEach(normalizeProductQuantity);
      if (!validateProductForm(form, isEditing)) return;
      const parseMoney = value => {
        const digits = String(value ?? '').replace(/[^0-9-]/g, '');
        return digits ? Number(digits) : undefined;
      };
      const name = document.getElementById('add-prod-name').value.trim();
      const categoryId = document.getElementById('add-prod-category').value;
      const fit = getEditableAttributeValue('attr-fit', 'European Tailored Fit');
      const material = getEditableAttributeValue('attr-material', '100% Cashmere');
      const lining = getEditableAttributeValue('attr-lining');
      const hardware = getEditableAttributeValue('attr-hardware');
      const origin = document.getElementById('add-prod-origin')?.value.trim() || 'Atelier AURALIÈ Đồng Khởi';

      const variants = [];
      const seenVariantKeys = new Set();
      let hasPositiveStock = false;
      const cards = [...form.querySelectorAll('.variant-color-card')];
      for (const card of cards) {
        const selectVal = card.querySelector('.variant-color-select')?.value;
        const customVal = card.querySelector('.variant-color-custom')?.value.trim();
        const cardColor = selectVal === '__custom__' ? customVal : (selectVal || 'Đen Tuyền');
        if (!cardColor) {
          throw new Error('Vui lòng nhập tên màu tùy chỉnh hoặc chọn màu có sẵn.');
        }

        const bagDim = card.querySelector('.variant-bag-dim');
        if (bagDim) {
          const stock = Number(card.querySelector('.variant-bag-stock')?.value ?? 0);
          if (!Number.isInteger(stock) || stock < 0) {
            throw new Error('Số lượng tồn kho túi phải là số nguyên không âm.');
          }
          const rawPrice = card.querySelector('.variant-bag-price')?.value;
          const variantPrice = rawPrice !== undefined && String(rawPrice).trim() !== '' ? parseMoney(rawPrice) : undefined;
          const priceInput = card.querySelector('.variant-bag-price');
          if (priceInput) priceInput.setCustomValidity('');
          if (stock > 0 && (variantPrice === undefined || !Number.isFinite(variantPrice) || variantPrice <= 0)) {
            priceInput?.setCustomValidity('Vui lòng nhập giá bán cho biến thể có tồn kho lớn hơn 0.');
            priceInput?.reportValidity();
            priceInput?.focus();
            throw new Error('Mỗi biến thể có tồn kho lớn hơn 0 phải có giá bán tương ứng.');
          }
          if (variantPrice !== undefined && (!Number.isFinite(variantPrice) || variantPrice <= 0)) {
            throw new Error('Giá riêng của biến thể túi phải lớn hơn 0.');
          }
          const resolvedColor = `${cardColor} (${bagDim.value})`;
          const key = `FreeSize::${resolvedColor.toLowerCase()}`;
          if (seenVariantKeys.has(key)) {
            throw new Error(`Biến thể màu & kích thước "${resolvedColor}" đang bị trùng lặp.`);
          }
          seenVariantKeys.add(key);
          hasPositiveStock ||= stock > 0;
          const variantId = Number(card.dataset.variantId || 0);
          variants.push({
            ...(variantId > 0 ? { id: variantId } : {}),
            size: 'FreeSize', color: resolvedColor, stock, ...(variantPrice ? { variantPrice } : {})
          });
        } else {
          const sizeInputs = [...card.querySelectorAll('.attr-size-stock')];
          for (const inp of sizeInputs) {
            const qty = Number(inp.value ?? 0);
            if (!Number.isInteger(qty) || qty < 0) {
              throw new Error(`Tồn kho size ${inp.dataset.size} phải là số nguyên không âm.`);
            }
            const sizeName = inp.dataset.size;
            const priceInp = card.querySelector(`.attr-size-price[data-size="${CSS.escape(sizeName)}"]`);
            const rawPrice = priceInp?.value;
            const variantPrice = rawPrice !== undefined && String(rawPrice).trim() !== '' ? parseMoney(rawPrice) : undefined;
            if (priceInp) priceInp.setCustomValidity('');
            if (qty > 0 && (variantPrice === undefined || !Number.isFinite(variantPrice) || variantPrice <= 0)) {
              priceInp?.setCustomValidity(`Vui lòng nhập giá bán cho size ${sizeName} có tồn kho lớn hơn 0.`);
              priceInp?.reportValidity();
              priceInp?.focus();
              throw new Error(`Size ${sizeName} có tồn kho lớn hơn 0 nhưng chưa có giá bán.`);
            }
            if (variantPrice !== undefined && (!Number.isFinite(variantPrice) || variantPrice <= 0)) {
              throw new Error(`Giá riêng cho size ${sizeName} (${cardColor}) phải lớn hơn 0.`);
            }
            const key = `${sizeName}::${cardColor.toLowerCase()}`;
            if (seenVariantKeys.has(key)) {
              throw new Error(`Biến thể "${cardColor} - Size ${sizeName}" đang bị trùng lặp.`);
            }
            seenVariantKeys.add(key);
            hasPositiveStock ||= qty > 0;
            const variantId = Number(inp.dataset.variantId || priceInp?.dataset.variantId || 0);
            variants.push({
              ...(variantId > 0 ? { id: variantId } : {}),
              size: sizeName, color: cardColor, stock: qty, ...(variantPrice ? { variantPrice } : {})
            });
          }
        }
      }

      if (variants.length === 0 || (!isEditing && !hasPositiveStock)) {
        throw new Error('Nhập tồn kho lớn hơn 0 cho ít nhất một biến thể màu / kích cỡ.');
      }

      const primaryColor = variants[0]?.color || 'Đen Tuyền';
      const imagesPayload = selectedImages.length > 0
        ? selectedImages.map(img => ({
          ...(img.imageData ? { imageData: img.imageData } : {}),
          ...(img.imageUrl ? { imageUrl: img.imageUrl } : {}),
          isThumbnail: img.isThumbnail
        }))
        : (isEditing ? [] : undefined);
      const singleImageData = imagesPayload ? undefined : await readImage();

      const data = {
        name,
        categoryId: Number(categoryId),
        origin,
        material,
        fit,
        lining,
        hardware,
        variants,
        attributes: collectDatabaseProductAttributes(form),
        color: primaryColor,
        description: document.getElementById('add-prod-desc').value.trim(),
        ...(imagesPayload ? { images: imagesPayload } : {}),
        ...(singleImageData ? { imageData: singleImageData } : {})
      };

      await Commerce.request(isEditing ? `/api/v1/products/${editId}` : '/api/v1/products', {
        method: isEditing ? 'PATCH' : 'POST',
        body: JSON.stringify(data)
      });
      window.closeAddProductModal();
      form.reset();
      delete form.dataset.mode;
      delete form.dataset.productId;
      const editIdInput = document.getElementById('admin-product-edit-id');
      if (editIdInput) editIdInput.value = '';
      renderCategoryAttributes();
      resetImage();
      window.loadAdminProducts();
      window.refreshAdminStats?.();
      await Commerce.notify(isEditing
        ? 'Đã cập nhật sản phẩm thành công với đầy đủ thuộc tính, hình ảnh và biến thể.'
        : 'Đã thêm sản phẩm mới thành công với đầy đủ thuộc tính, hình ảnh và biến thể!');
    } catch (error) {
      await Commerce.notify(error.message);
    }
    finally { delete form.dataset.submitting; button.disabled = false; button.innerHTML = label; }
  }
  let customerRequest = 0;
  async function customerDetails(id) {
    const requestId = ++customerRequest;
    try {
      const user = await Commerce.request(`/api/v1/users/profile?userId=${Number(id)}`);
      if (requestId !== customerRequest) return;
      const orders = user.orders || [];
      const membershipHistory = user.membershipHistory || [];
      const statusHistory = user.statusHistory || [];
      const isActive = user.is_active !== false && user.is_active !== 0;
      const fields = values => `<dl class="admin-detail-fields">${values.map(([name,value]) => `<dt>${esc(name)}</dt><dd>${text(value)}</dd>`).join('')}</dl>`;
      document.querySelector('#admin-customer-modal .commerce-close')?.click();
      void Commerce.dialog(`Hồ sơ khách hàng #${Number(user.id)}`, `<div class="customer-detail-grid">
        <section><h3>Thông tin cá nhân</h3>${fields([['Họ và tên',user.full_name],['Email',user.email],['Số điện thoại',user.phone],['Địa chỉ hồ sơ',user.address],['Vai trò',user.role_name],['Trạng thái', isActive ? 'Đang hoạt động' : `Đã khóa (${user.locked_reason || 'Không rõ lý do'})`],['Ngày tham gia',date(user.created_at)]])}</section>
        <section><h3>Hội viên & mua hàng</h3>${fields([['Hạng VIP',user.vip_tier],['Hạng sàn cố định',user.vip_tier_floor || 'Không'],['Điểm VIP',user.vip_points],['Chi tiêu theo hồ sơ',money(user.total_spent)],['Tổng số đơn',orders.length],['Đơn đã hủy',orders.filter(o=>o.status==='CANCELLED').length]])}</section></div>
        <section class="customer-order-history"><h3>Lịch sử đơn hàng (${orders.length})</h3>${orders.length ? orders.map(order => `<details><summary><strong>${esc(order.order_code)}</strong> · ${esc(status(order.status))} · ${money(order.total_amount)}</summary><dl class="admin-detail-fields"><dt>Ngày đặt</dt><dd>${esc(date(order.created_at))}</dd><dt>Số điện thoại nhận</dt><dd>${text(order.phone_number)}</dd><dt>Địa chỉ nhận</dt><dd>${text(order.shipping_address)}</dd><dt>Thanh toán</dt><dd>${text(order.payment_method)} / ${text(order.payment_status)}</dd></dl></details>`).join('') : '<p>Chưa có đơn hàng.</p>'}</section>
        <section class="customer-order-history"><h3>Lịch sử điều chỉnh hạng (${membershipHistory.length})</h3>${membershipHistory.length ? membershipHistory.map(m => `<details><summary><strong>${esc(m.from_tier)} → ${esc(m.to_tier)}</strong> · ${esc(date(m.changed_at))}</summary><dl class="admin-detail-fields"><dt>Người chỉnh</dt><dd>${text(m.updated_by_name)}</dd><dt>Lý do</dt><dd>${text(m.reason)}</dd></dl></details>`).join('') : '<p>Chưa có điều chỉnh hạng.</p>'}</section>
        <section class="customer-order-history"><h3>Lịch sử khóa / mở khóa (${statusHistory.length})</h3>${statusHistory.length ? statusHistory.map(s => `<details><summary><strong>${esc(s.action === 'LOCKED' ? 'Khóa tài khoản' : 'Mở khóa tài khoản')}</strong> · ${esc(date(s.acted_at))}</summary><dl class="admin-detail-fields"><dt>Người thực hiện</dt><dd>${text(s.acted_by_name)}</dd><dt>Lý do</dt><dd>${text(s.reason)}</dd><dt>Gửi Gmail</dt><dd>${s.email_sent ? 'Đã gửi thành công' : 'Chưa gửi'}</dd></dl></details>`).join('') : '<p>Chưa có lịch sử khóa/mở khóa.</p>'}</section>`, '', form => {
          const overlay = form.closest('.commerce-overlay'); overlay.id='admin-customer-modal';
          overlay.querySelector('.commerce-dialog').classList.add('admin-wide-dialog');
        });
    } catch (error) { await Commerce.notify(error.message); }
  }
  let invoiceRequest = 0;
  let printFrame;
  function printInvoice(article, button) {
    if (printFrame) return;
    button.disabled = true;
    const frame = document.createElement('iframe');
    printFrame = frame;
    frame.id='admin-invoice-print-frame';
    frame.title='Bản in hóa đơn';
    frame.style.cssText='position:fixed;width:0;height:0;border:0;bottom:0;left:0;';
    const cleanup = () => { if (printFrame === frame) printFrame = null; frame.remove(); if(button.isConnected)button.disabled=false; };
    frame.onload = () => {
      if (!button.isConnected) { cleanup(); return; }
      frame.contentWindow.addEventListener('afterprint', cleanup, {once:true});
      frame.contentWindow.focus(); frame.contentWindow.print();
    };
    frame.srcdoc = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Hóa đơn đơn hàng</title><style>@page{size:A4;margin:12mm}body{font:12px Arial,sans-serif;color:#222;margin:0}h1{font-size:22px}h2{font-size:16px}table{width:100%;border-collapse:collapse;margin:18px 0}th,td{padding:9px 5px;border-bottom:1px solid #ddd;text-align:left}thead{display:table-header-group}tr{break-inside:avoid}dl{display:grid;grid-template-columns:160px 1fr;gap:8px}dd{margin:0}footer{margin-top:25px}.invoice-totals{text-align:right}.invoice-totals p{margin:7px 0}</style></head><body>${article.outerHTML}</body></html>`;
    document.body.append(frame);
    return cleanup;
  }
  async function invoice(id) {
    const requestId = ++invoiceRequest;
    try {
      const order = await Commerce.request(`/api/v1/orders/${Number(id)}`);
      if (requestId !== invoiceRequest) return;
      document.querySelector('#admin-invoice-modal .commerce-close')?.click();
      let cleanup;
      await Commerce.dialog(`Hóa đơn ${order.orderCode}`, `<article class="invoice-document" id="printable-invoice-content"><header><h1>AURALIÈ HAUTE COUTURE</h1><h2>Hóa đơn đơn hàng ${esc(order.orderCode)}</h2></header>
        <dl class="admin-detail-fields"><dt>Ngày đặt hàng</dt><dd>${esc(date(order.createdAt))}</dd><dt>Người đặt (hồ sơ)</dt><dd>${text(order.customerName)}</dd><dt>Số điện thoại nhận</dt><dd>${text(order.phoneNumber)}</dd><dt>Địa chỉ nhận hàng</dt><dd>${text(order.shippingAddress)}</dd><dt>Thanh toán</dt><dd>${text(order.paymentMethod)} / ${text(order.paymentStatus)}</dd><dt>Trạng thái đơn</dt><dd>${esc(status(order.status))}</dd></dl>
        <div class="invoice-table-wrap"><table><thead><tr><th>Sản phẩm</th><th>Size / Màu</th><th>Mã unit</th><th>SL</th><th>Đơn giá</th><th>Thành tiền</th></tr></thead><tbody>${order.items.map(item=>`<tr><td>${esc(item.productName)}</td><td>${esc(item.size || '—')} / ${esc(item.color || '—')}</td><td>${(item.unitAssignments || []).map(unit=>esc(unit.unit_code)).join('<br>') || '—'}</td><td>${Number(item.quantity)}</td><td>${money(item.price)}</td><td>${money(Number(item.price)*Number(item.quantity))}</td></tr>`).join('')}</tbody></table></div>
        <div class="invoice-totals"><p>Tạm tính: <strong>${money(order.items.reduce((sum,item)=>sum+Number(item.price)*Number(item.quantity),0))}</strong></p><p>Giảm giá: ${money(order.discountAmount)}</p><p>Phí giao hàng: ${money(order.shippingFee)}</p><p>Tổng thanh toán: <strong>${money(order.totalAmount)}</strong></p></div><footer>Cảm ơn quý khách đã mua sắm tại AURALIÈ.</footer></article>
        <button type="button" class="btn-primary-luxury" id="admin-print-invoice">In / Tải PDF hóa đơn</button>`, '', form => {
          const overlay=form.closest('.commerce-overlay'); overlay.id='admin-invoice-modal';
          overlay.querySelector('.commerce-dialog').classList.add('admin-wide-dialog');
          form.querySelector('#admin-print-invoice').onclick=()=>{cleanup=printInvoice(form.querySelector('.invoice-document'),form.querySelector('#admin-print-invoice')) || cleanup;};
        });
      cleanup?.();
    } catch (error) { await Commerce.notify(error.message); }
  }
  window.renderCategoryAttributes = renderCategoryAttributes;
  window.AdminUI = { escape:esc, productRows, stockCell, toggleProductVisibility, readImage, resetImage, setProductImages, addProduct, customerDetails, invoice, loadProductsData, productLoadError, adjustStock, importBatch, renderCategoryAttributes, clearProductValidation, clearProductFieldError, normalizeProductQuantity };
})();
