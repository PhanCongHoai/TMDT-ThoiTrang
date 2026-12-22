(() => {
  const currency = value => Number(value).toLocaleString('en-US', { maximumFractionDigits: 0 }) + ' ₫';
  const number = value => Number(value).toLocaleString('en-US');
  const labels = {
    PENDING: 'Đang chờ kho xác nhận', CONFIRMED: 'Đã xác nhận', PROCESSING: 'Kho đang xử lý',
    SHIPPED: 'Đang giao hàng', COMPLETED: 'Đã hoàn thành', CANCELLED: 'Đã hủy'
  };
  const status = (value, order) => value === 'PENDING' && order.payment_method === 'SEPAY_QR' && order.payment_status !== 'PAID'
    ? 'Chờ thanh toán' : labels[value] || value;

  async function request(path, options = {}) {
    try {
      return await Commerce.request(path, { ...options, signal: AbortSignal.timeout(12000) });
    } catch (error) {
      if (error.name === 'TimeoutError') throw new Error('Máy chủ phản hồi quá lâu. Vui lòng thử lại.');
      if (error instanceof TypeError) throw new Error('Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.');
      throw error;
    }
  }

  const get = (path, params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(path + (query ? '?' + query : ''));
  };

  async function orders(params = {}) {
    const query = new URLSearchParams({
      page: String(Math.max(1, Number(params.page) || 1)),
      limit: String(Math.max(1, Number(params.limit) || 10))
    });
    if (params.search) query.set('search', params.search);
    if (params.status && params.status !== 'ALL') query.set('status', params.status);
    if (params.paymentStatus) query.set('paymentStatus', params.paymentStatus);
    if (params.paymentMethod) query.set('paymentMethod', params.paymentMethod);
    if (params.startDate) query.set('startDate', params.startDate);
    if (params.endDate) query.set('endDate', params.endDate);
    return request(`/api/v1/orders?${query.toString()}`, { responseEnvelope: true });
  }

  let charts = [];
  let loadVersion = 0;
  async function load() {
    const version = ++loadVersion;
    const feedback = document.getElementById('admin-overview-status');
    feedback.textContent = 'Đang tải báo cáo…';
    try {
      const year = new Date().getFullYear();
      const [data, report] = await Promise.all([get('/api/v1/admin/stats'), get('/api/v1/admin/revenue', {
        period: 'month', from: year + '-01-01', to: year + '-12-31'
      })]);
      if (version !== loadVersion) return;
      const values = {
        'kpi-revenue': currency(data.totalRevenue), 'kpi-orders': number(data.totalOrders) + ' đơn',
        'kpi-pending-orders': number(data.pendingOrders) + ' đơn chờ thanh toán hoặc xác nhận',
        'kpi-products': number(data.totalStock) + ' sản phẩm', 'kpi-active-products': number(data.totalProducts) + ' mẫu',
        'kpi-reviews': data.avgRating === null ? 'Chưa có đánh giá' : number(data.avgRating) + ' / 5 ★',
        'kpi-review-count': number(data.totalReviews) + ' đánh giá'
      };
      for (const [id, value] of Object.entries(values)) document.getElementById(id).textContent = value;
      feedback.textContent = '';
      charts.forEach(chart => chart.destroy());
      const months = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, '0'));
      const monthly = new Map(report.timeline.map(row => [row.period.slice(5, 7), row.revenue]));
      const categories = report.categories.filter(row => Number(row.revenue) > 0);
      const total = categories.reduce((sum, row) => sum + Number(row.revenue), 0);
      const palette = ['#303030', '#c9a24d', '#795548', '#2e7d32', '#8256a3', '#407a8e'];
      const canvas = document.getElementById('categoryPieChart');
      const legend = document.getElementById('category-pie-legend');
      const empty = document.getElementById('category-pie-empty');
      const percent = amount => (Number(amount) / total).toLocaleString('vi-VN', { style: 'percent', maximumFractionDigits: 1 });
      canvas.hidden = !total;
      empty.hidden = Boolean(total);
      legend.replaceChildren(...categories.map((row, index) => {
        const item = document.createElement('li');
        const swatch = document.createElement('span');
        swatch.style.backgroundColor = palette[index % palette.length];
        swatch.setAttribute('aria-hidden', 'true');
        item.append(swatch, row.category + ' · ' + percent(row.revenue));
        return item;
      }));
      if (!window.Chart) return;
      charts = [
        new Chart(document.getElementById('revenueChart'), { type: 'bar',
          data: { labels: months.map(month => 'T' + Number(month)),
            datasets: [{ label: 'Doanh thu (₫)', data: months.map(month => monthly.get(month) || 0), backgroundColor: '#c9a24d' }] },
          options: { responsive: true, maintainAspectRatio: false } })
      ];
      if (total) charts.push(new Chart(canvas, { type: 'doughnut',
        data: { labels: categories.map(row => row.category),
          datasets: [{ data: categories.map(row => Number(row.revenue)), backgroundColor: palette }] },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { display: false }, tooltip: { callbacks: {
            label: context => `${context.label}: ${currency(context.raw)} (${percent(context.raw)})`
          } } }
        }
      }));
    } catch (error) {
      if (version !== loadVersion) return;
      feedback.textContent = 'Không tải được báo cáo tổng quan.';
      if (await Commerce.dialog('Không tải được báo cáo', `<p>${Commerce.escape(error.message)}</p>`, 'Thử lại')) void load();
    }
  }

  function table(headers, rows, renderAction) {
    if (!rows.length) return '<p>Chưa có dữ liệu phù hợp.</p>';
    return `<div class="table-responsive-wrapper"><table class="admin-table"><thead><tr>
      ${headers.map(header => `<th scope="col">${Commerce.escape(header)}</th>`).join('')}${renderAction ? '<th scope="col">Thao tác</th>' : ''}</tr></thead><tbody>
      ${rows.map((row, index) => `<tr>${row.map(cell => `<td>${Commerce.escape(cell)}</td>`).join('')}${renderAction ? `<td>${renderAction(index)}</td>` : ''}</tr>`).join('')}
      </tbody></table></div>`;
  }

  function periodName(period, date) {
    const [year, month, day] = date.split('-');
    if (period === 'year') return year;
    if (period === 'quarter') return `Quý ${Math.ceil(Number(month) / 3)}/${year}`;
    if (period === 'month') return `${month}/${year}`;
    if (period === 'week') {
      const end = new Date(date + 'T00:00:00Z');
      end.setUTCDate(end.getUTCDate() + 6);
      return `${day}/${month}/${year} – ${end.toLocaleDateString('vi-VN', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' })}`;
    }
    return `${day}/${month}/${year}`;
  }

  function renderReport(view, content, setup) {
    const page = document.querySelector(`#tab-sec-${view}`);
    if (!page) return;
    page.innerHTML = '<form class="admin-page-report">' + content + '</form>';
    setup(page.querySelector('form'));
  }

  let revenueCharts = [];
  let revenueStreamController = null;
  let revenueRefreshTimer = null;
  function destroyRevenueCharts() {
    revenueCharts.forEach(chart => chart.destroy());
    revenueCharts = [];
  }

  function toIsoDay(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function compactCurrency(value) {
    const num = Number(value) || 0;
    if (Math.abs(num) >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, '')} tỷ`;
    if (Math.abs(num) >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')} tr`;
    if (Math.abs(num) >= 1_000) return `${Math.round(num / 1_000)}k`;
    return String(num);
  }

  function shareBar(amount, total) {
    const ratio = total > 0 ? Math.max(0, Math.min(100, (Number(amount) / total) * 100)) : 0;
    const label = total > 0
      ? (Number(amount) / total).toLocaleString('vi-VN', { style: 'percent', maximumFractionDigits: 1 })
      : '0%';
    return `<span class="rev-share-track" aria-hidden="true"><span class="rev-share-fill" style="width:${ratio.toFixed(1)}%"></span></span><span>${Commerce.escape(label)}</span>`;
  }

  function setRevenueLiveStatus(status, color = '#047857') {
    const statusEl = document.querySelector('[data-revenue-live-status]');
    if (!statusEl) return;
    statusEl.textContent = status;
    statusEl.style.color = color;
  }

  async function connectRevenueStream(refresh, form) {
    revenueStreamController?.abort();
    revenueStreamController = new AbortController();
    const token = sessionStorage.getItem('auralie_token') || '';
    if (!token) return;

    try {
      const response = await fetch('/api/v1/admin/revenue/stream', {
        headers: { Authorization: `Bearer ${token}` },
        signal: revenueStreamController.signal
      });
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);

      setRevenueLiveStatus('● Realtime đang kết nối');
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (form.isConnected) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split('\n\n');
        buffer = frames.pop() || '';
        for (const frame of frames) {
          const eventName = frame.split('\n').find(line => line.startsWith('event:'))?.slice(6).trim();
          if (eventName !== 'revenue_changed') continue;
          setRevenueLiveStatus(`● Có giao dịch mới · ${Commerce.formatVietnamTime(new Date())}`);
          clearTimeout(revenueRefreshTimer);
          revenueRefreshTimer = setTimeout(() => {
            if (form.isConnected) void refresh({ live: true });
          }, 350);
        }
      }
      if (form.isConnected && !revenueStreamController.signal.aborted) throw new Error('Kết nối realtime đã đóng');
    } catch (error) {
      if (error.name === 'AbortError' || !form.isConnected) return;
      setRevenueLiveStatus('● Đang kết nối lại realtime…', '#92400e');
      setTimeout(() => {
        if (form.isConnected) void connectRevenueStream(refresh, form);
      }, 4000);
    }
  }

  function summaryCards(items) {
    return '<div class="rev-kpi-grid">' + items.map(([label, value, note]) =>
      `<div class="rev-kpi-card">
        <span class="rev-kpi-label">${Commerce.escape(label)}</span>
        <strong class="rev-kpi-value">${currency(value)}</strong>
        <span class="rev-kpi-sub">${Commerce.escape(note)}</span>
      </div>`).join('') + '</div>';
  }

  function revenueUrl(filters, detail) {
    const query = new URLSearchParams({ view: 'revenue', ...filters });
    if (detail) query.set('detail', detail);
    return Commerce.escape('admin.html?' + query.toString());
  }

  function openRevenueDetail(detail, filters) {
    const titles = { refunds: 'Hoàn tiền đã chuyển', net: 'Doanh thu thuần theo đơn hoàn tất', aov: 'Giá trị ròng trung bình mỗi đơn' };
    const date = value => value ? Commerce.formatVietnamDate(value) : '—';
    const range = [filters.from && 'Từ ' + filters.from, filters.to && 'đến ' + filters.to,
      filters.productId && 'Sản phẩm #' + filters.productId].filter(Boolean).join(' · ');
    renderReport('revenue', `
      <a class="review-pill admin-action-link" href="${revenueUrl(filters)}">← Quay lại báo cáo doanh thu</a>
      <h3 class="report-detail-title">${titles[detail]}</h3>
      <p class="admin-muted">${Commerce.escape(range || 'Tất cả thời gian')}</p>
      <div data-report-output aria-live="polite"></div>`, form => {
      const output = form.querySelector('[data-report-output]');
      async function refresh(page = 1) {
        output.innerHTML = '<p role="status">Đang tải chi tiết…</p>';
        try {
          const params = { ...filters, page, limit: 10, detail };
          if (detail === 'refunds') params.status = 'CONFIRMED';
          const data = await get('/api/v1/admin/reports/refunds', params);
          const s = data.summary;
          const count = data.byPeriod.reduce((sum, row) => sum + Number(row.order_count), 0);
          const net = s.netRevenueAfterRefund;
          const average = count ? Math.round(net / count) : 0;
          let html, pagination, unit;
          if (detail === 'refunds') {
            html = `<p class="report-equation">${number(s.confirmedRefundCount)} khoản đã hoàn · ${currency(s.confirmedRefundTotal)}</p>`
              + table(['Mã hoàn', 'Mã đơn', 'Dòng hàng', 'Ngày hoàn', 'Số tiền', 'Lý do'],
                data.records.map(r => [r.refund_code, r.order_code, r.item_name, date(r.refunded_at), currency(r.amount), r.reason]));
            pagination = data.pagination;
            unit = 'khoản hoàn';
          } else if (detail === 'net') {
            html = summaryCards([['Doanh thu hoàn tất', s.grossRevenue, number(count) + ' đơn hoàn tất'],
              ['Hoàn được khấu trừ', s.recognizedRefundTotal, 'Khoản hoàn đã xác nhận của đơn hoàn tất'],
              ['Doanh thu thuần', net, 'Doanh thu hoàn tất trừ hoàn được khấu trừ']])
              + '<p class="admin-muted">Doanh thu tính theo ngày hoàn tất. Khoản hoàn tính theo ngày xác nhận, kể cả khi đơn hoàn tất trước kỳ lọc.</p>'
              + table(['Mã đơn', 'Hoàn tất trong kỳ', 'Doanh thu', 'Lần hoàn gần nhất trong kỳ', 'Khấu trừ', 'Thuần'],
                data.orderDetail.rows.map(r => [r.order_code, date(r.completed_at), currency(r.booked), date(r.last_refund), currency(r.deducted), currency(r.booked - r.deducted)]));
            pagination = data.orderDetail.pagination;
            unit = 'đơn hàng';
          } else {
            html = `<p class="report-equation">Doanh thu thuần ÷ Số đơn hoàn tất<br>${count
              ? currency(net) + ' ÷ ' + number(count) + ' = ' + currency(average) + ' / đơn'
              : 'Chưa có đơn hoàn tất trong kỳ.'}</p>`
              + table(['Kỳ', 'Doanh thu thuần', 'Đơn hoàn tất', 'Trung bình mỗi đơn'],
                data.byPeriod.map(r => [periodName(filters.period, r.period), currency(r.net_revenue), number(r.order_count),
                  r.order_count ? currency(Math.round(r.net_revenue / r.order_count)) : '—']));
          }
          output.innerHTML = html + '<div data-detail-pages></div>';
          Commerce.renderPagination(output.querySelector('[data-detail-pages]'), pagination, refresh, unit);
        } catch (error) {
          output.innerHTML = `<p role="alert">${Commerce.escape(error.message)}</p><button type="button" class="review-pill">Thử lại</button>`;
          output.querySelector('button').onclick = () => refresh(page);
        }
      }
      void refresh();
    });
  }

  function openRevenue() {
    const query = new URLSearchParams(location.search);
    const filters = {};
    for (const key of ['from', 'to', 'period', 'productId']) {
      if (query.get(key)) filters[key] = query.get(key);
    }
    const detail = query.get('detail');
    if (['refunds', 'net', 'aov'].includes(detail)) return openRevenueDetail(detail, filters);
    revenueStreamController?.abort();
    clearTimeout(revenueRefreshTimer);
    const today = Commerce.formatVietnamDateKey(new Date());
    renderReport('revenue', `
      <div class="rev-dashboard-top">
        <div>
          <h3 style="font-family:var(--font-serif);font-size:1.3rem;margin:0 0 0.25rem 0;">
            <i class="fa-solid fa-chart-line" style="color:var(--accent-gold);"></i> Doanh Thu Chi Tiết & Hiệu Suất Kinh Doanh
          </h3>
          <p style="margin:0;font-size:0.82rem;color:var(--text-muted);">Ghi nhận doanh thu theo ngày hoàn tất đơn, sau giảm giá và các khoản hoàn được xác nhận.</p>
          <span data-revenue-live-status style="display:inline-block;margin-top:.4rem;font-size:.76rem;color:#047857;font-weight:600;">● Đang kết nối realtime…</span>
        </div>
        <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
          <a class="review-pill admin-action-link" href="admin.html?view=cash-flow"><i class="fa-solid fa-money-bill-transfer"></i> Dòng tiền</a>
          <a class="review-pill admin-action-link" href="admin.html?view=refunds"><i class="fa-solid fa-rotate-left"></i> Hoàn tiền</a>
        </div>
      </div>

      <section class="rev-filter-card" aria-label="Bộ lọc báo cáo doanh thu">
      <div class="rev-preset-bar" role="group" aria-label="Chọn nhanh khoảng thời gian">
        <span style="font-size:0.78rem;color:var(--text-muted);font-weight:600;">Nhanh:</span>
        <button type="button" class="rev-preset-btn" data-preset="7d">7 ngày qua</button>
        <button type="button" class="rev-preset-btn" data-preset="month">Tháng này</button>
        <button type="button" class="rev-preset-btn" data-preset="quarter">Quý này</button>
        <button type="button" class="rev-preset-btn" data-preset="year">Năm nay</button>
        <button type="button" class="rev-preset-btn active" data-preset="all">Tất cả thời gian</button>
      </div>

      <div class="admin-report-filters">
        <label>Từ ngày<input type="date" name="from" max="${today}"></label>
        <label>Đến ngày<input type="date" name="to" max="${today}"></label>
        <label>Nhóm theo<select name="period"><option value="day">Ngày</option><option value="week">Tuần</option><option value="month" selected>Tháng</option><option value="quarter">Quý</option><option value="year">Năm</option></select></label>
        <label>Sản phẩm<select name="productId"><option value="">Tất cả sản phẩm</option></select></label>
      </div>
      <p class="rev-filter-note"><i class="fa-solid fa-circle-info"></i> Khoảng thời gian đã chọn được áp dụng đồng thời cho báo cáo theo thời gian, sản phẩm và khách hàng.</p>
      <p data-rev-filter-validation role="alert" aria-live="polite" hidden style="margin:.55rem 0 0;color:#b91c1c;font-size:.78rem;font-weight:600;"></p>
      <div style="display:flex;gap:.5rem;flex-wrap:wrap;margin:.65rem 0 0;">
        <button type="button" class="btn-primary-luxury" data-report-filter><i class="fa-solid fa-filter"></i> Lọc doanh thu</button>
        <button type="button" class="review-pill" data-report-export><i class="fa-solid fa-file-csv"></i> Tải báo cáo CSV (Server)</button>
      </div>
      <div data-rev-tabs-slot class="rev-tabs-slot" role="tablist" aria-label="Chi tiết doanh thu"></div>
      </section>
      <div data-report-output aria-live="polite"></div>`, form => {
      const output = form.querySelector('[data-report-output]');
      const filter = form.querySelector('[data-report-filter]');
      const exportBtn = form.querySelector('[data-report-export]');
       const validation = form.querySelector('[data-rev-filter-validation]');
      const picker = form.elements.productId;
      if (filters.productId) picker.add(new Option('#' + filters.productId, filters.productId));
      for (const [key, value] of Object.entries(filters)) form.elements[key].value = value;
      const presetButtons = [...form.querySelectorAll('.rev-preset-btn')];
      if (filters.from || filters.to) presetButtons.forEach(button => button.classList.remove('active'));
      let appliedFilters;
      let activeBreakdownTab = 'period';
       let loading = false;

       function syncRevenueDateConstraints() {
         const fromInput = form.elements.from;
         const toInput = form.elements.to;
         const from = fromInput.value;
         const to = toInput.value;
         const currentDay = Commerce.formatVietnamDateKey(new Date());

         // Không cho chọn ngày tương lai; mỗi ô cũng khóa theo giá trị của ô còn lại.
         fromInput.max = to && to < currentDay ? to : currentDay;
         toInput.min = from || '';
         toInput.max = currentDay;

         let message = '';
         if (from && from > currentDay) {
           message = 'Ngày bắt đầu không được lớn hơn ngày hiện tại.';
         } else if (to && to > currentDay) {
           message = 'Ngày kết thúc không được lớn hơn ngày hiện tại.';
         } else if (from && to && from > to) {
           message = 'Ngày bắt đầu không được lớn hơn ngày kết thúc.';
         }

         fromInput.setCustomValidity(message);
         toInput.setCustomValidity(message);
         validation.hidden = !message;
         validation.textContent = message;
         filter.disabled = loading || Boolean(message);
         return !message;
       }

      presetButtons.forEach(btn => {
        btn.addEventListener('click', () => {
          presetButtons.forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
           const now = new Date(`${Commerce.formatVietnamDateKey(new Date())}T12:00:00`);
          const preset = btn.dataset.preset;
          if (preset === '7d') {
            const start = new Date(now);
            start.setDate(start.getDate() - 6);
            form.elements.from.value = toIsoDay(start);
            form.elements.to.value = toIsoDay(now);
            form.elements.period.value = 'day';
          } else if (preset === 'month') {
            form.elements.from.value = toIsoDay(new Date(now.getFullYear(), now.getMonth(), 1));
            form.elements.to.value = toIsoDay(now);
            form.elements.period.value = 'day';
          } else if (preset === 'quarter') {
            const qMonth = Math.floor(now.getMonth() / 3) * 3;
            form.elements.from.value = toIsoDay(new Date(now.getFullYear(), qMonth, 1));
            form.elements.to.value = toIsoDay(now);
            form.elements.period.value = 'month';
          } else if (preset === 'year') {
            form.elements.from.value = `${now.getFullYear()}-01-01`;
             // Năm hiện tại chưa kết thúc nên chỉ lọc đến ngày hôm nay.
             form.elements.to.value = toIsoDay(now);
            form.elements.period.value = 'month';
          } else {
            form.elements.from.value = '';
            form.elements.to.value = '';
            form.elements.period.value = 'month';
          }
           syncRevenueDateConstraints();
          void refresh();
        });
      });

       ['from', 'to'].forEach(field => {
         ['input', 'change'].forEach(eventName => form.elements[field]?.addEventListener(eventName, () => {
          presetButtons.forEach(b => b.classList.remove('active'));
           appliedFilters = null;
           exportBtn.disabled = true;
           syncRevenueDateConstraints();
         }));
       });
       form.elements.period?.addEventListener('change', () => {
         presetButtons.forEach(b => b.classList.remove('active'));
         appliedFilters = null;
         exportBtn.disabled = true;
      });

      async function refresh({ live = false } = {}) {
         if (!syncRevenueDateConstraints()) {
           appliedFilters = null;
           exportBtn.disabled = true;
           return;
         }
        const params = Object.fromEntries([...new FormData(form)].filter(([, value]) => value));
        appliedFilters = null;
         loading = true;
        filter.disabled = true;
        exportBtn.disabled = true;
        destroyRevenueCharts();
        if (!live) output.innerHTML = '<p role="status" style="padding:1rem 0;"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải dữ liệu doanh thu…</p>';
        try {
          const [report, refundView] = await Promise.all([
            get('/api/v1/admin/revenue', params),
            get('/api/v1/admin/reports/refunds', params)
          ]);
          picker.replaceChildren(new Option('Tất cả sản phẩm', ''), ...report.options.map(item => new Option(item.name, item.id)));
          picker.value = params.productId || '';

          const sum = refundView.summary || {};
          const byPeriod = refundView.byPeriod || [];
          const byProduct = refundView.byProduct || [];
          const byCustomer = refundView.byCustomer || [];
          const categories = (report.categories || []).filter(c => Number(c.revenue) > 0);

          const grossRevenue = Number(sum.grossRevenue || 0);
          const refundedTotal = Number(sum.confirmedRefundTotal || 0);
          const pendingRefundTotal = Number(sum.pendingRefundTotal || 0);
          const approvedRefundTotal = Number(sum.approvedRefundTotal || 0);
          const recognizedRefundTotal = Number(sum.recognizedRefundTotal || 0);
          const netRevenue = Number(sum.netRevenueAfterRefund || 0);
          const totalOrders = byPeriod.reduce((acc, r) => acc + Number(r.order_count || 0), 0);
          const totalUnits = byPeriod.reduce((acc, r) => acc + Number(r.units || 0), 0);
          const refundRate = grossRevenue > 0 ? ((refundedTotal / grossRevenue) * 100).toFixed(1) : '0.0';
          const avgOrderValue = totalOrders > 0 ? Math.round(netRevenue / totalOrders) : 0;
          const totalCatRevenue = categories.reduce((acc, c) => acc + Number(c.revenue || 0), 0);
          const totalNetProduct = byProduct.reduce((acc, p) => acc + Math.max(0, Number(p.net_revenue || 0)), 0);
          const totalNetCustomer = byCustomer.reduce((acc, c) => acc + Math.max(0, Number(c.net_revenue || 0)), 0);
          const palette = ['#c9a24d', '#1f2937', '#795548', '#2e7d32', '#407a8e', '#8256a3'];

          const kpiHtml = `
            <div class="rev-kpi-grid">
              <a class="rev-kpi-card" href="${revenueUrl(params, 'refunds')}">
                <span class="rev-kpi-label">Hoàn tiền đã chuyển</span>
                <span class="rev-kpi-value" style="color:${refundedTotal > 0 ? '#b91c1c' : 'var(--primary-dark)'};">${currency(refundedTotal)}</span>
                <span class="rev-kpi-sub">${currency(pendingRefundTotal)} chờ duyệt · ${currency(approvedRefundTotal)} chờ chuyển · Tỷ lệ ${refundRate}%</span>
              </a>
              <a class="rev-kpi-card is-highlight" href="${revenueUrl(params, 'net')}">
                <span class="rev-kpi-label">Doanh thu thuần (đơn hoàn tất)</span>
                <span class="rev-kpi-value">${currency(netRevenue)}</span>
                <span class="rev-kpi-sub">Đã trừ ${currency(recognizedRefundTotal)} hoàn trên đơn hoàn tất · ${number(totalUnits)} sản phẩm</span>
              </a>
              <a class="rev-kpi-card" href="${revenueUrl(params, 'aov')}">
                <span class="rev-kpi-label">Giá trị ròng / Đơn (AOV)</span>
                <span class="rev-kpi-value">${currency(avgOrderValue)}</span>
                <span class="rev-kpi-sub">Trung bình mỗi đơn hoàn tất</span>
              </a>
            </div>
          `;

          const chartsHtml = `
            <div class="rev-charts-grid">
              <div class="rev-chart-card">
                <h4><i class="fa-solid fa-chart-column" style="color:var(--accent-gold);"></i> Xu hướng Doanh thu sau hoàn, Hoàn tiền & Số đơn</h4>
                ${byPeriod.length
                  ? '<div class="rev-chart-wrap"><canvas id="rev-exec-trend-chart" role="img" aria-label="Biểu đồ xu hướng doanh thu theo kỳ"></canvas></div>'
                  : '<p style="color:var(--text-muted);margin:1rem 0;">Chưa có dữ liệu kỳ phù hợp để vẽ biểu đồ.</p>'}
              </div>
              <div class="rev-chart-card">
                <h4><i class="fa-solid fa-chart-pie" style="color:var(--accent-gold);"></i> Tỷ trọng theo Danh mục</h4>
                ${totalCatRevenue > 0
                  ? `<div class="rev-chart-wrap" style="height:190px;"><canvas id="rev-exec-category-chart" role="img" aria-label="Biểu đồ doanh thu theo danh mục"></canvas></div>
                     <ul class="category-pie-legend" style="margin-top:0.4rem;">
                       ${categories.map((cat, idx) => {
                         const pct = ((Number(cat.revenue) / totalCatRevenue) * 100).toFixed(1);
                         return `<li><span style="background:${palette[idx % palette.length]};"></span>${Commerce.escape(cat.category)} · ${pct}% (${currency(cat.revenue)})</li>`;
                       }).join('')}
                     </ul>`
                  : '<p style="color:var(--text-muted);margin:1rem 0;">Chưa có doanh thu danh mục trong khoảng lọc.</p>'}
              </div>
            </div>
          `;

          const periodTableHtml = byPeriod.length
            ? `<div class="table-responsive-wrapper"><table class="admin-table">
                <thead><tr>
                  <th>Kỳ</th><th>Đơn hoàn tất</th><th>Số lượng</th><th>Doanh thu hoàn tất</th><th>Hoàn tiền tất cả đơn</th><th>Sau hoàn đơn hoàn tất</th><th>Tỷ trọng</th>
                </tr></thead>
                <tbody>
                  ${byPeriod.map(row => `<tr>
                    <td><strong>${Commerce.escape(periodName(params.period || 'month', row.period))}</strong></td>
                    <td>${number(row.order_count)}</td>
                    <td>${number(row.units)}</td>
                    <td>${currency(row.booked_revenue)}</td>
                    <td style="color:${Number(row.refunded_amount) > 0 ? '#b91c1c' : 'inherit'};">${currency(row.refunded_amount)}</td>
                    <td><strong>${currency(row.net_revenue)}</strong></td>
                    <td>${shareBar(Math.max(0, Number(row.net_revenue || 0)), netRevenue)}</td>
                  </tr>`).join('')}
                </tbody>
              </table></div>`
            : '<p>Chưa có dữ liệu doanh thu theo kỳ phù hợp.</p>';

          const productTableHtml = byProduct.length
            ? `<div class="table-responsive-wrapper"><table class="admin-table">
                <thead><tr>
                  <th>Sản phẩm</th><th>SL bán</th><th>Doanh thu hoàn tất</th><th>Hoàn tiền tất cả đơn</th><th>Sau hoàn đơn hoàn tất</th><th>Đóng góp</th>
                </tr></thead>
                <tbody>
                  ${byProduct.map(row => `<tr>
                    <td><strong>${Commerce.escape(row.product_name || 'Chưa có chi tiết')}</strong></td>
                    <td>${number(row.units)}</td>
                    <td>${currency(row.booked_revenue)}</td>
                    <td style="color:${Number(row.refunded_amount) > 0 ? '#b91c1c' : 'inherit'};">${currency(row.refunded_amount)}</td>
                    <td><strong>${currency(row.net_revenue)}</strong></td>
                    <td>${shareBar(Math.max(0, Number(row.net_revenue || 0)), totalNetProduct)}</td>
                  </tr>`).join('')}
                </tbody>
              </table></div>`
            : '<p>Chưa có dữ liệu doanh thu theo sản phẩm phù hợp.</p>';

          const customerTableHtml = byCustomer.length
            ? `<div class="table-responsive-wrapper"><table class="admin-table">
                <thead><tr>
                  <th>Khách hàng</th><th>Số đơn</th><th>SL mua</th><th>Doanh thu hoàn tất</th><th>Hoàn tiền</th><th>Sau hoàn</th><th>Đóng góp</th>
                </tr></thead>
                <tbody>
                  ${byCustomer.map(row => `<tr>
                    <td>
                      <strong>${Commerce.escape(row.customer_name || 'Khách vãng lai')}</strong>
                      <small class="rev-customer-meta">${Commerce.escape(row.customer_email || row.customer_phone || 'Chưa có thông tin liên hệ')}</small>
                    </td>
                    <td>${number(row.order_count)}</td>
                    <td>${number(row.units)}</td>
                    <td>${currency(row.booked_revenue)}</td>
                    <td style="color:${Number(row.refunded_amount) > 0 ? '#b91c1c' : 'inherit'};">${currency(row.refunded_amount)}</td>
                    <td><strong>${currency(row.net_revenue)}</strong></td>
                    <td>${shareBar(Math.max(0, Number(row.net_revenue || 0)), totalNetCustomer)}</td>
                  </tr>`).join('')}
                </tbody>
              </table></div>`
            : '<p>Chưa có dữ liệu doanh thu theo khách hàng phù hợp.</p>';

          const breakdownTabsHtml = `
            <div class="rev-tabs-bar" role="tablist" aria-label="Chi tiết doanh thu">
              <button type="button" role="tab" class="rev-tab-btn ${activeBreakdownTab === 'period' ? 'active' : ''}" data-rev-tab="period" aria-selected="${activeBreakdownTab === 'period'}">
                Theo thời gian (${byPeriod.length})
              </button>
              <button type="button" role="tab" class="rev-tab-btn ${activeBreakdownTab === 'product' ? 'active' : ''}" data-rev-tab="product" aria-selected="${activeBreakdownTab === 'product'}">
                Theo sản phẩm (${byProduct.length})
              </button>
              <button type="button" role="tab" class="rev-tab-btn ${activeBreakdownTab === 'customer' ? 'active' : ''}" data-rev-tab="customer" aria-selected="${activeBreakdownTab === 'customer'}">
                Theo khách hàng (${byCustomer.length})
              </button>
            </div>
          `;
          const breakdownPanelsHtml = `
            <div data-rev-panel="period" ${activeBreakdownTab === 'period' ? '' : 'hidden'}>${periodTableHtml}</div>
            <div data-rev-panel="product" ${activeBreakdownTab === 'product' ? '' : 'hidden'}>${productTableHtml}</div>
            <div data-rev-panel="customer" ${activeBreakdownTab === 'customer' ? '' : 'hidden'}>${customerTableHtml}</div>
          `;

          const tabsSlot = form.querySelector('[data-rev-tabs-slot]');
          tabsSlot.innerHTML = breakdownTabsHtml;
          output.innerHTML = kpiHtml + chartsHtml + breakdownPanelsHtml;
          history.replaceState(history.state, '', '?' + new URLSearchParams({ view: 'revenue', ...params }));

          tabsSlot.querySelectorAll('[data-rev-tab]').forEach(tabBtn => {
            tabBtn.addEventListener('click', () => {
              activeBreakdownTab = tabBtn.dataset.revTab;
              tabsSlot.querySelectorAll('[data-rev-tab]').forEach(b => {
                const selected = b.dataset.revTab === activeBreakdownTab;
                b.classList.toggle('active', selected);
                b.setAttribute('aria-selected', String(selected));
              });
              output.querySelectorAll('[data-rev-panel]').forEach(panel => {
                panel.hidden = panel.dataset.revPanel !== activeBreakdownTab;
              });
            });
          });

          if (window.Chart) {
            const trendCanvas = document.getElementById('rev-exec-trend-chart');
            if (trendCanvas && byPeriod.length) {
              const trendLabels = byPeriod.map(r => periodName(params.period || 'month', r.period));
              revenueCharts.push(new Chart(trendCanvas, {
                type: 'bar',
                data: {
                  labels: trendLabels,
                  datasets: [
                    {
                      label: 'Doanh thu sau hoàn (₫)',
                      data: byPeriod.map(r => Number(r.net_revenue || 0)),
                      backgroundColor: '#c9a24d',
                      borderRadius: 6,
                      yAxisID: 'y'
                    },
                    {
                      label: 'Hoàn tiền (₫)',
                      data: byPeriod.map(r => Number(r.refunded_amount || 0)),
                      backgroundColor: 'rgba(185, 28, 28, 0.55)',
                      borderRadius: 6,
                      yAxisID: 'y'
                    },
                    {
                      type: 'line',
                      label: 'Số đơn hàng',
                      data: byPeriod.map(r => Number(r.order_count || 0)),
                      borderColor: '#1f2937',
                      backgroundColor: '#1f2937',
                      tension: 0.3,
                      pointRadius: 4,
                      yAxisID: 'yOrders'
                    }
                  ]
                },
                options: {
                  responsive: true,
                  maintainAspectRatio: false,
                  interaction: { mode: 'index', intersect: false },
                  scales: {
                    y: {
                      beginAtZero: true,
                      ticks: { callback: val => compactCurrency(val) }
                    },
                    yOrders: {
                      beginAtZero: true,
                      position: 'right',
                      grid: { drawOnChartArea: false },
                      ticks: { precision: 0 }
                    }
                  },
                  plugins: {
                    tooltip: {
                      callbacks: {
                        label: ctx => ctx.dataset.yAxisID === 'yOrders'
                          ? `${ctx.dataset.label}: ${number(ctx.raw)} đơn`
                          : `${ctx.dataset.label}: ${currency(ctx.raw)}`
                      }
                    }
                  }
                }
              }));
            }

            const catCanvas = document.getElementById('rev-exec-category-chart');
            if (catCanvas && totalCatRevenue > 0) {
              revenueCharts.push(new Chart(catCanvas, {
                type: 'doughnut',
                data: {
                  labels: categories.map(c => c.category),
                  datasets: [{
                    data: categories.map(c => Number(c.revenue)),
                    backgroundColor: palette
                  }]
                },
                options: {
                  responsive: true,
                  maintainAspectRatio: false,
                  cutout: '62%',
                  plugins: {
                    legend: { display: false },
                    tooltip: {
                      callbacks: {
                        label: ctx => {
                          const pct = ((Number(ctx.raw) / totalCatRevenue) * 100).toFixed(1);
                          return `${ctx.label}: ${currency(ctx.raw)} (${pct}%)`;
                        }
                      }
                    }
                  }
                }
              }));
            }
          }

          appliedFilters = params;
          setRevenueLiveStatus(`● Đã đồng bộ ${Commerce.formatVietnamTime(new Date())}`);
        } catch (error) {
          output.innerHTML = `<p>${Commerce.escape(error.message)}</p><button type="button" data-retry>Thử lại</button>`;
          output.querySelector('[data-retry]').onclick = refresh;
        } finally {
           loading = false;
           syncRevenueDateConstraints();
          exportBtn.disabled = !appliedFilters;
        }
      }
      exportBtn.onclick = async () => {
        if (!appliedFilters) return;
        const params = new URLSearchParams(appliedFilters);
        exportBtn.disabled = true;
        try {
          const response = await fetch('/api/v1/admin/reports/revenue/export?' + params.toString(), {
            headers: { Authorization: `Bearer ${sessionStorage.getItem('auralie_token') || ''}` },
            signal: AbortSignal.timeout(12000)
          });
          if (!response.ok) throw new Error(`Không thể tải báo cáo (HTTP ${response.status}).`);
          const blob = await response.blob();
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `Bao_cao_doanh_thu_AURALIE_${params.get('period') || 'month'}_${new Date().toISOString().slice(0, 10)}.csv`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          URL.revokeObjectURL(url);
        } catch (error) {
          void Commerce.notify(error.message);
        } finally { exportBtn.disabled = false; }
      };
      filter.onclick = refresh;
      form.onsubmit = event => {
        event.preventDefault();
        if (!filter.disabled) void refresh();
      };
      void refresh();
      void connectRevenueStream(refresh, form);
    });
  }

  function openCashFlow() {
    renderReport('cash-flow', `
      <p class="admin-muted">Tiền thực thu theo ngày giao dịch và các khoản hoàn đã xác nhận.</p>
      <div class="admin-report-filters">
        <label>Từ ngày<input type="date" name="from"></label>
        <label>Đến ngày<input type="date" name="to"></label>
        <label>Nhóm theo<select name="period"><option value="day">Ngày</option><option value="week">Tuần</option><option value="month" selected>Tháng</option><option value="quarter">Quý</option><option value="year">Năm</option></select></label>
        <label>Phương thức<select name="method"><option value="">Tất cả</option><option value="SEPAY_QR">SePay QR</option><option value="COD">COD</option></select></label>
      </div>
      <div class="report-actions"><button type="button" class="btn-primary-luxury" data-report-filter>Xem dòng tiền</button></div>
      <div data-report-output aria-live="polite"></div>`, form => {
      const output = form.querySelector('[data-report-output]');
      const filter = form.querySelector('[data-report-filter]');
      let cashFlowPage = 1;
      async function refresh(page = 1) {
        cashFlowPage = Math.max(1, Number(page) || 1);
        const params = {
          ...Object.fromEntries([...new FormData(form)].filter(([, value]) => value)),
          page: String(cashFlowPage),
          limit: '10'
        };
        filter.disabled = true;
        output.innerHTML = '<p role="status"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải dòng tiền…</p>';
        try {
          const data = await get('/api/v1/admin/reports/cash-flow', params);
          const s = data.summary;
          output.innerHTML = `${summaryCards([
            ['Tiền vào', s.cashIn, number(s.inCount) + ' giao dịch'],
            ['Tiền hoàn', s.cashOut, number(s.refundCount) + ' khoản hoàn'],
            ['Thu ròng', s.netCashFlow, 'Tiền vào trừ tiền hoàn']
          ])}
            <h3>Theo kỳ</h3>${table(['Kỳ', 'Tiền vào', 'Tiền hoàn', 'Thu ròng', 'Số GD vào'],
            data.timeline.map(r => [periodName(params.period || 'month', r.period), currency(r.cash_in), currency(r.cash_out), currency(r.net_cash_flow), r.in_count]))}
            <h3>Nhật ký gần đây</h3>${table(['Thời gian', 'Loại', 'Phương thức', 'Mã đơn', 'Mã giao dịch', 'Số tiền', 'Trạng thái'],
            data.entries.map(e => [new Date(e.occurred_at).toLocaleString('vi-VN'), e.entry_type, e.payment_method, e.order_code, e.transaction_code, currency(e.amount), e.entry_status]))}
            <div id="cash-flow-pagination" class="store-pagination-bar"></div>`;
          Commerce.renderPagination(output.querySelector('#cash-flow-pagination'), data.pagination, nextPage => void refresh(nextPage), 'giao dịch');
        } catch (error) {
          output.innerHTML = `<p>${Commerce.escape(error.message)}</p>`;
        } finally { filter.disabled = false; }
      }
      filter.onclick = () => void refresh(1);
      void refresh(1);
    });
  }

  function openReconciliation() {
    renderReport('reconciliation', `
      <p>Đối chiếu số tiền dự kiến từ phiên VietQR / đơn hàng với giao dịch SePay thực nhận và các khoản chưa khớp mã.</p>
      <div class="admin-report-filters">
        <label>Từ ngày<input type="date" name="from"></label>
        <label>Đến ngày<input type="date" name="to"></label>
        <label>Trạng thái<select name="status"><option value="ALL">Tất cả</option><option value="MATCHED">Khớp đủ</option><option value="UNDERPAID">Thiếu tiền</option><option value="OVERPAID">Thừa tiền</option><option value="LATE">Chuyển muộn</option><option value="EXPIRED">Hết hạn</option><option value="UNMATCHED">Chưa khớp mã</option></select></label>
      </div>
      <button type="button" class="btn-primary-luxury" data-report-filter>Đối soát</button>
      <div data-report-output aria-live="polite"></div>`, form => {
      const output = form.querySelector('[data-report-output]');
      const filter = form.querySelector('[data-report-filter]');
      let reconPage = 1;
      async function refresh(page = 1) {
        reconPage = Math.max(1, Number(page) || 1);
        const params = {
          ...Object.fromEntries([...new FormData(form)].filter(([, value]) => value)),
          page: String(reconPage),
          limit: '10'
        };
        filter.disabled = true;
        output.innerHTML = '<p role="status"><i class="fa-solid fa-spinner fa-spin"></i> Đang đối soát…</p>';
        try {
          const data = await get('/api/v1/admin/reports/payment-reconciliation', params);
          const s = data.summary;
          output.innerHTML = `<p><strong>Dự kiến:</strong> ${currency(s.totalExpected)} · <strong>Thực nhận:</strong> ${currency(s.totalReceived)} · <strong>Chênh lệch:</strong> ${currency(s.totalDiscrepancy)}</p>
            ${table(['Mã tham chiếu', 'Mã đơn', 'Nguồn', 'Dự kiến', 'Thực nhận', 'Chênh lệch', 'Trạng thái', 'Mã GD'],
            data.items.map(r => [r.reference_code, r.order_code || '—', r.record_source, currency(r.expected_amount), currency(r.received_amount), currency(r.discrepancy), r.reconciliation_status, r.transaction_codes || '—']),
            index => data.items[index].unmatched_id
              ? `<button type="button" class="admin-action-btn" data-reconcile-id="${Number(data.items[index].unmatched_id)}">Gắn vào đơn</button>` : '—')}
            <div id="reconciliation-pagination" class="store-pagination-bar"></div>`;
          output.querySelectorAll('[data-reconcile-id]').forEach(button => {
            button.onclick = async () => {
              const item = data.items.find(row => Number(row.unmatched_id) === Number(button.dataset.reconcileId));
              if (!item || button.disabled) return;
              const values = await Commerce.dialog('Gắn giao dịch SePay vào đơn', `
                <p>Giao dịch <strong>${Commerce.escape(item.reference_code)}</strong> trị giá <strong>${currency(item.received_amount)}</strong> sẽ được ghi nhận vào đơn.</p>
                <label>Mã đơn hàng<input name="orderCode" required maxlength="50" placeholder="VD: AUR-2026-0001"></label>`, 'Gắn giao dịch');
              if (!values?.orderCode) return;
              button.disabled = true;
              try {
                await request(`/api/v1/admin/reports/payment-reconciliation/unmatched/${Number(item.unmatched_id)}/resolve`, {
                  method: 'POST', body: JSON.stringify({ matchedStatus: 'MATCHED', matchedOrderCode: values.orderCode })
                });
                await refresh(reconPage);
                await Commerce.notify('Đã ghi nhận giao dịch và cập nhật trạng thái thanh toán của đơn.');
              } catch (error) { await Commerce.notify(error.message); }
              finally { button.disabled = false; }
            };
          });
          Commerce.renderPagination(output.querySelector('#reconciliation-pagination'), data.pagination, nextPage => void refresh(nextPage), 'bản ghi');
        } catch (error) {
          output.innerHTML = `<p>${Commerce.escape(error.message)}</p>`;
        } finally { filter.disabled = false; }
      }
      filter.onclick = () => void refresh(1);
      void refresh(1);
    });
  }

  function openRefundsModal() {
    renderReport('refunds', `
      <div class="admin-report-filters">
        <label>Từ ngày<input type="date" name="from"></label>
        <label>Đến ngày<input type="date" name="to"></label>
        <label>Trạng thái<select name="status"><option value="ALL">Tất cả</option><option value="PENDING">Chờ duyệt</option><option value="APPROVED">Đã duyệt - chờ chuyển</option><option value="CONFIRMED">Đã hoàn tiền</option><option value="REJECTED">Từ chối</option></select></label>
      </div>
      <div class="report-actions">
        <button type="button" class="btn-primary-luxury" data-report-filter>Xem hoàn tiền</button>
        <button type="button" class="review-pill" data-create-refund>+ Tạo yêu cầu hoàn tiền</button>
      </div>
      <div data-report-output aria-live="polite"></div>`, form => {
      const output = form.querySelector('[data-report-output]');
      const filter = form.querySelector('[data-report-filter]');
      const createButton = form.querySelector('[data-create-refund]');
      let refundsPage = 1;
      createButton.onclick = async () => {
        const values = await Commerce.dialog('Tạo yêu cầu hoàn tiền', `
          <div class="admin-refund-fields">
          <p>Chỉ tạo yêu cầu cho đơn đã thanh toán và đã chuyển sang trạng thái <strong>Đã hủy</strong>. Yêu cầu mới ở trạng thái <strong>Chờ duyệt</strong>.</p>
          <label>Mã đơn hàng<input name="orderId" type="number" min="1" required></label>
          <label>Số tiền hoàn<input name="amount" type="text" inputmode="numeric" data-format-number="thousands" min="1" step="1" required placeholder="Ví dụ: 7,900,000"></label>
          <label>Lý do<textarea name="reason" rows="4" maxlength="500" required placeholder="Nhập lý do hoàn tiền"></textarea></label>
          </div>`, 'Tạo yêu cầu');
        if (!values) return;
        try {
          await request('/api/v1/admin/reports/refunds', { method: 'POST', body: JSON.stringify({
            orderId: Number(values.orderId), amount: Number(values.amount), reason: values.reason, status: 'PENDING'
          }) });
          await refresh(refundsPage);
          await Commerce.notify('Đã tạo yêu cầu hoàn tiền ở trạng thái chờ duyệt.');
        } catch (error) { await Commerce.notify(error.message); }
      };
      async function refresh(page = 1) {
        refundsPage = Math.max(1, Number(page) || 1);
        const params = {
          ...Object.fromEntries([...new FormData(form)].filter(([, value]) => value)),
          page: String(refundsPage),
          limit: '10'
        };
        filter.disabled = true;
        try {
          const data = await get('/api/v1/admin/reports/refunds', params);
          const s = data.summary;
          output.innerHTML = `${summaryCards([
            ['Chờ duyệt', s.pendingRefundTotal, number(s.pendingRefundCount || 0) + ' yêu cầu'],
            ['Chờ chuyển tiền', s.approvedRefundTotal, number(s.approvedRefundCount || 0) + ' yêu cầu'],
            ['Đã hoàn', s.confirmedRefundTotal, number(s.confirmedRefundCount || 0) + ' yêu cầu']
          ])}
            <p style="font-size:.85rem;color:#6b5b4d">Quy trình: duyệt yêu cầu → admin chuyển khoản ngoài hệ thống → nhập mã giao dịch và xác nhận.</p>
            <h3>Lịch sử bản ghi hoàn</h3>${table(['Mã hoàn', 'Mã đơn', 'Dòng hàng', 'Số tiền', 'Lý do', 'Trạng thái', 'Người xử lý', 'Thời điểm'],
            data.records.map(r => [r.refund_code, r.order_code, r.item_name, currency(r.amount), r.reason,
              ({ PENDING: 'Chờ duyệt', APPROVED: 'Admin vui lòng chuyển hoàn tiền', CONFIRMED: 'Đã hoàn tiền', REJECTED: 'Từ chối' })[r.status] || r.status,
              r.processed_by_name || r.approved_by_name || '—', r.status === 'PENDING' || r.status === 'APPROVED' ? '—' : new Date(r.refunded_at).toLocaleString('vi-VN')]),
            index => {
              const record = data.records[index];
              if (!record) return '—';
              if (record.status === 'PENDING') return `<div class="refund-action-group"><button type="button" class="admin-action-btn refund-action-btn refund-approve-btn" data-refund-action="approve" data-refund-id="${Number(record.id)}">Duyệt</button><button type="button" class="admin-action-btn refund-action-btn refund-reject-btn" data-refund-action="reject" data-refund-id="${Number(record.id)}">Từ chối</button></div>`;
              if (record.status === 'APPROVED') return `<div class="refund-action-group"><button type="button" class="admin-action-btn refund-action-btn refund-confirm-btn" data-refund-action="confirm" data-refund-id="${Number(record.id)}">Admin vui lòng chuyển hoàn tiền</button></div>`;
              return '—';
            })}
            <div id="refunds-pagination" class="store-pagination-bar"></div>`;
          Commerce.renderPagination(output.querySelector('#refunds-pagination'), data.pagination, nextPage => void refresh(nextPage), 'bản ghi hoàn');
          output.querySelectorAll('[data-refund-action]').forEach(button => {
            button.onclick = async () => {
              const record = data.records.find(row => Number(row.id) === Number(button.dataset.refundId));
              if (!record || button.disabled) return;
              button.disabled = true;
              try {
                let values;
                if (button.dataset.refundAction === 'approve') {
                  values = await Commerce.dialog('Duyệt yêu cầu hoàn tiền', `<p>Duyệt khoản <strong>${currency(record.amount)}</strong> của đơn ${Commerce.escape(record.order_code)}?</p><p>Admin sẽ tự chuyển khoản thủ công sau bước này.</p>`, 'Duyệt yêu cầu');
                } else if (button.dataset.refundAction === 'reject') {
                  values = await Commerce.dialog('Từ chối yêu cầu hoàn tiền', `<label>Lý do từ chối<textarea name="rejectionReason" maxlength="500" required placeholder="Nhập lý do để khách biết"></textarea></label>`, 'Từ chối');
                } else {
                  values = await Commerce.dialog('Xác nhận đã chuyển khoản',
                    `<p>Đơn <strong>${Commerce.escape(record.order_code)}</strong> · khoản hoàn <strong>${currency(record.amount)}</strong></p>
                    <p>Ngân hàng: <strong>${Commerce.escape(record.bank_name || '—')}</strong> · STK: <strong>${Commerce.escape(record.bank_account_number || '—')}</strong></p>
                    <label>Mã giao dịch/chứng từ chuyển khoản<input name="transferReference" maxlength="120" required placeholder="Ví dụ: FT230001"></label>
                    <label class="refund-confirm-check"><input type="checkbox" name="refunded" required> Tôi đã chuyển đúng số tiền cho khách</label>`, 'Xác nhận đã chuyển');
                }
                if (!values) return;
                const action = button.dataset.refundAction;
                const status = action === 'approve' ? 'APPROVED' : action === 'reject' ? 'REJECTED' : 'CONFIRMED';
                await request(`/api/v1/admin/reports/refunds/${record.id}`, {
                  method: 'PATCH', body: JSON.stringify({ status, transferReference: values.transferReference, rejectionReason: values.rejectionReason })
                });
                await refresh(refundsPage);
              } catch (error) { await Commerce.notify(error.message); }
              finally { button.disabled = false; }
            };
          });
        } catch (error) {
          output.innerHTML = `<p>${Commerce.escape(error.message)}</p>`;
        } finally { filter.disabled = false; }
      }
      filter.onclick = () => void refresh(1);
      void refresh(1);
    });
  }

  function openInventoryMovements() {
    renderReport('inventory-movements', `
      <div class="admin-report-filters stock-report-filters">
        <label>Từ ngày<input type="date" name="from"></label>
        <label>Đến ngày<input type="date" name="to"></label>
        <label>Loại biến động<select name="movementType"><option value="">Tất cả</option><option value="IMPORT">Nhập kho</option><option value="SALE">Xuất bán</option><option value="WRITE_OFF">Hao hụt / loại bỏ</option><option value="RETURN">Trả kho do hủy đơn</option><option value="RESERVE">Giữ kho</option><option value="RELEASE">Bỏ giữ kho</option></select></label>
        <button type="button" class="btn-primary-luxury" data-report-filter>Xem sổ kho</button>
      </div>
      <div data-report-output aria-live="polite"></div>`, form => {
      const output = form.querySelector('[data-report-output]');
      const filter = form.querySelector('[data-report-filter]');
      let movementsPage = 1;
      async function refresh({ mPage = movementsPage } = {}) {
        movementsPage = Math.max(1, Number(mPage) || 1);
        const params = {
          ...Object.fromEntries([...new FormData(form)].filter(([, value]) => value)),
          movementsPage: String(movementsPage),
          limit: '10'
        };
        filter.disabled = true;
        try {
          const data = await get('/api/v1/admin/reports/inventory-movements', params);
          const movementNames = { IMPORT: 'Nhập kho', SALE: 'Xuất bán', WRITE_OFF: 'Hao hụt / loại bỏ', RESERVE: 'Giữ kho', RELEASE: 'Bỏ giữ kho', RETURN: 'Trả kho do hủy đơn' };
          output.innerHTML = `<h3>Nhật ký biến động gần đây</h3>${table(['Thời gian', 'Sản phẩm', 'Biến thể', 'Loại', 'Số lượng', 'Nguồn', 'Lỗ'],
            data.movements.map(m => [new Date(m.created_at).toLocaleString('vi-VN'), m.product_name, `${m.size}/${m.color}`, movementNames[m.movement_type] || m.movement_type, Math.abs(m.quantity_delta), m.source_ref || '—', m.loss_value ? currency(-m.loss_value) : '—']))}
            <div id="inv-movements-pagination" class="store-pagination-bar"></div>`;
          Commerce.renderPagination(output.querySelector('#inv-movements-pagination'), data.movementsPagination, nextPage => void refresh({ mPage: nextPage }), 'biến động');
        } catch (error) {
          output.innerHTML = `<p>${Commerce.escape(error.message)}</p>`;
        } finally { filter.disabled = false; }
      }
      filter.onclick = () => void refresh({ mPage: 1 });
      void refresh({ vPage: 1, mPage: 1 });
    });
  }

  let inventoryPage = 1;
  let inventoryBatchPage = 1;

  async function openInventoryBatchHistory(batchCode) {
    const data = await request(`/api/v1/admin/inventory/batches/${encodeURIComponent(batchCode)}/history`);
    const batch = data.batch || {};
    const eventNames = { RECEIVED: 'Nhập kho', ADJUSTED: 'Điều chỉnh', CANCELLED: 'Hủy', BACKFILL: 'Khôi phục lịch sử' };
    const unitNames = { AVAILABLE: 'Có sẵn', RESERVED: 'Đang giữ', SOLD: 'Đã bán', RETURNED: 'Đã trả', WRITTEN_OFF: 'Hao hụt' };
    const lineRows = (data.lines || []).map(line => [
      line.product_name,
      `${line.size || '—'} / ${line.color || '—'}`,
      number(line.received_quantity),
      number(line.accepted_quantity),
      number(line.rejected_quantity),
      currency(line.unit_cost)
    ]);
    const eventRows = (data.history || []).map(event => [
      new Date(event.created_at).toLocaleString('vi-VN'),
      eventNames[event.event_type] || event.event_type,
      `${event.from_status || '—'} → ${event.to_status}`,
      number(event.quantity_delta),
      event.actor_name || '—',
      event.note || '—'
    ]);
    const unitRows = (data.units || []).slice(0, 100).map(unit => [
      unit.unit_code,
      unit.product_name,
      `${unit.size || '—'} / ${unit.color || '—'}`,
      unitNames[unit.status] || unit.status,
      currency(unit.cost_price)
    ]);
    const printInventoryReceipt = () => {
      const printWindow = window.open('', '_blank', 'width=1200,height=900');
      if (!printWindow) {
        void Commerce.notify('Trình duyệt đang chặn cửa sổ in. Vui lòng cho phép popup rồi thử lại.');
        return;
      }
      const cell = value => Commerce.escape(value === null || value === undefined || value === '' ? '—' : value);
      const printTable = (headers, rows) => `<table><thead><tr>${headers.map(header => `<th>${cell(header)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(value => `<td>${cell(value)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
      const printLines = (data.lines || []).map(line => [
        line.product_name, `${line.size || '—'} / ${line.color || '—'}`,
        line.received_quantity, line.accepted_quantity, line.rejected_quantity, currency(line.unit_cost)
      ]);
      const printEvents = (data.history || []).map(event => [
        new Date(event.created_at).toLocaleString('vi-VN'),
        eventNames[event.event_type] || event.event_type,
        `${event.from_status || '—'} → ${event.to_status}`,
        event.quantity_delta, event.actor_name || '—', event.note || '—'
      ]);
      const printUnits = (data.units || []).map(unit => [
        unit.unit_code, unit.product_name, `${unit.size || '—'} / ${unit.color || '—'}`,
        unitNames[unit.status] || unit.status, currency(unit.cost_price)
      ]);
      printWindow.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Phiếu nhập ${cell(batch.batch_code || batchCode)}</title><style>
        @page{size:A4;margin:14mm}*{box-sizing:border-box}body{margin:0;color:#28251f;font:13px Arial,sans-serif;line-height:1.45}h1{margin:0;font-size:22px;letter-spacing:.04em;text-transform:uppercase}h2{margin:24px 0 8px;font-size:15px;border-bottom:2px solid #b88d35;padding-bottom:5px}p{margin:5px 0}.print-head{display:flex;justify-content:space-between;gap:20px;border-bottom:2px solid #b88d35;padding-bottom:12px}.brand{color:#9b742b;font-weight:800;letter-spacing:.12em}.meta{margin-top:15px;display:grid;grid-template-columns:1fr 1fr;gap:5px 25px}.meta strong{display:inline-block;min-width:120px}table{width:100%;border-collapse:collapse;margin:7px 0 16px;table-layout:fixed}th,td{border:1px solid #d8d1c5;padding:6px 7px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#f3ede2;font-size:10px;text-transform:uppercase}td{font-size:11px}.code{font-family:Consolas,monospace;word-break:break-all}.signature{display:grid;grid-template-columns:1fr 1fr;gap:50px;margin-top:35px;text-align:center}.signature div{padding-top:45px;border-top:1px solid #aaa}.footer{margin-top:24px;color:#777;font-size:10px;text-align:center}@media print{.no-print{display:none!important}}
      </style></head><body><div class="print-head"><div><div class="brand">AURALIÈ HAUTE COUTURE</div><h1>Phiếu nhập kho</h1></div><div><strong>Mã lô:</strong> ${cell(batch.batch_code || batchCode)}<br><strong>Ngày nhập:</strong> ${cell(batch.received_at ? new Date(batch.received_at).toLocaleString('vi-VN') : new Date().toLocaleString('vi-VN'))}</div></div>
        <div class="meta"><p><strong>Nhà cung cấp:</strong> ${cell(batch.supplier_name)}</p><p><strong>Trạng thái:</strong> ${cell(batch.status || 'COMPLETED')}</p><p><strong>Tổng số lượng:</strong> ${cell(number(batch.total_quantity))}</p><p><strong>Tổng giá vốn:</strong> ${cell(currency(batch.total_cost))}</p><p><strong>Người nhập:</strong> ${cell(batch.imported_by)}</p><p><strong>Ghi chú:</strong> ${cell(batch.notes)}</p></div>
        <h2>Chi tiết biến thể</h2>${printTable(['Sản phẩm','Size / Màu','Nhận','Đạt','Lỗi','Giá vốn'], printLines)}
        <h2>Lịch sử thao tác</h2>${printTable(['Thời gian','Sự kiện','Trạng thái','Số lượng','Người thao tác','Ghi chú'], printEvents)}
        <h2>Mã từng sản phẩm (${cell(data.units?.length || 0)})</h2>${printTable(['Mã unit','Sản phẩm','Size / Màu','Trạng thái','Giá vốn'], printUnits)}
        <div class="signature"><div>Người lập phiếu</div><div>Người kiểm nhận</div></div><div class="footer">Phiếu được in từ hệ thống quản lý kho AURALIÈ.</div>
      </body></html>`);
      printWindow.document.close();
      printWindow.focus();
      printWindow.onafterprint = () => printWindow.close();
      setTimeout(() => printWindow.print(), 250);
    };
    await Commerce.dialog(`Lịch sử lô ${batch.batch_code || batchCode}`, `
      <div class="inventory-history-detail">
        <div class="inventory-history-toolbar"><div><span class="inventory-detail-eyebrow">INVENTORY RECEIPT</span><p class="admin-muted">Toàn bộ thông tin của phiếu nhập và các mã unit.</p></div><button type="button" class="btn-primary-luxury inventory-print-button" data-print-inventory-batch><i class="fa-solid fa-print" aria-hidden="true"></i> In phiếu nhập kho</button></div>
        <p><strong>Nhà cung cấp:</strong> ${Commerce.escape(batch.supplier_name || '—')} · <strong>Trạng thái:</strong> ${Commerce.escape(batch.status || 'COMPLETED')}</p>
        <p><strong>Số lượng:</strong> ${number(batch.total_quantity)} · <strong>Tổng giá vốn:</strong> ${currency(batch.total_cost)} · <strong>Người nhập:</strong> ${Commerce.escape(batch.imported_by || '—')}</p>
        <h3>Chi tiết biến thể</h3>${table(['Sản phẩm', 'Size / Màu', 'Nhận', 'Đạt', 'Lỗi', 'Giá vốn'], lineRows)}
        <h3>Nhật ký thao tác</h3>${table(['Thời gian', 'Sự kiện', 'Trạng thái', 'SL', 'Người thao tác', 'Ghi chú'], eventRows)}
        <h3>Mã từng sản phẩm (${number(data.units?.length || 0)})</h3>${table(['Mã unit', 'Sản phẩm', 'Size / Màu', 'Trạng thái', 'Giá vốn'], unitRows)}
        ${(data.units?.length || 0) > 100 ? '<p class="admin-muted">Chỉ hiển thị 100 mã đầu tiên trong cửa sổ chi tiết.</p>' : ''}
      </div>
    `, null, form => {
      form.querySelector('[data-print-inventory-batch]')?.addEventListener('click', printInventoryReceipt);
    }, 'Đóng');
  }

  async function loadInventoryBatches(page = inventoryBatchPage) {
    inventoryBatchPage = Math.max(1, Number(page) || 1);
    const output = document.querySelector('#inventory-batches-output');
    if (!output) return;
    output.innerHTML = '<p role="status">Đang tải lịch sử nhập kho…</p>';
    try {
      const envelope = await request(`/api/v1/admin/inventory/batches?page=${inventoryBatchPage}&limit=10`, { responseEnvelope: true });
      const batches = Array.isArray(envelope?.data) ? envelope.data : [];
      const batchRows = batches.map(batch => [
        batch.batch_code,
        batch.supplier_name || '—',
        number(batch.total_quantity),
        number(batch.line_count || 0),
        number(batch.unit_count || 0),
        batch.status || 'COMPLETED',
        batch.received_at ? new Date(batch.received_at).toLocaleString('vi-VN') : '—'
      ]);
      output.innerHTML = table(['Mã lô', 'Nhà cung cấp', 'Số lượng', 'Số dòng', 'Mã unit', 'Trạng thái', 'Ngày nhập'], batchRows,
        index => `<button type="button" class="review-pill" data-batch-history-index="${index}">Xem lịch sử</button>`);
      output.insertAdjacentHTML('beforeend', '<div id="inventory-batches-pagination" class="store-pagination-bar"></div>');
      output.querySelectorAll('[data-batch-history-index]').forEach(button => {
        button.onclick = async () => {
          const batch = batches[Number(button.dataset.batchHistoryIndex)];
          if (!batch) return;
          button.disabled = true;
          try { await openInventoryBatchHistory(batch.batch_code); }
          catch (error) { await Commerce.notify(error.message); }
          finally { button.disabled = false; }
        };
      });
      Commerce.renderPagination(output.querySelector('#inventory-batches-pagination'), envelope?.pagination, nextPage => void loadInventoryBatches(nextPage), 'lô nhập');
    } catch (error) {
      output.innerHTML = `<p>${Commerce.escape(error.message)}</p><button type="button" data-batch-retry>Thử lại</button>`;
      output.querySelector('[data-batch-retry]').onclick = () => void loadInventoryBatches(inventoryBatchPage);
    }
  }

  async function loadInventory(page = inventoryPage) {
    inventoryPage = Math.max(1, Number(page) || 1);
    const output = document.querySelector('#inventory-page-output');
    output.innerHTML = '<p role="status">Đang tải tồn kho…</p>';
    try {
      const envelope = await request(`/api/v1/admin/products/inventory?page=${inventoryPage}&limit=10`, { responseEnvelope: true });
      const rows = Array.isArray(envelope?.data) ? envelope.data : [];
      output.innerHTML = table(['Sản phẩm', 'Tồn hiện tại', 'Đã đi đơn'],
        rows.map(row => [row.product_name, number(row.remaining_quantity), number(row.allocated_quantity)]))
        + '<div id="inventory-pagination" class="store-pagination-bar"></div>';
      Commerce.renderPagination(output.querySelector('#inventory-pagination'), envelope?.pagination, nextPage => void loadInventory(nextPage), 'sản phẩm');
      void loadInventoryBatches();
    } catch (error) {
      output.innerHTML = `<p>${Commerce.escape(error.message)}</p><button type="button" data-retry>Thử lại</button>`;
      output.querySelector('[data-retry]').onclick = () => void loadInventory(inventoryPage);
    }
  }

  const reportViews = {
    revenue: openRevenue,
    'cash-flow': openCashFlow,
    refunds: openRefundsModal,
    inventory: loadInventory
  };

  const openView = view => reportViews[view]?.();
  window.alert = message => { void Commerce.notify(String(message)); };
  window.AdminDashboard = { request, get, load, loadInventory, openView, orders, status };
})();
