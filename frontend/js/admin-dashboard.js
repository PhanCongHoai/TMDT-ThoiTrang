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

  async function orders() {
    const loadPage = page => request(`/api/v1/orders?page=${page}&limit=100`, { responseEnvelope: true });
    const first = await loadPage(1);
    const rows = [...first.data];
    for (let page = 2; page <= (first.pagination?.totalPages || 1); page++) {
      rows.push(...(await loadPage(page)).data);
    }
    return rows;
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
      if (!window.Chart) return;
      charts.forEach(chart => chart.destroy());
      const months = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, '0'));
      const monthly = new Map(report.timeline.map(row => [row.period.slice(5, 7), row.revenue]));
      const options = { responsive: true, maintainAspectRatio: false };
      charts = [
        new Chart(document.getElementById('revenueChart'), { type: 'bar',
          data: { labels: months.map(month => 'T' + Number(month)),
            datasets: [{ label: 'Doanh thu (₫)', data: months.map(month => monthly.get(month) || 0), backgroundColor: '#c9a24d' }] }, options }),
        new Chart(document.getElementById('categoryPieChart'), { type: 'doughnut',
          data: { labels: report.categories.map(row => row.category),
            datasets: [{ data: report.categories.map(row => row.revenue),
              backgroundColor: ['#303030', '#c9a24d', '#795548', '#2e7d32', '#8256a3', '#407a8e'] }] }, options })
      ];
    } catch (error) {
      if (version !== loadVersion) return;
      feedback.textContent = 'Không tải được báo cáo tổng quan.';
      if (await Commerce.dialog('Không tải được báo cáo', `<p>${Commerce.escape(error.message)}</p>`, 'Thử lại')) void load();
    }
  }

  function table(headers, rows) {
    if (!rows.length) return '<p>Chưa có dữ liệu phù hợp.</p>';
    return `<div class="table-responsive-wrapper"><table class="admin-table"><thead><tr>
      ${headers.map(header => `<th scope="col">${Commerce.escape(header)}</th>`).join('')}</tr></thead><tbody>
      ${rows.map(row => `<tr>${row.map(cell => `<td>${Commerce.escape(cell)}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div>`;
  }

  function periodName(period, date) {
    const [year, month, day] = date.split('-');
    if (period === 'year') return year;
    if (period === 'quarter') return `Quý ${Math.ceil(Number(month) / 3)}/${year}`;
    if (period === 'month') return `${month}/${year}`;
    return `${day}/${month}/${year}`;
  }

  function openRevenue() {
    void Commerce.dialog('Doanh thu chi tiết', `
      <p>Doanh thu theo ngày đặt đơn, tính theo số tiền sau giảm giá.</p>
      <div class="admin-report-filters">
        <label>Từ ngày<input type="date" name="from"></label>
        <label>Đến ngày<input type="date" name="to"></label>
        <label>Nhóm theo<select name="period"><option value="day">Ngày</option><option value="month" selected>Tháng</option><option value="quarter">Quý</option><option value="year">Năm</option></select></label>
        <label>Sản phẩm<select name="productId"><option value="">Tất cả sản phẩm</option></select></label>
      </div>
      <button type="button" class="btn-primary-luxury" data-report-filter>Lọc doanh thu</button>
      <div data-report-output aria-live="polite"></div>`, '', form => {
      const output = form.querySelector('[data-report-output]');
      const filter = form.querySelector('[data-report-filter]');
      const picker = form.elements.productId;
      async function refresh() {
        const params = Object.fromEntries([...new FormData(form)].filter(([, value]) => value));
        filter.disabled = true;
        output.innerHTML = '<p role="status"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải dữ liệu…</p>';
        try {
          const report = await get('/api/v1/admin/revenue', params);
          picker.replaceChildren(new Option('Tất cả sản phẩm', ''), ...report.options.map(item => new Option(item.name, item.id)));
          picker.value = params.productId || '';
          output.innerHTML = `<h3>Theo thời gian</h3>${table(['Kỳ', 'Doanh thu', 'Đơn', 'Số lượng'],
            report.timeline.map(row => [periodName(params.period, row.period), currency(row.revenue), row.order_count, row.units]))}
            <h3>Theo sản phẩm</h3>${table(['Sản phẩm', 'Số lượng bán', 'Doanh thu'],
            report.products.map(row => [row.product_name || 'Chưa có chi tiết', row.units, currency(row.revenue)]))}`;
        } catch (error) {
          output.innerHTML = `<p>${Commerce.escape(error.message)}</p><button type="button" data-retry>Thử lại</button>`;
          output.querySelector('[data-retry]').onclick = refresh;
        } finally { filter.disabled = false; }
      }
      filter.onclick = refresh;
      form.onsubmit = event => {
        event.preventDefault();
        if (!filter.disabled) void refresh();
      };
      void refresh();
    });
  }

  const detail = {
    orders: ['Phân tích đơn hàng', '/api/v1/orders', ['Trạng thái', 'Số đơn'], rows => {
      const counts = new Map();
      for (const order of rows) {
        const label = status(order.status, order);
        counts.set(label, (counts.get(label) || 0) + 1);
      }
      return [...counts];
    }],
    inventory: ['Chi tiết tồn kho', '/api/v1/admin/products/inventory', ['Sản phẩm', 'Còn lại'],
      rows => rows.map(row => [row.product_name, number(row.remaining_quantity)])],
    reviews: ['Phân bố đánh giá', '/api/v1/admin/reviews', ['Điểm', 'Số đánh giá'], rows => rows.length
      ? [5, 4, 3, 2, 1].map(star => [star + ' sao', rows.filter(row => Number(row.rating) === star).length]) : []]
  };

  function openDetail(key) {
    const [title, path, headers, summarize] = detail[key];
    void Commerce.dialog(title, '<div data-report-output aria-live="polite"></div>', '', form => {
      const output = form.querySelector('[data-report-output]');
      async function refresh() {
        output.innerHTML = '<p role="status"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải dữ liệu…</p>';
        try { output.innerHTML = table(headers, summarize(await (key === 'orders' ? orders() : get(path)))); }
        catch (error) {
          output.innerHTML = `<p>${Commerce.escape(error.message)}</p><button type="button" data-retry>Thử lại</button>`;
          output.querySelector('[data-retry]').onclick = refresh;
        }
      }
      void refresh();
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-kpi]').forEach(button => {
      button.onclick = () => button.dataset.kpi === 'revenue' ? openRevenue() : openDetail(button.dataset.kpi);
    });
  });
  window.alert = message => { void Commerce.notify(String(message)); };
  window.AdminDashboard = { request, get, load, orders, status };
})();
