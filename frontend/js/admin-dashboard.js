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
      <p>Doanh thu theo ngày đặt đơn, tính theo số tiền sau giảm giá và đối chiếu khoản hoàn đã xác nhận.</p>
      <div class="admin-report-filters">
        <label>Từ ngày<input type="date" name="from"></label>
        <label>Đến ngày<input type="date" name="to"></label>
        <label>Nhóm theo<select name="period"><option value="day">Ngày</option><option value="month" selected>Tháng</option><option value="quarter">Quý</option><option value="year">Năm</option></select></label>
        <label>Sản phẩm<select name="productId"><option value="">Tất cả sản phẩm</option></select></label>
      </div>
      <div style="display:flex;gap:.5rem;flex-wrap:wrap;margin:.5rem 0;">
        <button type="button" class="btn-primary-luxury" data-report-filter>Lọc doanh thu</button>
        <button type="button" class="review-pill" data-report-export><i class="fa-solid fa-file-csv"></i> Tải báo cáo CSV (Server)</button>
      </div>
      <div data-report-output aria-live="polite"></div>`, '', form => {
      const output = form.querySelector('[data-report-output]');
      const filter = form.querySelector('[data-report-filter]');
      const exportBtn = form.querySelector('[data-report-export]');
      const picker = form.elements.productId;
      async function refresh() {
        const params = Object.fromEntries([...new FormData(form)].filter(([, value]) => value));
        filter.disabled = true;
        output.innerHTML = '<p role="status"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải dữ liệu…</p>';
        try {
          const [report, refundView] = await Promise.all([
            get('/api/v1/admin/revenue', params),
            get('/api/v1/admin/reports/refunds', params)
          ]);
          picker.replaceChildren(new Option('Tất cả sản phẩm', ''), ...report.options.map(item => new Option(item.name, item.id)));
          picker.value = params.productId || '';
          const sum = refundView.summary || {};
          output.innerHTML = `<p><strong>Trước hoàn:</strong> ${currency(sum.grossRevenue || 0)} · <strong>Hoàn xác nhận:</strong> ${currency(sum.confirmedRefundTotal || 0)} · <strong>Doanh thu sau hoàn:</strong> ${currency(sum.netRevenueAfterRefund || 0)}</p>
            <h3>Theo thời gian</h3>${table(['Kỳ', 'Đơn', 'Số lượng', 'Doanh thu', 'Hoàn tiền', 'Sau hoàn'],
            refundView.byPeriod.map(row => [periodName(params.period, row.period), row.order_count, row.units, currency(row.booked_revenue), currency(row.refunded_amount), currency(row.net_revenue)]))}
            <h3>Theo sản phẩm</h3>${table(['Sản phẩm', 'Số lượng bán', 'Doanh thu', 'Hoàn tiền', 'Sau hoàn'],
            refundView.byProduct.map(row => [row.product_name || 'Chưa có chi tiết', row.units, currency(row.booked_revenue), currency(row.refunded_amount), currency(row.net_revenue)]))}`;
        } catch (error) {
          output.innerHTML = `<p>${Commerce.escape(error.message)}</p><button type="button" data-retry>Thử lại</button>`;
          output.querySelector('[data-retry]').onclick = refresh;
        } finally { filter.disabled = false; }
      }
      exportBtn.onclick = async () => {
        const params = new URLSearchParams([...new FormData(form)].filter(([, value]) => value));
        exportBtn.disabled = true;
        try {
          const response = await fetch('/api/v1/admin/reports/revenue/export?' + params.toString(), {
            headers: { Authorization: `Bearer ${sessionStorage.getItem('auralie_token') || ''}` }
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
    void Commerce.dialog('Dòng tiền theo ngày thu / hoàn', `
      <p>Tổng hợp tiền thực thu theo ngày giao dịch (<code>paid_at</code>) và các khoản hoàn đã xác nhận.</p>
      <div class="admin-report-filters">
        <label>Từ ngày<input type="date" name="from"></label>
        <label>Đến ngày<input type="date" name="to"></label>
        <label>Nhóm theo<select name="period"><option value="day">Ngày</option><option value="month" selected>Tháng</option><option value="quarter">Quý</option><option value="year">Năm</option></select></label>
        <label>Phương thức<select name="method"><option value="">Tất cả</option><option value="SEPAY_QR">SePay QR</option><option value="COD">COD</option><option value="VISA">VISA</option></select></label>
      </div>
      <button type="button" class="btn-primary-luxury" data-report-filter>Xem dòng tiền</button>
      <div data-report-output aria-live="polite"></div>`, '', form => {
      const output = form.querySelector('[data-report-output]');
      const filter = form.querySelector('[data-report-filter]');
      async function refresh() {
        const params = Object.fromEntries([...new FormData(form)].filter(([, value]) => value));
        filter.disabled = true;
        output.innerHTML = '<p role="status"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải dòng tiền…</p>';
        try {
          const data = await get('/api/v1/admin/reports/cash-flow', params);
          const s = data.summary;
          output.innerHTML = `<p><strong>Tiền vào:</strong> ${currency(s.cashIn)} (${s.inCount} GD) · <strong>Tiền hoàn:</strong> ${currency(s.cashOut)} (${s.refundCount} GD) · <strong>Thu ròng:</strong> ${currency(s.netCashFlow)}</p>
            <h3>Theo kỳ</h3>${table(['Kỳ', 'Tiền vào', 'Tiền hoàn', 'Thu ròng', 'Số GD vào'],
            data.timeline.map(r => [periodName(params.period || 'month', r.period), currency(r.cash_in), currency(r.cash_out), currency(r.net_cash_flow), r.in_count]))}
            <h3>Nhật ký gần đây</h3>${table(['Thời gian', 'Loại', 'Phương thức', 'Mã đơn', 'Mã giao dịch', 'Số tiền', 'Trạng thái'],
            data.entries.slice(0, 50).map(e => [new Date(e.occurred_at).toLocaleString('vi-VN'), e.entry_type, e.payment_method, e.order_code, e.transaction_code, currency(e.amount), e.entry_status]))}`;
        } catch (error) {
          output.innerHTML = `<p>${Commerce.escape(error.message)}</p>`;
        } finally { filter.disabled = false; }
      }
      filter.onclick = refresh;
      void refresh();
    });
  }

  function openReconciliation() {
    void Commerce.dialog('Đối soát SePay & Tiền chưa khớp', `
      <p>Đối chiếu số tiền dự kiến từ phiên VietQR / đơn hàng với giao dịch SePay thực nhận và các khoản chưa khớp mã.</p>
      <div class="admin-report-filters">
        <label>Từ ngày<input type="date" name="from"></label>
        <label>Đến ngày<input type="date" name="to"></label>
        <label>Trạng thái<select name="status"><option value="ALL">Tất cả</option><option value="MATCHED">Khớp đủ</option><option value="UNDERPAID">Thiếu tiền</option><option value="OVERPAID">Thừa tiền</option><option value="LATE">Chuyển muộn</option><option value="EXPIRED">Hết hạn</option><option value="UNMATCHED">Chưa khớp mã</option></select></label>
      </div>
      <button type="button" class="btn-primary-luxury" data-report-filter>Đối soát</button>
      <div data-report-output aria-live="polite"></div>`, '', form => {
      const output = form.querySelector('[data-report-output]');
      const filter = form.querySelector('[data-report-filter]');
      async function refresh() {
        const params = Object.fromEntries([...new FormData(form)].filter(([, value]) => value));
        filter.disabled = true;
        output.innerHTML = '<p role="status"><i class="fa-solid fa-spinner fa-spin"></i> Đang đối soát…</p>';
        try {
          const data = await get('/api/v1/admin/reports/payment-reconciliation', params);
          const s = data.summary;
          output.innerHTML = `<p><strong>Dự kiến:</strong> ${currency(s.totalExpected)} · <strong>Thực nhận:</strong> ${currency(s.totalReceived)} · <strong>Chênh lệch:</strong> ${currency(s.totalDiscrepancy)}</p>
            ${table(['Mã tham chiếu', 'Mã đơn', 'Nguồn', 'Dự kiến', 'Thực nhận', 'Chênh lệch', 'Trạng thái', 'Mã GD'],
            data.items.slice(0, 100).map(r => [r.reference_code, r.order_code || '—', r.record_source, currency(r.expected_amount), currency(r.received_amount), currency(r.discrepancy), r.reconciliation_status, r.transaction_codes || '—']))}`;
        } catch (error) {
          output.innerHTML = `<p>${Commerce.escape(error.message)}</p>`;
        } finally { filter.disabled = false; }
      }
      filter.onclick = refresh;
      void refresh();
    });
  }

  function openRefundsModal() {
    void Commerce.dialog('Hoàn tiền & Doanh thu sau hoàn', `
      <div class="admin-report-filters">
        <label>Từ ngày<input type="date" name="from"></label>
        <label>Đến ngày<input type="date" name="to"></label>
        <label>Trạng thái<select name="status"><option value="ALL">Tất cả</option><option value="CONFIRMED">Đã xác nhận</option><option value="PENDING">Chờ duyệt</option><option value="REJECTED">Từ chối</option></select></label>
      </div>
      <button type="button" class="btn-primary-luxury" data-report-filter>Xem hoàn tiền</button>
      <div data-report-output aria-live="polite"></div>`, '', form => {
      const output = form.querySelector('[data-report-output]');
      const filter = form.querySelector('[data-report-filter]');
      async function refresh() {
        const params = Object.fromEntries([...new FormData(form)].filter(([, value]) => value));
        filter.disabled = true;
        try {
          const data = await get('/api/v1/admin/reports/refunds', params);
          const s = data.summary;
          output.innerHTML = `<p><strong>Doanh thu trước hoàn:</strong> ${currency(s.grossRevenue)} · <strong>Hoàn xác nhận:</strong> ${currency(s.confirmedRefundTotal)} · <strong>Sau hoàn:</strong> ${currency(s.netRevenueAfterRefund)}</p>
            <h3>Lịch sử bản ghi hoàn</h3>${table(['Mã hoàn', 'Mã đơn', 'Dòng hàng', 'Số tiền', 'Lý do', 'Trạng thái', 'Người xử lý', 'Thời điểm'],
            data.records.map(r => [r.refund_code, r.order_code, r.item_name, currency(r.amount), r.reason, r.status, r.processed_by_name || '—', new Date(r.refunded_at).toLocaleString('vi-VN')]))}`;
        } catch (error) {
          output.innerHTML = `<p>${Commerce.escape(error.message)}</p>`;
        } finally { filter.disabled = false; }
      }
      filter.onclick = refresh;
      void refresh();
    });
  }

  function openGrossMargin() {
    void Commerce.dialog('Báo cáo Lợi nhuận gộp', `
      <div class="admin-report-filters">
        <label>Từ ngày<input type="date" name="from"></label>
        <label>Đến ngày<input type="date" name="to"></label>
        <label>Nhóm theo<select name="period"><option value="day">Ngày</option><option value="month" selected>Tháng</option><option value="quarter">Quý</option><option value="year">Năm</option></select></label>
      </div>
      <button type="button" class="btn-primary-luxury" data-report-filter>Xem lợi nhuận</button>
      <div data-report-output aria-live="polite"></div>`, '', form => {
      const output = form.querySelector('[data-report-output]');
      const filter = form.querySelector('[data-report-filter]');
      async function refresh() {
        const params = Object.fromEntries([...new FormData(form)].filter(([, value]) => value));
        filter.disabled = true;
        try {
          const data = await get('/api/v1/admin/reports/gross-margin', params);
          const s = data.summary;
          output.innerHTML = `<p><strong>Doanh thu:</strong> ${currency(s.revenue)} · <strong>Giá vốn (COGS):</strong> ${currency(s.cogs)} · <strong>Lợi nhuận gộp:</strong> ${currency(s.grossProfit)} (${s.marginPercent}%) · <strong>Độ phủ giá vốn:</strong> ${s.costCoveragePercent}%</p>
            ${s.missingCostLines > 0 ? `<p class="admin-muted">Lưu ý: có ${s.missingCostLines} dòng bán chưa gán giá vốn (cần cập nhật costPrice cho sản phẩm).</p>` : ''}
            ${table(['Sản phẩm', 'SL bán', 'Doanh thu', 'Giá vốn', 'Lợi nhuận gộp', 'Biên LN %'],
            data.products.map(r => [r.product_name, r.units, currency(r.revenue), currency(r.cogs), currency(r.gross_profit), `${r.margin_percent}%`]))}`;
        } catch (error) {
          output.innerHTML = `<p>${Commerce.escape(error.message)}</p>`;
        } finally { filter.disabled = false; }
      }
      filter.onclick = refresh;
      void refresh();
    });
  }

  function openInventoryMovements() {
    void Commerce.dialog('Sổ biến động tồn kho theo kỳ & biến thể', `
      <div class="admin-report-filters">
        <label>Từ ngày<input type="date" name="from"></label>
        <label>Đến ngày<input type="date" name="to"></label>
        <label>Loại biến động<select name="movementType"><option value="">Tất cả</option><option value="IMPORT">Nhập kho</option><option value="EXPORT">Xuất kho</option><option value="RESERVE">Giữ kho</option><option value="RELEASE">Giải phóng</option></select></label>
      </div>
      <button type="button" class="btn-primary-luxury" data-report-filter>Xem sổ kho</button>
      <div data-report-output aria-live="polite"></div>`, '', form => {
      const output = form.querySelector('[data-report-output]');
      const filter = form.querySelector('[data-report-filter]');
      async function refresh() {
        const params = Object.fromEntries([...new FormData(form)].filter(([, value]) => value));
        filter.disabled = true;
        try {
          const data = await get('/api/v1/admin/reports/inventory-movements', params);
          const s = data.summary;
          output.innerHTML = `<p><strong>Tồn đầu kỳ:</strong> ${number(s.openingStock)} · <strong>Nhập:</strong> ${number(s.imported)} · <strong>Giữ/Xuất:</strong> ${number(s.reserved + s.exported)} · <strong>Giải phóng:</strong> ${number(s.released)} · <strong>Tồn cuối kỳ:</strong> ${number(s.closingStock)}</p>
            <h3>Theo biến thể</h3>${table(['Sản phẩm', 'Size / Màu', 'Đầu kỳ', 'Nhập', 'Giữ', 'Giải phóng', 'Cuối kỳ'],
            data.variants.map(v => [v.product_name, `${v.size} / ${v.color}`, number(v.opening_stock), number(v.imported_qty), number(v.reserved_qty), number(v.released_qty), number(v.closing_stock)]))}
            <h3>Nhật ký biến động gần đây</h3>${table(['Thời gian', 'Sản phẩm', 'Biến thể', 'Loại', 'Thay đổi', 'Nguồn', 'Ghi chú'],
            data.movements.slice(0, 50).map(m => [new Date(m.created_at).toLocaleString('vi-VN'), m.product_name, `${m.size}/${m.color}`, m.movement_type, m.quantity_delta, `${m.source_type} ${m.source_ref || ''}`, m.note || '—']))}`;
        } catch (error) {
          output.innerHTML = `<p>${Commerce.escape(error.message)}</p>`;
        } finally { filter.disabled = false; }
      }
      filter.onclick = refresh;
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

  const reportModals = {
    'cash-flow': openCashFlow,
    reconciliation: openReconciliation,
    refunds: openRefundsModal,
    'gross-margin': openGrossMargin,
    'inventory-movements': openInventoryMovements
  };

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-kpi]').forEach(button => {
      button.onclick = () => button.dataset.kpi === 'revenue' ? openRevenue() : openDetail(button.dataset.kpi);
    });
    document.querySelectorAll('[data-report-modal]').forEach(button => {
      const handler = reportModals[button.dataset.reportModal];
      if (handler) button.onclick = handler;
    });
  });
  window.alert = message => { void Commerce.notify(String(message)); };
  window.AdminDashboard = { request, get, load, orders, status };
})();
