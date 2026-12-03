(() => {
  const currency = value => Number(value).toLocaleString('vi-VN', { maximumFractionDigits: 0 }) + ' ₫';
  const number = value => Number(value).toLocaleString('vi-VN');
  const labels = {
    PENDING: 'Chờ xác nhận', CONFIRMED: 'Đã xác nhận', PROCESSING: 'Đang chuẩn bị hàng',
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

  function openRevenue() {
    renderReport('revenue', `
      <div class="rev-dashboard-top">
        <div>
          <h3 style="font-family:var(--font-serif);font-size:1.3rem;margin:0 0 0.25rem 0;">
            <i class="fa-solid fa-chart-line" style="color:var(--accent-gold);"></i> Doanh Thu Chi Tiết & Hiệu Suất Kinh Doanh
          </h3>
          <p style="margin:0;font-size:0.82rem;color:var(--text-muted);">Ghi nhận doanh thu theo ngày hoàn tất đơn, sau giảm giá và các khoản hoàn được xác nhận.</p>
        </div>
        <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
          <a class="review-pill admin-action-link" href="admin.html?view=cash-flow"><i class="fa-solid fa-money-bill-transfer"></i> Dòng tiền</a>
          <a class="review-pill admin-action-link" href="admin.html?view=reconciliation"><i class="fa-solid fa-scale-balanced"></i> Đối soát SePay</a>
          <a class="review-pill admin-action-link" href="admin.html?view=refunds"><i class="fa-solid fa-rotate-left"></i> Hoàn tiền</a>
        </div>
      </div>

      <div class="rev-preset-bar" role="group" aria-label="Chọn nhanh khoảng thời gian">
        <span style="font-size:0.78rem;color:var(--text-muted);font-weight:600;">Nhanh:</span>
        <button type="button" class="rev-preset-btn" data-preset="7d">7 ngày qua</button>
        <button type="button" class="rev-preset-btn" data-preset="month">Tháng này</button>
        <button type="button" class="rev-preset-btn" data-preset="quarter">Quý này</button>
        <button type="button" class="rev-preset-btn" data-preset="year">Năm nay</button>
        <button type="button" class="rev-preset-btn active" data-preset="all">Tất cả thời gian</button>
      </div>

      <div class="admin-report-filters">
        <label>Từ ngày<input type="date" name="from"></label>
        <label>Đến ngày<input type="date" name="to"></label>
        <label>Nhóm theo<select name="period"><option value="day">Ngày</option><option value="week">Tuần</option><option value="month" selected>Tháng</option><option value="quarter">Quý</option><option value="year">Năm</option></select></label>
        <label>Sản phẩm<select name="productId"><option value="">Tất cả sản phẩm</option></select></label>
      </div>
      <div style="display:flex;gap:.5rem;flex-wrap:wrap;margin:.65rem 0 0;">
        <button type="button" class="btn-primary-luxury" data-report-filter><i class="fa-solid fa-filter"></i> Lọc doanh thu</button>
        <button type="button" class="review-pill" data-report-export><i class="fa-solid fa-file-csv"></i> Tải báo cáo CSV (Server)</button>
      </div>
      <div data-report-output aria-live="polite"></div>`, form => {
      const output = form.querySelector('[data-report-output]');
      const filter = form.querySelector('[data-report-filter]');
      const exportBtn = form.querySelector('[data-report-export]');
      const picker = form.elements.productId;
      const presetButtons = [...form.querySelectorAll('.rev-preset-btn')];
      let appliedFilters;
      let activeBreakdownTab = 'period';

      presetButtons.forEach(btn => {
        btn.addEventListener('click', () => {
          presetButtons.forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          const now = new Date();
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
            form.elements.to.value = `${now.getFullYear()}-12-31`;
            form.elements.period.value = 'month';
          } else {
            form.elements.from.value = '';
            form.elements.to.value = '';
            form.elements.period.value = 'month';
          }
          void refresh();
        });
      });

      ['from', 'to', 'period'].forEach(field => {
        form.elements[field]?.addEventListener('change', () => {
          presetButtons.forEach(b => b.classList.remove('active'));
        });
      });

      async function refresh() {
        const params = Object.fromEntries([...new FormData(form)].filter(([, value]) => value));
        appliedFilters = null;
        filter.disabled = true;
        exportBtn.disabled = true;
        destroyRevenueCharts();
        output.innerHTML = '<p role="status" style="padding:1rem 0;"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải dữ liệu doanh thu…</p>';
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
          const categories = (report.categories || []).filter(c => Number(c.revenue) > 0);

          const grossRevenue = Number(sum.grossRevenue || 0);
          const refundedTotal = Number(sum.recognizedRefundTotal || 0);
          const netRevenue = Number(sum.netRevenueAfterRefund || 0);
          const totalOrders = byPeriod.reduce((acc, r) => acc + Number(r.order_count || 0), 0);
          const totalUnits = byPeriod.reduce((acc, r) => acc + Number(r.units || 0), 0);
          const refundRate = grossRevenue > 0 ? ((refundedTotal / grossRevenue) * 100).toFixed(1) : '0.0';
          const avgOrderValue = totalOrders > 0 ? Math.round(netRevenue / totalOrders) : 0;
          const totalCatRevenue = categories.reduce((acc, c) => acc + Number(c.revenue || 0), 0);
          const totalNetProduct = byProduct.reduce((acc, p) => acc + Math.max(0, Number(p.net_revenue || 0)), 0);
          const palette = ['#c9a24d', '#1f2937', '#795548', '#2e7d32', '#407a8e', '#8256a3'];

          const kpiHtml = `
            <div class="rev-kpi-grid">
              <div class="rev-kpi-card">
                <span class="rev-kpi-label">Doanh thu trước hoàn</span>
                <span class="rev-kpi-value">${currency(grossRevenue)}</span>
                <span class="rev-kpi-sub">${number(totalOrders)} đơn hoàn tất</span>
              </div>
              <div class="rev-kpi-card">
                <span class="rev-kpi-label">Hoàn tiền ghi nhận</span>
                <span class="rev-kpi-value" style="color:${refundedTotal > 0 ? '#b91c1c' : 'var(--primary-dark)'};">${currency(refundedTotal)}</span>
                <span class="rev-kpi-sub">Tỷ lệ hoàn ${refundRate}%</span>
              </div>
              <div class="rev-kpi-card is-highlight">
                <span class="rev-kpi-label">Doanh thu thuần (Sau hoàn)</span>
                <span class="rev-kpi-value">${currency(netRevenue)}</span>
                <span class="rev-kpi-sub">${number(totalUnits)} sản phẩm đã giao</span>
              </div>
              <div class="rev-kpi-card">
                <span class="rev-kpi-label">Giá trị ròng / Đơn (AOV)</span>
                <span class="rev-kpi-value">${currency(avgOrderValue)}</span>
                <span class="rev-kpi-sub">Trung bình mỗi đơn hoàn tất</span>
              </div>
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
                  <th>Kỳ</th><th>Đơn</th><th>Số lượng</th><th>Doanh thu</th><th>Hoàn tiền</th><th>Sau hoàn</th><th>Tỷ trọng</th>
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
                  <th>Sản phẩm</th><th>SL bán</th><th>Doanh thu</th><th>Hoàn tiền</th><th>Sau hoàn</th><th>Đóng góp</th>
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

          const breakdownHtml = `
            <div class="rev-tabs-bar" role="tablist" aria-label="Chi tiết doanh thu">
              <button type="button" role="tab" class="rev-tab-btn ${activeBreakdownTab === 'period' ? 'active' : ''}" data-rev-tab="period" aria-selected="${activeBreakdownTab === 'period'}">
                Theo thời gian (${byPeriod.length})
              </button>
              <button type="button" role="tab" class="rev-tab-btn ${activeBreakdownTab === 'product' ? 'active' : ''}" data-rev-tab="product" aria-selected="${activeBreakdownTab === 'product'}">
                Theo sản phẩm (${byProduct.length})
              </button>
            </div>
            <div data-rev-panel="period" ${activeBreakdownTab === 'period' ? '' : 'hidden'}>${periodTableHtml}</div>
            <div data-rev-panel="product" ${activeBreakdownTab === 'product' ? '' : 'hidden'}>${productTableHtml}</div>
          `;

          output.innerHTML = kpiHtml + chartsHtml + breakdownHtml;

          output.querySelectorAll('[data-rev-tab]').forEach(tabBtn => {
            tabBtn.addEventListener('click', () => {
              activeBreakdownTab = tabBtn.dataset.revTab;
              output.querySelectorAll('[data-rev-tab]').forEach(b => {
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
        } catch (error) {
          output.innerHTML = `<p>${Commerce.escape(error.message)}</p><button type="button" data-retry>Thử lại</button>`;
          output.querySelector('[data-retry]').onclick = refresh;
        } finally {
          filter.disabled = false;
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
    });
  }

  function openCashFlow() {
    renderReport('cash-flow', `
      <p>Tổng hợp tiền thực thu theo ngày giao dịch (<code>paid_at</code>) và các khoản hoàn đã xác nhận.</p>
      <div class="admin-report-filters">
        <label>Từ ngày<input type="date" name="from"></label>
        <label>Đến ngày<input type="date" name="to"></label>
        <label>Nhóm theo<select name="period"><option value="day">Ngày</option><option value="week">Tuần</option><option value="month" selected>Tháng</option><option value="quarter">Quý</option><option value="year">Năm</option></select></label>
        <label>Phương thức<select name="method"><option value="">Tất cả</option><option value="SEPAY_QR">SePay QR</option><option value="COD">COD</option></select></label>
      </div>
      <button type="button" class="btn-primary-luxury" data-report-filter>Xem dòng tiền</button>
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
          output.innerHTML = `<p><strong>Tiền vào:</strong> ${currency(s.cashIn)} (${s.inCount} GD) · <strong>Tiền hoàn:</strong> ${currency(s.cashOut)} (${s.refundCount} GD) · <strong>Thu ròng:</strong> ${currency(s.netCashFlow)}</p>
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
        <label>Trạng thái<select name="status"><option value="ALL">Tất cả</option><option value="CONFIRMED">Đã xác nhận</option><option value="PENDING">Chờ duyệt</option><option value="REJECTED">Từ chối</option></select></label>
      </div>
      <button type="button" class="btn-primary-luxury" data-report-filter>Xem hoàn tiền</button>
      <button type="button" class="review-pill" data-create-refund>Tạo yêu cầu hoàn tiền</button>
      <div data-report-output aria-live="polite"></div>`, form => {
      const output = form.querySelector('[data-report-output]');
      const filter = form.querySelector('[data-report-filter]');
      const createButton = form.querySelector('[data-create-refund]');
      let refundsPage = 1;
      createButton.onclick = async () => {
        const values = await Commerce.dialog('Tạo yêu cầu hoàn tiền', `
          <p>Yêu cầu mới sẽ ở trạng thái <strong>Chờ duyệt</strong>. Chỉ xác nhận sau khi đã chuyển tiền thực tế cho khách.</p>
          <label>Mã đơn hàng<input name="orderId" type="number" min="1" required></label>
          <label>Số tiền hoàn<input name="amount" type="number" min="1" step="1" required></label>
          <label>Lý do<textarea name="reason" maxlength="500" required placeholder="Ví dụ: Khách trả hàng, hoàn phần chuyển dư..."></textarea></label>`, 'Tạo yêu cầu');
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
          output.innerHTML = `<p><strong>Chờ hoàn:</strong> ${currency(s.pendingRefundTotal)} · <strong>Hoàn đã xác nhận:</strong> ${currency(s.confirmedRefundTotal)}</p>
            <h3>Lịch sử bản ghi hoàn</h3>${table(['Mã hoàn', 'Mã đơn', 'Dòng hàng', 'Số tiền', 'Lý do', 'Trạng thái', 'Người xử lý', 'Thời điểm'],
            data.records.map(r => [r.refund_code, r.order_code, r.item_name, currency(r.amount), r.reason,
              ({ PENDING: 'Chờ hoàn tiền', CONFIRMED: 'Đã hoàn tiền', REJECTED: 'Từ chối' })[r.status],
              r.processed_by_name || '—', r.status === 'PENDING' ? '—' : new Date(r.refunded_at).toLocaleString('vi-VN')]),
            index => data.records[index].status === 'PENDING'
              ? `<button type="button" class="admin-action-btn" data-refund-id="${Number(data.records[index].id)}">Xác nhận đã hoàn tiền</button>` : '—')}
            <div id="refunds-pagination" class="store-pagination-bar"></div>`;
          Commerce.renderPagination(output.querySelector('#refunds-pagination'), data.pagination, nextPage => void refresh(nextPage), 'bản ghi hoàn');
          output.querySelectorAll('[data-refund-id]').forEach(button => {
            button.onclick = async () => {
              const record = data.records.find(row => Number(row.id) === Number(button.dataset.refundId));
              if (!record || button.disabled) return;
              button.disabled = true;
              try {
                const confirmed = await Commerce.dialog('Xác nhận giao dịch hoàn tiền',
                  `<p>Đối chiếu khoản hoàn <strong>${currency(record.amount)}</strong> của đơn ${Commerce.escape(record.order_code)} trước khi xác nhận.</p>
                  <label class="refund-confirm-check"><input type="checkbox" name="refunded" required> Tôi đã xác nhận tiền được hoàn cho khách</label>`, 'Xác nhận đã hoàn');
                if (!confirmed) return;
                await request(`/api/v1/admin/reports/refunds/${record.id}`, {
                  method: 'PATCH', body: JSON.stringify({ status: 'CONFIRMED' })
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
      let variantsPage = 1;
      let movementsPage = 1;
      async function refresh({ vPage = variantsPage, mPage = movementsPage } = {}) {
        variantsPage = Math.max(1, Number(vPage) || 1);
        movementsPage = Math.max(1, Number(mPage) || 1);
        const params = {
          ...Object.fromEntries([...new FormData(form)].filter(([, value]) => value)),
          variantsPage: String(variantsPage),
          movementsPage: String(movementsPage),
          limit: '10'
        };
        filter.disabled = true;
        try {
          const data = await get('/api/v1/admin/reports/inventory-movements', params);
          const s = data.summary;
          const movementNames = { IMPORT: 'Nhập kho', SALE: 'Xuất bán', WRITE_OFF: 'Hao hụt / loại bỏ', RESERVE: 'Giữ kho', RELEASE: 'Bỏ giữ kho', RETURN: 'Trả kho do hủy đơn' };
          output.innerHTML = `<div class="stock-report-summary"><span><strong>Đầu kỳ</strong> ${number(s.openingStock)}</span><span><strong>Nhập kho</strong> ${number(s.imported)}</span><span><strong>Xuất bán</strong> ${number(s.exported)}</span><span><strong>Hao hụt</strong> ${number(s.writtenOff)}</span><span><strong>Trả kho</strong> ${number(s.returned)}</span><span><strong>Cuối kỳ</strong> ${number(s.closingStock)}</span><span><strong>Lỗ hao hụt</strong> ${currency(-s.lossValue)}</span></div>
            <h3>Theo biến thể</h3>${table(['Sản phẩm', 'Cỡ / Màu', 'Đầu kỳ', 'Nhập', 'Xuất bán', 'Hao hụt', 'Trả kho', 'Cuối kỳ'],
            data.variants.map(v => [v.product_name, `${v.size} / ${v.color}`, number(v.opening_stock), number(v.imported_qty), number(v.exported_qty), number(v.write_off_qty), number(v.returned_qty), number(v.closing_stock)]))}
            <div id="inv-variants-pagination" class="store-pagination-bar"></div>
            <h3>Nhật ký biến động gần đây</h3>${table(['Thời gian', 'Sản phẩm', 'Biến thể', 'Loại', 'Số lượng', 'Nguồn', 'Lỗ'],
            data.movements.map(m => [new Date(m.created_at).toLocaleString('vi-VN'), m.product_name, `${m.size}/${m.color}`, movementNames[m.movement_type] || m.movement_type, Math.abs(m.quantity_delta), m.source_ref || '—', m.loss_value ? currency(-m.loss_value) : '—']))}
            <div id="inv-movements-pagination" class="store-pagination-bar"></div>`;
          Commerce.renderPagination(output.querySelector('#inv-variants-pagination'), data.variantsPagination, nextPage => void refresh({ vPage: nextPage, mPage: movementsPage }), 'biến thể');
          Commerce.renderPagination(output.querySelector('#inv-movements-pagination'), data.movementsPagination, nextPage => void refresh({ vPage: variantsPage, mPage: nextPage }), 'biến động');
        } catch (error) {
          output.innerHTML = `<p>${Commerce.escape(error.message)}</p>`;
        } finally { filter.disabled = false; }
      }
      filter.onclick = () => void refresh({ vPage: 1, mPage: 1 });
      void refresh({ vPage: 1, mPage: 1 });
    });
  }

  let inventoryPage = 1;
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
    } catch (error) {
      output.innerHTML = `<p>${Commerce.escape(error.message)}</p><button type="button" data-retry>Thử lại</button>`;
      output.querySelector('[data-retry]').onclick = () => void loadInventory(inventoryPage);
    }
  }

  const reportViews = {
    revenue: openRevenue,
    'cash-flow': openCashFlow,
    reconciliation: openReconciliation,
    refunds: openRefundsModal,
    'inventory-movements': openInventoryMovements,
    inventory: loadInventory
  };

  const openView = view => reportViews[view]?.();
  window.alert = message => { void Commerce.notify(String(message)); };
  window.AdminDashboard = { request, get, load, loadInventory, openView, orders, status };
})();
