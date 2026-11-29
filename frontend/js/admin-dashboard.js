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

  function openRevenue() {
    renderReport('revenue', `
      <p>Ghi nhận doanh thu theo ngày hoàn tất đơn, sau giảm giá và các khoản hoàn được xác nhận trên đơn hoàn tất.</p>
      <div class="admin-report-filters">
        <label>Từ ngày<input type="date" name="from"></label>
        <label>Đến ngày<input type="date" name="to"></label>
        <label>Nhóm theo<select name="period"><option value="day">Ngày</option><option value="week">Tuần</option><option value="month" selected>Tháng</option><option value="quarter">Quý</option><option value="year">Năm</option></select></label>
        <label>Sản phẩm<select name="productId"><option value="">Tất cả sản phẩm</option></select></label>
      </div>
      <div style="display:flex;gap:.5rem;flex-wrap:wrap;margin:.5rem 0;">
        <button type="button" class="btn-primary-luxury" data-report-filter>Lọc doanh thu</button>
        <button type="button" class="review-pill" data-report-export><i class="fa-solid fa-file-csv"></i> Tải báo cáo CSV (Server)</button>
      </div>
      <div data-report-output aria-live="polite"></div>`, form => {
      const output = form.querySelector('[data-report-output]');
      const filter = form.querySelector('[data-report-filter]');
      const exportBtn = form.querySelector('[data-report-export]');
      const picker = form.elements.productId;
      let appliedFilters;
      async function refresh() {
        const params = Object.fromEntries([...new FormData(form)].filter(([, value]) => value));
        appliedFilters = null;
        filter.disabled = true;
        exportBtn.disabled = true;
        output.innerHTML = '<p role="status"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải dữ liệu…</p>';
        try {
          const [report, refundView] = await Promise.all([
            get('/api/v1/admin/revenue', params),
            get('/api/v1/admin/reports/refunds', params)
          ]);
          picker.replaceChildren(new Option('Tất cả sản phẩm', ''), ...report.options.map(item => new Option(item.name, item.id)));
          picker.value = params.productId || '';
          const sum = refundView.summary || {};
          output.innerHTML = `<p><strong>Trước hoàn:</strong> ${currency(sum.grossRevenue || 0)} · <strong>Hoàn trên đơn đã hoàn tất:</strong> ${currency(sum.recognizedRefundTotal || 0)} · <strong>Doanh thu sau hoàn:</strong> ${currency(sum.netRevenueAfterRefund || 0)}</p>
            <h3>Theo thời gian</h3>${table(['Kỳ', 'Đơn', 'Số lượng', 'Doanh thu', 'Hoàn tiền', 'Sau hoàn'],
            refundView.byPeriod.map(row => [periodName(params.period, row.period), row.order_count, row.units, currency(row.booked_revenue), currency(row.refunded_amount), currency(row.net_revenue)]))}
            <h3>Theo sản phẩm</h3>${table(['Sản phẩm', 'Số lượng bán', 'Doanh thu', 'Hoàn tiền', 'Sau hoàn'],
            refundView.byProduct.map(row => [row.product_name || 'Chưa có chi tiết', row.units, currency(row.booked_revenue), currency(row.refunded_amount), currency(row.net_revenue)]))}`;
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
        <label>Phương thức<select name="method"><option value="">Tất cả</option><option value="SEPAY_QR">SePay QR</option><option value="COD">COD</option><option value="VISA">VISA</option></select></label>
      </div>
      <button type="button" class="btn-primary-luxury" data-report-filter>Xem dòng tiền</button>
      <div data-report-output aria-live="polite"></div>`, form => {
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
    renderReport('refunds', `
      <div class="admin-report-filters">
        <label>Từ ngày<input type="date" name="from"></label>
        <label>Đến ngày<input type="date" name="to"></label>
        <label>Trạng thái<select name="status"><option value="ALL">Tất cả</option><option value="CONFIRMED">Đã xác nhận</option><option value="PENDING">Chờ duyệt</option><option value="REJECTED">Từ chối</option></select></label>
      </div>
      <button type="button" class="btn-primary-luxury" data-report-filter>Xem hoàn tiền</button>
      <div data-report-output aria-live="polite"></div>`, form => {
      const output = form.querySelector('[data-report-output]');
      const filter = form.querySelector('[data-report-filter]');
      async function refresh() {
        const params = Object.fromEntries([...new FormData(form)].filter(([, value]) => value));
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
              ? `<button type="button" class="admin-action-btn" data-refund-id="${Number(data.records[index].id)}">Xác nhận đã hoàn tiền</button>` : '—')}`;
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
                await refresh();
              } catch (error) { await Commerce.notify(error.message); }
              finally { button.disabled = false; }
            };
          });
        } catch (error) {
          output.innerHTML = `<p>${Commerce.escape(error.message)}</p>`;
        } finally { filter.disabled = false; }
      }
      filter.onclick = refresh;
      void refresh();
    });
  }

  function openGrossMargin() {
    renderReport('gross-margin', `
      <div class="admin-report-filters">
        <label>Từ ngày<input type="date" name="from"></label>
        <label>Đến ngày<input type="date" name="to"></label>
        <label>Nhóm theo<select name="period"><option value="day">Ngày</option><option value="week">Tuần</option><option value="month" selected>Tháng</option><option value="quarter">Quý</option><option value="year">Năm</option></select></label>
      </div>
      <button type="button" class="btn-primary-luxury" data-report-filter>Xem lợi nhuận</button>
      <div data-report-output aria-live="polite"></div>`, form => {
      const output = form.querySelector('[data-report-output]');
      const filter = form.querySelector('[data-report-filter]');
      async function refresh() {
        const params = Object.fromEntries([...new FormData(form)].filter(([, value]) => value));
        filter.disabled = true;
        try {
          const data = await get('/api/v1/admin/reports/gross-margin', params);
          const s = data.summary;
          output.innerHTML = `<p><strong>Doanh thu:</strong> ${currency(s.revenue)} · <strong>Giá vốn (COGS):</strong> ${currency(s.cogs)} · <strong>Lợi nhuận gộp:</strong> ${currency(s.grossProfit)} (${s.marginPercent}%) · <strong>Độ phủ giá vốn:</strong> ${s.costCoveragePercent}%</p>
            <p><strong>Lỗ hao hụt:</strong> ${currency(-s.inventoryLoss)} · <strong>Lợi nhuận sau hao hụt:</strong> ${currency(s.profitAfterInventoryLoss)}</p>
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
      async function refresh() {
        const params = Object.fromEntries([...new FormData(form)].filter(([, value]) => value));
        filter.disabled = true;
        try {
          const data = await get('/api/v1/admin/reports/inventory-movements', params);
          const s = data.summary;
          const movementNames = { IMPORT: 'Nhập kho', SALE: 'Xuất bán', WRITE_OFF: 'Hao hụt / loại bỏ', RESERVE: 'Giữ kho', RELEASE: 'Bỏ giữ kho', RETURN: 'Trả kho do hủy đơn' };
          output.innerHTML = `<div class="stock-report-summary"><span><strong>Đầu kỳ</strong> ${number(s.openingStock)}</span><span><strong>Nhập kho</strong> ${number(s.imported)}</span><span><strong>Xuất bán</strong> ${number(s.exported)}</span><span><strong>Hao hụt</strong> ${number(s.writtenOff)}</span><span><strong>Trả kho</strong> ${number(s.returned)}</span><span><strong>Cuối kỳ</strong> ${number(s.closingStock)}</span><span><strong>Lỗ hao hụt</strong> ${currency(-s.lossValue)}</span></div>
            <h3>Theo biến thể</h3>${table(['Sản phẩm', 'Cỡ / Màu', 'Đầu kỳ', 'Nhập', 'Xuất bán', 'Hao hụt', 'Trả kho', 'Cuối kỳ'],
            data.variants.map(v => [v.product_name, `${v.size} / ${v.color}`, number(v.opening_stock), number(v.imported_qty), number(v.exported_qty), number(v.write_off_qty), number(v.returned_qty), number(v.closing_stock)]))}
            <h3>Nhật ký biến động gần đây</h3>${table(['Thời gian', 'Sản phẩm', 'Biến thể', 'Loại', 'Số lượng', 'Nguồn', 'Lỗ'],
            data.movements.map(m => [new Date(m.created_at).toLocaleString('vi-VN'), m.product_name, `${m.size}/${m.color}`, movementNames[m.movement_type] || m.movement_type, Math.abs(m.quantity_delta), m.source_ref || '—', m.loss_value ? currency(-m.loss_value) : '—']))}`;
        } catch (error) {
          output.innerHTML = `<p>${Commerce.escape(error.message)}</p>`;
        } finally { filter.disabled = false; }
      }
      filter.onclick = refresh;
      void refresh();
    });
  }

  async function loadInventory() {
    const output = document.querySelector('#inventory-page-output');
    output.innerHTML = '<p role="status">Đang tải tồn kho…</p>';
    try {
      const rows = await get('/api/v1/admin/products/inventory');
      output.innerHTML = table(['Sản phẩm', 'Tồn hiện tại', 'Đã đi đơn'],
        rows.map(row => [row.product_name, number(row.remaining_quantity), number(row.allocated_quantity)]));
    } catch (error) {
      output.innerHTML = `<p>${Commerce.escape(error.message)}</p><button type="button" data-retry>Thử lại</button>`;
      output.querySelector('[data-retry]').onclick = loadInventory;
    }
  }

  const reportViews = {
    revenue: openRevenue,
    'cash-flow': openCashFlow,
    reconciliation: openReconciliation,
    refunds: openRefundsModal,
    'gross-margin': openGrossMargin,
    'inventory-movements': openInventoryMovements,
    inventory: loadInventory
  };

  const openView = view => reportViews[view]?.();
  window.alert = message => { void Commerce.notify(String(message)); };
  window.AdminDashboard = { request, get, load, loadInventory, openView, orders, status };
})();
