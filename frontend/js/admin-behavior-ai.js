let funnelChartInst = null;
let behaviorTimelineChartInst = null;
let behaviorTimelineChartType = null;
let behaviorDeviceChartInst = null;
let forecastChartInst = null;
let behTopProductsPage = 1;
let behSearchPage = 1;
let behPagesPage = 1;
let behAbandonedPage = 1;
let behFeedPage = 1;
let behLiveEnabled = true;
let behSseController = null;
let behPollTimer = null;
let behRecentEvents = [];
let behFeedSearchTimer = null;
let behAbandonedSearchTimer = null;
const BEHAVIOR_AUTO_REFRESH_MS = 60_000;
let behaviorMetricsRequestVersion = 0;

const BEH_EVENT_LABELS = {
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
  wishlist_remove: 'Bỏ yêu thích',
  search: 'Tìm kiếm',
  search_no_result: 'Tìm 0 kết quả',
  search_result_click: 'Click KQ tìm kiếm',
  checkout_start: 'Bắt đầu thanh toán',
  checkout_information_submit: 'Gửi TT giao hàng',
  payment_method_select: 'Chọn PT thanh toán',
  coupon_apply: 'Áp mã ưu đãi',
  purchase: 'Đặt hàng thành công',
  banner_view: 'Xem banner',
  banner_click: 'Nhấp banner'
};

function getBehaviorRangeQuery({ forceRefresh = false } = {}) {
  const range = document.getElementById('beh-range-select')?.value || '30d';
  const params = new URLSearchParams({ range });
  if (forceRefresh) params.set('_refresh', `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  if (range === 'custom') {
    const from = document.getElementById('beh-from-date')?.value;
    const to = document.getElementById('beh-to-date')?.value;
    if (from) params.set('from', from);
    if (to) params.set('to', to);
  }
  return params;
}

window.onBehaviorRangeChange = () => {
  const range = document.getElementById('beh-range-select')?.value || '30d';
  const customBox = document.getElementById('beh-custom-dates');
  if (customBox) {
    customBox.style.display = range === 'custom' ? 'flex' : 'none';
  }
  if (range !== 'custom') {
    void window.loadBehaviorAnalytics(1, true);
  }
};

window.filterBehaviorLiveFeed = () => {
  clearTimeout(behFeedSearchTimer);
  behFeedSearchTimer = setTimeout(() => void window.refreshRealtimeSnapshot(1), 250);
};

window.filterAbandonedCarts = () => {
  clearTimeout(behAbandonedSearchTimer);
  behAbandonedSearchTimer = setTimeout(() => void window.loadAbandonedCarts(1), 250);
};

window.triggerBehaviorAggregation = async () => {
  const btn = document.getElementById('beh-aggregate-btn');
  if (btn) btn.disabled = true;
  try {
    await ApiClient.post('/api/admin/analytics/aggregate', {});
    await Commerce?.notify?.('Đã tổng hợp chỉ số hành vi và phát hiện bất thường hôm nay vào SQL Server.');
    void window.loadBehaviorAnalytics();
  } catch (err) {
    await Commerce?.notify?.('Không thể tổng hợp dữ liệu: ' + (err.message || 'Lỗi máy chủ'));
  } finally {
    if (btn) btn.disabled = false;
  }
};

window.exportBehaviorCsv = async () => {
  const btn = document.getElementById('beh-export-btn');
  const token = ApiClient.getToken();
  if (!token) return;
  if (btn) btn.disabled = true;
  try {
    const params = getBehaviorRangeQuery();
    const res = await fetch(`/api/admin/analytics/export?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Bao_cao_hanh_vi_AURALIE_${params.get('range') || '30d'}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  } catch (err) {
    await Commerce?.notify?.('Xuất báo cáo thất bại: ' + (err.message || 'Lỗi kết nối'));
  } finally {
    if (btn) btn.disabled = false;
  }
};

window.loadAbandonedCarts = async (page = behAbandonedPage) => {
  behAbandonedPage = Math.max(1, Number(page) || 1);
  const tbody = document.getElementById('beh-abandoned-tbody');
  const summaryEl = document.getElementById('beh-abandoned-summary');
  const pagEl = document.getElementById('beh-abandoned-pagination');
  if (!tbody) return;
  const status = document.getElementById('beh-abandoned-status')?.value || 'PENDING';
  const search = (document.getElementById('beh-abandoned-search')?.value || '').trim();
  const params = new URLSearchParams({ page: String(behAbandonedPage), limit: '10', status });
  if (search) params.set('search', search);

  try {
    const res = await ApiClient.get(`/api/admin/analytics/abandoned-carts?${params.toString()}`);
    const items = Array.isArray(res.data) ? res.data : [];
    const sum = res.summary || {};
    if (summaryEl) {
      summaryEl.textContent = `Đang bỏ quên: ${Number(sum.PENDING || 0)} · Đã thanh toán lại: ${Number(sum.RECOVERED || 0)}`;
    }
    tbody.innerHTML = items.map(row => {
      const customerHtml = row.user_id
        ? `<strong>${AdminUI.escape(row.user_name || 'Khách hàng')}</strong><div style="font-size:11px;color:#666;">${AdminUI.escape(row.user_email || `#${row.user_id}`)}</div>`
        : `<span>Khách ẩn danh</span><div style="font-size:11px;color:#888;">${AdminUI.escape(String(row.anonymous_id || '').slice(0, 14))}</div>`;
      const preview = (row.items || []).map(it => `${AdminUI.escape(it.name || 'Sản phẩm')} ×${Number(it.qty || 1)}`).join(', ');
      const badge = row.status === 'RECOVERED'
        ? '<span class="status-badge active">Đã hồi phục</span>'
        : '<span class="status-badge" style="background:#ffedd5;color:#9a3412;">Đang bỏ quên</span>';
      const journeyBtn = row.user_id
        ? `<button type="button" class="admin-action-btn btn-edit" onclick="window.openCustomerJourney(${Number(row.user_id)})"><i class="fa-solid fa-route"></i> Xem</button>`
        : '<span style="color:#aaa;font-size:11px;">Khách vãng lai</span>';
      return `
        <tr>
          <td>${customerHtml}</td>
          <td style="max-width:260px;"><strong>${Number(row.item_count || 0)} SP</strong> <span style="color:#666;font-size:11.5px;">— ${preview || 'Không có chi tiết'}</span></td>
          <td><strong>${Number(row.total_value || 0).toLocaleString('en-US')} ₫</strong></td>
          <td>${Number(row.idle_minutes || 0)} phút trước</td>
          <td>${badge}</td>
          <td>${journeyBtn}</td>
        </tr>
      `;
    }).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);">Không có giỏ hàng phù hợp bộ lọc.</td></tr>';

    if (pagEl && window.Commerce?.renderPagination) {
      window.Commerce.renderPagination(pagEl, res.pagination || null, nextPage => {
        void window.loadAbandonedCarts(nextPage);
      }, 'giỏ hàng');
    }
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#b91c1c;">Lỗi tải giỏ hàng bỏ quên: ${AdminUI.escape(err.message)}</td></tr>`;
  }
};

function formatLiveEventDetail(ev) {
  const parts = [];
  if (ev.product_name) parts.push(ev.product_name);
  let props = ev.event_properties;
  if (typeof props === 'string') {
    try { props = JSON.parse(props); } catch { props = null; }
  }
  if (props && typeof props === 'object') {
    if (props.keyword) parts.push(`Từ khóa: "${props.keyword}" (${props.result_count ?? 0} KQ)`);
    if (props.order_code) parts.push(`Đơn ${props.order_code} (${Number(props.total_amount || 0).toLocaleString('en-US')} ₫)`);
    if (props.size || props.color) parts.push([props.size && `Size ${props.size}`, props.color, props.quantity && `SL ${props.quantity}`].filter(Boolean).join(' · '));
    if (props.coupon_code) parts.push(`Mã: ${props.coupon_code}`);
    if (props.category_slug) parts.push(`Danh mục: ${props.category_slug}`);
    if (props.title && !ev.product_name) parts.push(props.title);
    if (props.duration_sec !== undefined) parts.push(`${props.duration_sec}s · cuộn ${props.max_scroll_pct || 0}%`);
  }
  return parts.join(' | ') || (ev.product_id ? `SP #${ev.product_id}` : '—');
}

function renderLiveFeedTable() {
  const tbody = document.getElementById('beh-live-feed-tbody');
  if (!tbody) return;
  if (!behRecentEvents.length) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:1.25rem; color:var(--text-muted);">Chưa ghi nhận hành vi khách hàng nào.</td></tr>';
    return;
  }
  tbody.innerHTML = behRecentEvents.slice(0, 10).map((ev, idx) => {
    const who = ev.user_name
      ? `<strong>${AdminUI.escape(ev.user_name)}</strong> <span style="color:#777;">(#${Number(ev.user_id)})</span>`
      : `<span>Khách ẩn danh</span> <span style="color:#888;font-size:11px;">(${AdminUI.escape(String(ev.anonymous_id || '').slice(0, 8))})</span>`;
    const label = BEH_EVENT_LABELS[ev.event_name] || ev.event_name;
    const isHighIntent = ['add_to_cart', 'checkout_start', 'purchase', 'product_view', 'search'].includes(ev.event_name);
    const badgeStyle = ev.event_name === 'purchase'
      ? 'background:#dcfce7;color:#166534;'
      : (isHighIntent ? 'background:#fef3c7;color:#92400e;' : 'background:#f1f5f9;color:#334155;');
    const detail = formatLiveEventDetail(ev);
    const when = Commerce.formatVietnamTime(ev.event_timestamp || Date.now());
    const journeyBtn = ev.user_id
      ? `<button type="button" class="admin-action-btn btn-edit" onclick="window.openCustomerJourney(${Number(ev.user_id)})" style="padding:3px 8px;font-size:11px;"><i class="fa-solid fa-route"></i> Xem</button>`
      : '<span style="color:#aaa;font-size:11px;">Chưa ĐN</span>';
    return `
      <tr style="${idx === 0 && ev._justArrived ? 'background:#fffbeb;' : ''}">
        <td style="white-space:nowrap;">${AdminUI.escape(when)}</td>
        <td>${who}</td>
        <td><span style="display:inline-block;padding:2px 8px;border-radius:12px;font-size:11px;font-weight:700;${badgeStyle}">${AdminUI.escape(label)}</span></td>
        <td style="max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${AdminUI.escape(detail)}">${AdminUI.escape(detail)}</td>
        <td style="max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${AdminUI.escape(ev.page_url || '/')} · ${AdminUI.escape([ev.device_type, ev.browser].filter(Boolean).join('/'))}</td>
        <td>${journeyBtn}</td>
      </tr>
    `;
  }).join('');
}

function updateLiveStatusUI(connected) {
  const box = document.getElementById('beh-live-status');
  const dot = document.getElementById('beh-live-dot');
  const txt = document.getElementById('beh-live-text');
  const btn = document.getElementById('beh-live-toggle-btn');
  if (btn) {
    btn.innerHTML = behLiveEnabled
      ? '<i class="fa-solid fa-pause"></i> Tạm dừng cập nhật 60s'
      : '<i class="fa-solid fa-play"></i> Bật cập nhật 60s';
  }
  if (!box || !dot || !txt) return;
  if (!behLiveEnabled) {
    box.style.background = '#f3f4f6';
    box.style.color = '#4b5563';
    box.style.borderColor = '#d1d5db';
    dot.style.background = '#9ca3af';
    txt.textContent = 'Đã tạm dừng';
  } else if (connected) {
    box.style.background = '#ecfdf5';
    box.style.color = '#047857';
    box.style.borderColor = '#a7f3d0';
    dot.style.background = '#10b981';
    txt.textContent = 'Tự động cập nhật mỗi 60 giây';
  } else {
    box.style.background = '#fffbeb';
    box.style.color = '#92400e';
    box.style.borderColor = '#fde68a';
    dot.style.background = '#f59e0b';
    txt.textContent = 'Đang kết nối lại...';
  }
}

async function connectBehaviorStream() {
  if (behSseController) {
    behSseController.abort();
    behSseController = null;
  }
  if (!behLiveEnabled) {
    updateLiveStatusUI(false);
    return;
  }
  const token = ApiClient.getToken();
  if (!token) return;
  behSseController = new AbortController();
  try {
    const res = await fetch('/api/admin/analytics/realtime/stream', {
      headers: { Authorization: `Bearer ${token}` },
      signal: behSseController.signal
    });
    if (!res.ok || !res.body) {
      updateLiveStatusUI(false);
      return;
    }
    updateLiveStatusUI(true);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let refreshDebounce = null;
    while (behLiveEnabled) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split('\n\n');
      buffer = frames.pop() || '';
      for (const frame of frames) {
        const dataLine = frame.split('\n').find(l => l.startsWith('data:'));
        if (!dataLine) continue;
        try {
          const payload = JSON.parse(dataLine.slice(5).trim());
          if (payload.type === 'event') {
            const activeEventFilter = document.getElementById('beh-feed-event-filter')?.value || 'ALL';
            const activeFeedSearch = (document.getElementById('beh-feed-search')?.value || '').trim();
            if (behFeedPage === 1 && !activeFeedSearch && (activeEventFilter === 'ALL' || activeEventFilter === payload.event_name)) {
              payload._justArrived = true;
              behRecentEvents = [payload, ...behRecentEvents.filter(e => e.event_id !== payload.event_id)].slice(0, 10);
              renderLiveFeedTable();
            }
            const updatedEl = document.getElementById('beh-feed-updated');
            if (updatedEl) updatedEl.textContent = `Cập nhật trực tiếp lúc ${Commerce.formatVietnamTime(new Date())}`;
          }
          clearTimeout(refreshDebounce);
          refreshDebounce = setTimeout(() => {
            void window.refreshBehaviorMetricsOnly();
            void window.refreshRealtimeSnapshot(behFeedPage);
          }, 800);
        } catch {}
      }
    }
  } catch (err) {
    if (err.name !== 'AbortError') {
      updateLiveStatusUI(false);
      if (behLiveEnabled) setTimeout(() => void connectBehaviorStream(), 4000);
    }
  }
}

window.toggleBehaviorLive = () => {
  behLiveEnabled = !behLiveEnabled;
  if (!behLiveEnabled && behSseController) {
    behSseController.abort();
    behSseController = null;
  }
  updateLiveStatusUI(behLiveEnabled);
};

window.refreshRealtimeSnapshot = async (page = behFeedPage) => {
  behFeedPage = Math.max(1, Number(page) || 1);
  const eventName = document.getElementById('beh-feed-event-filter')?.value || 'ALL';
  const search = (document.getElementById('beh-feed-search')?.value || '').trim();
  const params = new URLSearchParams({ page: String(behFeedPage), limit: '10' });
  if (eventName && eventName !== 'ALL') params.set('eventName', eventName);
  if (search) params.set('search', search);

  try {
    const rtRes = await ApiClient.get(`/api/admin/analytics/realtime?${params.toString()}`);
    if (rtRes.status !== 'success' || !rtRes.data) return;
    const rt = rtRes.data;
    const activeNowEl = document.getElementById('beh-active-now');
    const rateEl = document.getElementById('beh-events-rate');
    const pagesEl = document.getElementById('beh-active-pages');
    const updatedEl = document.getElementById('beh-feed-updated');
    const feedPagEl = document.getElementById('beh-feed-pagination');
    if (activeNowEl) activeNowEl.textContent = Number(rt.activeVisitors5m || 0).toLocaleString('en-US');
    if (rateEl) rateEl.textContent = `${rt.eventsPerMinute || 0} sự kiện/phút (${rt.eventsLast5Min || 0} / 5p)`;
    if (pagesEl) {
      const pagesHtml = Array.isArray(rt.activePages) && rt.activePages.length
        ? rt.activePages.map(pg => `<span style="display:inline-block;padding:2px 8px;margin:2px;background:#eef2ff;color:#3730a3;border-radius:12px;">${AdminUI.escape(pg.page_url)} (${Number(pg.hits)})</span>`).join('')
        : '<span style="color:#888;">Chưa có truy cập trong 15 phút qua</span>';
      pagesEl.innerHTML = `<strong>Trang đang xem nhiều (15 phút qua):</strong><div style="margin-top:4px;">${pagesHtml}</div>`;
    }
    if (Array.isArray(rt.recentEvents)) {
      behRecentEvents = rt.recentEvents;
      renderLiveFeedTable();
    }
    if (feedPagEl && window.Commerce?.renderPagination) {
      window.Commerce.renderPagination(feedPagEl, rt.pagination || null, nextPage => {
        void window.refreshRealtimeSnapshot(nextPage);
      }, 'sự kiện');
    }
    if (updatedEl) {
      updatedEl.textContent = `Đồng bộ lúc ${Commerce.formatVietnamTime(rt.serverTime || Date.now())}`;
    }
  } catch {}
};

window.refreshBehaviorMetricsOnly = async function (page = behTopProductsPage, searchPage = behSearchPage, pagesPage = behPagesPage, forceRefresh = false) {
  const requestVersion = ++behaviorMetricsRequestVersion;
  behTopProductsPage = Math.max(1, Number(page) || 1);
  behSearchPage = Math.max(1, Number(searchPage) || 1);
  behPagesPage = Math.max(1, Number(pagesPage) || 1);
  const baseParams = getBehaviorRangeQuery({ forceRefresh });
  const baseQs = baseParams.toString();
  try {
    const [ovRes, funnelRes, timelineRes, audRes, searchRes, topRes] = await Promise.all([
      ApiClient.get(`/api/admin/analytics/overview?${baseQs}`),
      ApiClient.get(`/api/admin/analytics/conversion-funnel?${baseQs}`),
      ApiClient.get(`/api/admin/analytics/timeline?${baseQs}`),
      ApiClient.get(`/api/admin/analytics/audience?${baseQs}&page=${behPagesPage}&limit=10`),
      ApiClient.get(`/api/admin/analytics/search?${baseQs}&page=${behSearchPage}&limit=10`),
      ApiClient.get(`/api/admin/analytics/top-products?${baseQs}&page=${behTopProductsPage}&limit=10`)
    ]);
    if (requestVersion !== behaviorMetricsRequestVersion) return;

    if (ovRes.status === 'success' && ovRes.data) {
      const d = ovRes.data;
      document.getElementById('beh-active-now').textContent = Number(d.activeVisitors5m || 0).toLocaleString('en-US');
      document.getElementById('beh-events-rate').textContent = `${d.eventsPerMinute || 0} sự kiện/phút (${d.eventsLast5Min || 0} / 5p)`;
      document.getElementById('beh-pageviews').textContent = `${Number(d.totalPageViews || 0).toLocaleString('en-US')} (${d.avgPagesPerSession || 0}/phiên)`;
      document.getElementById('beh-total-events').textContent = `${Number(d.totalEvents || 0).toLocaleString('en-US')} tổng sự kiện · ${AdminUI.escape(d.rangeLabel || '')}`;
      document.getElementById('beh-visitors').textContent = `${d.uniqueVisitors} (${d.newVisitors} / ${d.returningVisitors})`;
      const bounceEl = document.getElementById('beh-bounce-rate');
      if (bounceEl) bounceEl.textContent = `Tỉ lệ thoát: ${d.bounceRate || 0}% · ${Number(d.totalSessions || 0)} phiên`;
      document.getElementById('beh-prod-cart').textContent = `${d.totalProductViews} / ${d.totalCartAdds}`;
      document.getElementById('beh-add-rate').textContent = `Tỉ lệ thêm giỏ: ${d.addToCartRate || 0}%`;
      const abRateEl = document.getElementById('beh-abandon-rate');
      const abOpenEl = document.getElementById('beh-open-abandoned');
      if (abRateEl) abRateEl.textContent = `${d.cartAbandonmentRate || 0}%`;
      if (abOpenEl) abOpenEl.textContent = `${Number(d.openAbandonedCartsCount || 0)} giỏ (${Number(d.openAbandonedCartValue || 0).toLocaleString('en-US')} ₫)`;
      document.getElementById('beh-conv-rate').textContent = `${d.purchaseConversionRate}%`;
      document.getElementById('beh-valid-orders').textContent = `${Number(d.validOrders || 0)} đơn hợp lệ`;
      document.getElementById('beh-duration').textContent = `${d.avgSessionDurationSec}s`;
      const scrollEl = document.getElementById('beh-scroll-depth');
      if (scrollEl) scrollEl.textContent = `Cuộn trang TB: ${d.avgScrollDepthPct || 0}%`;
    }

    if (timelineRes.status === 'success' && timelineRes.data && typeof Chart !== 'undefined') {
      const series = timelineRes.data.series || [];
      const tlCtx = document.getElementById('behavior-timeline-chart');
      if (tlCtx) {
        const realtimeChart = ['minute5', 'minute10'].includes(timelineRes.data.granularity);
        const chartType = realtimeChart ? 'bar' : 'line';
        const titleEl = document.getElementById('beh-timeline-title');
        if (titleEl) {
          titleEl.textContent = realtimeChart
            ? `Hành Vi Real-time theo ${timelineRes.data.granularity === 'minute5' ? '5' : '10'} phút`
            : 'Xu Hướng Hành Vi Theo Thời Gian';
        }
        const labels = series.map(s => ['hour', 'minute5', 'minute10'].includes(timelineRes.data.granularity)
          ? String(s.bucket).slice(11, 16)
          : String(s.bucket));
        const colors = ['#1f2937', '#b8860b', '#d97706', '#15803d'];
        const datasets = [
          { label: 'Xem trang', data: series.map(s => Number(s.page_views || 0)) },
          { label: 'Xem SP', data: series.map(s => Number(s.product_views || 0)) },
          { label: 'Thêm giỏ', data: series.map(s => Number(s.add_to_cart || 0)) },
          { label: 'Mua hàng', data: series.map(s => Number(s.purchases || 0)) }
        ].map((dataset, index) => ({
          ...dataset,
          borderColor: colors[index],
          backgroundColor: realtimeChart ? colors[index] : (index === 0 ? 'rgba(31,41,55,0.08)' : 'transparent'),
          borderWidth: 2,
          borderRadius: realtimeChart ? 4 : 0,
          tension: realtimeChart ? 0 : 0.3,
          fill: !realtimeChart && index === 0
        }));
        if (behaviorTimelineChartInst && behaviorTimelineChartType !== chartType) {
          behaviorTimelineChartInst.destroy();
          behaviorTimelineChartInst = null;
        }
        if (behaviorTimelineChartInst) {
          behaviorTimelineChartInst.data.labels = labels;
          behaviorTimelineChartInst.data.datasets.forEach((ds, idx) => { ds.data = datasets[idx].data; });
          behaviorTimelineChartInst.update('none');
        } else {
          behaviorTimelineChartInst = new Chart(tlCtx, {
            type: chartType,
            data: { labels, datasets },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              plugins: { legend: { position: 'bottom' } },
              scales: {
                x: { ticks: { maxTicksLimit: realtimeChart ? 8 : 12 } },
                y: { beginAtZero: true, ticks: { precision: 0 } }
              }
            }
          });
          behaviorTimelineChartType = chartType;
        }
      }
    }

    if (funnelRes.status === 'success' && funnelRes.data) {
      const f = funnelRes.data;
      const nextData = [f.website_visits || 0, f.product_views || 0, f.add_to_cart || 0, f.checkout_start || 0, f.purchase_events || 0];
      const ctx = document.getElementById('behavior-funnel-chart');
      if (ctx && typeof Chart !== 'undefined') {
        if (funnelChartInst) {
          funnelChartInst.data.datasets[0].data = nextData;
          funnelChartInst.update('none');
        } else {
          funnelChartInst = new Chart(ctx, {
            type: 'bar',
            data: {
              labels: ['Truy Cập', 'Xem SP', 'Thêm Giỏ', 'Checkout', 'Mua Hàng'],
              datasets: [{
                label: 'Số Phiên (Sessions)',
                data: nextData,
                backgroundColor: ['#111', '#333', '#9a7b2c', '#d4af37', '#1f7a4c']
              }]
            },
            options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
          });
        }
      }
      const ratesEl = document.getElementById('beh-funnel-rates');
      if (ratesEl && f.rates) {
        const drop = f.dropOffs || {};
        ratesEl.innerHTML = [
          `Truy cập → Xem SP: <strong>${f.rates.visitToView}%</strong> <span style="color:#b91c1c;">(−${drop.visitToViewDropPct || 0}%)</span>`,
          `Xem SP → Giỏ: <strong>${f.rates.viewToCart}%</strong> <span style="color:#b91c1c;">(−${drop.viewToCartDropPct || 0}%)</span>`,
          `Giỏ → Checkout: <strong>${f.rates.cartToCheckout}%</strong> <span style="color:#b91c1c;">(−${drop.cartToCheckoutDropPct || 0}%)</span>`,
          `Checkout → Mua: <strong>${f.rates.checkoutToPurchase}%</strong> <span style="color:#b91c1c;">(−${drop.checkoutToPurchaseDropPct || 0}%)</span>`,
          `Toàn phễu: <strong style="color:#166534;">${f.rates.overall}%</strong>`
        ].map(item => `<span style="background:#faf8f5;border:1px solid #e5dfd5;padding:3px 8px;border-radius:6px;">${item}</span>`).join('');
      }
    }

    if (audRes.status === 'success' && audRes.data) {
      const aud = audRes.data;
      const devCanvas = document.getElementById('behavior-device-chart');
      const devices = aud.devices || [];
      if (devCanvas && typeof Chart !== 'undefined') {
        const labels = devices.map(d => d.label);
        const vals = devices.map(d => Number(d.sessions || 0));
        if (behaviorDeviceChartInst) {
          behaviorDeviceChartInst.data.labels = labels;
          behaviorDeviceChartInst.data.datasets[0].data = vals;
          behaviorDeviceChartInst.update('none');
        } else {
          behaviorDeviceChartInst = new Chart(devCanvas, {
            type: 'doughnut',
            data: {
              labels,
              datasets: [{ data: vals, backgroundColor: ['#111827', '#d4af37', '#0f766e', '#94a3b8'] }]
            },
            options: { responsive: true, maintainAspectRatio: false, cutout: '60%', plugins: { legend: { position: 'bottom' } } }
          });
        }
      }
      const audBox = document.getElementById('beh-audience-breakdown');
      if (audBox) {
        const srcHtml = (aud.trafficSources || []).slice(0, 5).map(s =>
          `<div style="display:flex;justify-content:space-between;border-bottom:1px dashed #eee;padding:2px 0;"><span>${AdminUI.escape(s.label)}</span><strong>${Number(s.sessions)} phiên${s.converted_sessions ? ` · ${Number(s.converted_sessions)} mua` : ''}</strong></div>`
        ).join('') || '<div style="color:#888;">Chưa có dữ liệu nguồn</div>';
        const brHtml = (aud.browsers || []).slice(0, 4).map(b =>
          `<span style="display:inline-block;padding:2px 7px;margin:2px;background:#f4efe6;border-radius:10px;font-size:11px;">${AdminUI.escape(b.label)} (${Number(b.sessions)})</span>`
        ).join('');
        const osHtml = (aud.operatingSystems || []).slice(0, 4).map(o =>
          `<span style="display:inline-block;padding:2px 7px;margin:2px;background:#eef2ff;color:#3730a3;border-radius:10px;font-size:11px;">${AdminUI.escape(o.label)} (${Number(o.sessions)})</span>`
        ).join('');
        audBox.innerHTML = `
          <div><strong>Nguồn truy cập:</strong>${srcHtml}</div>
          <div style="margin-top:6px;"><strong>Trình duyệt &amp; HĐH:</strong><div>${brHtml}${osHtml}</div></div>
        `;
      }

      const pagesTbody = document.getElementById('beh-top-pages-tbody');
      if (pagesTbody) {
        const topPages = aud.topPages || [];
        pagesTbody.innerHTML = topPages.map(pg => `
          <tr>
            <td><strong>${AdminUI.escape(pg.page_url || '/')}</strong></td>
            <td>${Number(pg.page_views || 0)}</td>
            <td>${Number(pg.unique_visitors || 0)}</td>
            <td>${pg.avg_duration_sec !== null && pg.avg_duration_sec !== undefined ? `${Number(pg.avg_duration_sec)}s` : '—'}</td>
            <td>${pg.avg_scroll_pct !== null && pg.avg_scroll_pct !== undefined ? `${Number(pg.avg_scroll_pct)}%` : '—'}</td>
          </tr>
        `).join('') || '<tr><td colspan="5" style="text-align:center;color:#888;">Chưa có dữ liệu lượt xem trang</td></tr>';
        const pagesPagEl = document.getElementById('beh-top-pages-pagination');
        if (pagesPagEl && window.Commerce?.renderPagination) {
          window.Commerce.renderPagination(pagesPagEl, aud.pagesPagination || null, nextPage => {
            void window.refreshBehaviorMetricsOnly(behTopProductsPage, behSearchPage, nextPage);
          }, 'trang');
        }
      }
    }

    if (searchRes.status === 'success' && searchRes.data) {
      const { topKeywords, noResultKeywords, pagination: searchPg } = searchRes.data;
      const topHtml = topKeywords.length
        ? topKeywords.map(k => `<span style="display:inline-block;padding:3px 9px;margin:2px;background:#f4efe6;border-radius:12px;">${AdminUI.escape(k.keyword)} <strong>(${Number(k.search_count)} tìm · CTR ${k.ctr_pct || 0}%)</strong></span>`).join('')
        : '<span style="color:#888;">Chưa có dữ liệu tìm kiếm</span>';
      const noHtml = noResultKeywords.length
        ? noResultKeywords.map(k => `<span style="display:inline-block;padding:2px 8px;margin:2px;background:#fff5f5;color:#c53030;border-radius:12px;">${AdminUI.escape(k.keyword)} (${Number(k.miss_count)})</span>`).join('')
        : '<span style="color:#888;">Không có từ khóa rỗng</span>';
      document.getElementById('beh-search-lists').innerHTML = `
        <div><strong>Từ khóa phổ biến (10/trang):</strong><div style="margin-top:4px;">${topHtml}</div></div>
        <div style="margin-top:8px;"><strong>Tìm không thấy kết quả:</strong><div style="margin-top:4px;">${noHtml}</div></div>
      `;
      const searchPagEl = document.getElementById('beh-search-pagination');
      if (searchPagEl && window.Commerce?.renderPagination) {
        window.Commerce.renderPagination(searchPagEl, searchPg || null, nextPage => {
          void window.refreshBehaviorMetricsOnly(behTopProductsPage, nextPage, behPagesPage);
        }, 'từ khóa');
      }
    }

    if (topRes.status === 'success' && Array.isArray(topRes.data)) {
      const tbody = document.getElementById('beh-top-products-tbody');
      tbody.innerHTML = topRes.data.map(p => {
        const anom = p.trend_anomaly_flag || 'NORMAL';
        const anomBadge = anom === 'SPIKE'
          ? '<span class="status-badge" style="background:#dcfce7;color:#166534;">Tăng vọt</span>'
          : (anom === 'DROP'
            ? '<span class="status-badge" style="background:#fee2e2;color:#b91c1c;">Giảm mạnh</span>'
            : '<span style="color:#64748b;font-size:12px;">Ổn định</span>');
        return `
        <tr>
          <td><strong>${AdminUI.escape(p.name)}</strong></td>
          <td>${AdminUI.escape(p.category_name || '—')}</td>
          <td>${Number(p.views || 0)} <span style="color:#777;font-size:11px;">(${Number(p.unique_viewers || 0)})</span></td>
          <td>${Number(p.cart_adds || 0)} <span style="color:#777;font-size:11px;">(${p.view_to_cart_rate || 0}%)</span></td>
          <td>${Number(p.wishlist_count || 0)}</td>
          <td><strong>${Number(p.units_sold || 0)}</strong> <span style="color:#166534;font-size:11px;">(${p.conversion_rate || 0}%)</span></td>
          <td>${Number(p.revenue || 0).toLocaleString('en-US')} ₫</td>
          <td>${anomBadge}</td>
        </tr>
      `;
      }).join('') || '<tr><td colspan="8" style="text-align:center;">Chưa có dữ liệu</td></tr>';
      const pagEl = document.getElementById('beh-top-products-pagination');
      if (pagEl && window.Commerce?.renderPagination) {
        window.Commerce.renderPagination(pagEl, topRes.pagination || null, nextPage => {
          void window.refreshBehaviorMetricsOnly(nextPage, behSearchPage, behPagesPage);
        }, 'sản phẩm');
      }
    }
  } catch (err) {
    console.error('Lỗi tải Behavior Analytics:', err);
  }
};

window.loadBehaviorAnalytics = async function (page = behTopProductsPage, forceRefresh = false) {
  await Promise.all([
    window.refreshBehaviorMetricsOnly(page, behSearchPage, behPagesPage, forceRefresh),
    window.refreshRealtimeSnapshot(behFeedPage),
    window.loadAbandonedCarts(behAbandonedPage)
  ]);
  updateLiveStatusUI(behLiveEnabled);
  if (!behPollTimer) {
    behPollTimer = setInterval(() => {
      const behaviorSection = document.getElementById('tab-sec-behavior');
      if (behLiveEnabled && document.visibilityState === 'visible' && behaviorSection && !behaviorSection.hidden) {
        void window.refreshBehaviorMetricsOnly();
        void window.refreshRealtimeSnapshot(behFeedPage);
        void window.loadAbandonedCarts(behAbandonedPage);
      }
    }, BEHAVIOR_AUTO_REFRESH_MS);
  }
};

let currentAiForecastPage = 1;
let aiForecastFiltersBound = false;
let aiForecastSearchTimer = null;

function getAIForecastFilters() {
  return {
    search: (document.getElementById('ai-forecast-search')?.value || '').trim(),
    trend: document.getElementById('ai-forecast-trend-filter')?.value || '',
    lowStockOnly: document.getElementById('ai-forecast-stock-filter')?.value || '',
    highDemandOnly: document.getElementById('ai-forecast-demand-filter')?.value || ''
  };
}

function updateAIForecastFilterCount() {
  const filters = getAIForecastFilters();
  const active = Object.values(filters).filter(Boolean).length;
  const countEl = document.getElementById('ai-forecast-filter-count');
  if (countEl) countEl.textContent = active ? `${active} bộ lọc đang áp dụng` : 'Không lọc';
}

function bindAIForecastFilters() {
  if (aiForecastFiltersBound) return;
  const search = document.getElementById('ai-forecast-search');
  const trend = document.getElementById('ai-forecast-trend-filter');
  const stock = document.getElementById('ai-forecast-stock-filter');
  const demand = document.getElementById('ai-forecast-demand-filter');
  const clear = document.getElementById('ai-forecast-clear-filters');
  if (!search || !trend || !stock || !demand || !clear) return;

  const reload = () => {
    updateAIForecastFilterCount();
    void window.loadAIForecasting(document.getElementById('ai-horizon-select')?.value || 7, 1);
  };
  search.addEventListener('input', () => {
    clearTimeout(aiForecastSearchTimer);
    aiForecastSearchTimer = setTimeout(reload, 350);
  });
  [trend, stock, demand].forEach(control => control.addEventListener('change', reload));
  clear.addEventListener('click', () => {
    search.value = '';
    trend.value = '';
    stock.value = '';
    demand.value = '';
    reload();
  });
  aiForecastFiltersBound = true;
  updateAIForecastFilterCount();
}

function updateAIForecastStatus(forecastData, performanceData) {
  const status = document.getElementById('ai-forecast-status');
  const title = document.getElementById('ai-forecast-status-title');
  const detail = document.getElementById('ai-forecast-status-detail');
  const meta = document.getElementById('ai-forecast-status-meta');
  if (!status || !title || !detail || !meta) return;

  const active = (performanceData?.versions || []).find(version => version.is_production);
  const modelLabel = active ? `${active.model_version} · ${active.model_type}` : 'Chưa có model production';
  const baseDate = forecastData?.forecastBaseDate ? new Date(forecastData.forecastBaseDate) : null;
  const validDate = baseDate && !Number.isNaN(baseDate.getTime());
  const ageDays = validDate ? Math.max(0, Math.floor((Date.now() - baseDate.getTime()) / 86400000)) : null;
  const stale = ageDays === null || ageDays > 3;

  status.className = `ai-forecast-status ${stale ? 'is-warning' : 'is-ready'}`;
  title.textContent = stale ? 'Dữ liệu dự báo cần được cập nhật' : 'Dự báo đang sẵn sàng';
  detail.textContent = validDate
    ? `${modelLabel} · dữ liệu gốc ${baseDate.toLocaleDateString('vi-VN')} · dự báo ${forecastData.horizonDays || 7} ngày`
    : `${modelLabel} · chưa có phiên dự báo`;
  meta.textContent = validDate
    ? (ageDays === 0 ? 'Dữ liệu hôm nay' : `Cập nhật ${ageDays} ngày trước`)
    : 'Chưa có dữ liệu';
}

window.loadAIForecasting = async function (days, page = 1) {
  const horizon = Number(days || document.getElementById('ai-horizon-select')?.value || 7);
  currentAiForecastPage = Math.max(1, Number(page) || 1);
  bindAIForecastFilters();
  const paginationEl = document.getElementById('ai-forecast-pagination');
  if (paginationEl) paginationEl.hidden = true;
  try {
    const filters = getAIForecastFilters();
    const forecastParams = new URLSearchParams({
      days: String(horizon),
      page: String(currentAiForecastPage),
      limit: '10'
    });
    if (filters.search) forecastParams.set('search', filters.search);
    if (filters.trend) forecastParams.set('trend', filters.trend);
    if (filters.lowStockOnly) forecastParams.set('lowStockOnly', filters.lowStockOnly);
    if (filters.highDemandOnly) forecastParams.set('highDemandOnly', filters.highDemandOnly);
    const [fcRes, perfRes] = await Promise.all([
      ApiClient.get(`/api/admin/ai/forecast?${forecastParams.toString()}`),
      ApiClient.get('/api/admin/ai/model-performance')
    ]);

    updateAIForecastStatus(fcRes.data, perfRes.data);

    if (fcRes.status === 'success' && fcRes.data) {
      const items = fcRes.data.items || [];
      const sum = fcRes.data.summary || {};
      const upCount = sum.upCount ?? items.filter(i => i.trend_direction === 'UP').length;
      const downCount = sum.downCount ?? items.filter(i => i.trend_direction === 'DOWN').length;
      const lowStockCount = sum.lowStockCount ?? items.filter(i => i.low_stock_risk).length;
      const highDemandCount = sum.highDemandCount ?? items.filter(i => Number(i.demand_score || 0) >= 70).length;

      document.getElementById('ai-total-products').textContent = sum.totalProducts ?? items.length;
      document.getElementById('ai-trend-split').textContent = `${upCount} Tăng / ${downCount} Giảm`;
      document.getElementById('ai-low-stock-count').textContent = lowStockCount;
      document.getElementById('ai-high-demand-count').textContent = highDemandCount;

      const tbody = document.getElementById('ai-forecast-tbody');
      tbody.innerHTML = items.map(item => {
        const productName = JSON.stringify(String(item.product_name || '').replace(/[\r\n]/g, ' '))
          .replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const behaviorScore = Number(item.behavior_score || 0).toFixed(0);
        const demandScore = Number(item.demand_score || 0).toFixed(0);
        const stockPressure = Number(item.stock_pressure_score || 0).toFixed(0);
        const trendBadge = item.trend_direction === 'UP'
          ? '<span style="color:#1f7a4c;font-weight:700;">▲ TĂNG</span>'
          : (item.trend_direction === 'DOWN' ? '<span style="color:#c53030;font-weight:700;">▼ GIẢM</span>' : '<span style="color:#666;">● ỔN ĐỊNH</span>');
        const stockBadge = item.low_stock_risk
          ? `<span style="background:#fff5f5;color:#c53030;padding:3px 8px;border-radius:4px;font-weight:600;display:inline-block;">${AdminUI.escape(item.alert_reason || 'Cần kiểm tra tồn kho')}<br>Nhập +${Number(item.recommended_restock_qty || 0)}</span>`
          : '<span style="color:#1f7a4c;">Đủ hàng</span>';
        return `
          <tr style="cursor:pointer;" onclick="window.loadProductForecastChart(${item.product_id}, ${productName})">
            <td><strong>${AdminUI.escape(item.product_name || '—')}</strong></td>
            <td>${AdminUI.escape(item.category_name || '—')}</td>
            <td>${item.current_stock}</td>
            <td><strong>${behaviorScore}</strong><span style="font-size:11px;color:#777;"> / 100</span></td>
            <td>${item.sales_last_7d}</td>
            <td><strong>${item.predicted_quantity}</strong></td>
            <td><strong>${demandScore}</strong><span style="font-size:11px;color:#777;"> / 100</span></td>
            <td style="font-size:12px;color:#666;">${item.confidence_low} – ${item.confidence_high}</td>
            <td style="color:${Number(stockPressure) >= 80 ? '#c53030' : '#555'};font-weight:${Number(stockPressure) >= 80 ? '700' : '400'};">${stockPressure}%</td>
            <td>${trendBadge}<div style="font-size:11px;color:#777;">${item.growth_rate_percent > 0 ? '+' : ''}${item.growth_rate_percent}%</div></td>
            <td>${stockBadge}</td>
          </tr>
        `;
      }).join('') || '<tr><td colspan="11" style="text-align:center;">Chưa có dữ liệu dự báo. Nhấn "Chạy Dự Báo" để khởi tạo.</td></tr>';

      if (items.length > 0) {
        window.loadProductForecastChart(items[0].product_id, items[0].product_name);
      }
      Commerce.renderPagination(paginationEl, fcRes.data.pagination, nextPage => {
        void window.loadAIForecasting(horizon, nextPage);
      }, 'sản phẩm');
    }

    if (perfRes.status === 'success' && perfRes.data) {
      const { versions, logs, alerts } = perfRes.data;
      const active = versions.find(v => v.is_production);
      document.getElementById('ai-active-version').textContent = active ? `${active.model_version} (${active.model_type})` : 'Chưa kích hoạt';

      const alertBox = document.getElementById('ai-alerts-box');
      const activeAlerts = (alerts || []).filter(a => !a.is_resolved);
      alertBox.innerHTML = activeAlerts.map(a => `
        <div style="padding:10px 14px;background:#fffaf0;border-left:4px solid #dd6b20;border-radius:6px;margin-bottom:8px;font-size:13px;">
          <strong>[${a.alert_type}]</strong> ${a.message}
        </div>
      `).join('');

      document.getElementById('ai-versions-list').innerHTML = (versions || []).map(v => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #f0f0f0;">
          <div>
            <strong>${v.model_version}</strong> <span style="font-size:11px;color:#666;">(${v.model_type})</span>
            <div style="font-size:11px;color:#888;">Trạng thái: ${v.is_production ? '<strong style="color:#1f7a4c;">PRODUCTION</strong>' : v.status}</div>
          </div>
          ${!v.is_production ? `<button onclick="window.rollbackModel('${v.model_version}')" style="padding:4px 10px;font-size:11px;border:1px solid #ccc;border-radius:4px;cursor:pointer;">Rollback</button>` : ''}
        </div>
      `).join('') || '<div style="color:#888;">Chưa có phiên bản nào</div>';

      document.getElementById('ai-logs-list').innerHTML = (logs || []).slice(0, 6).map(l => `
        <div style="padding:8px 0;border-bottom:1px solid #f0f0f0;">
          <div><strong>${l.trigger_type}</strong> — <span style="color:${l.status === 'SUCCESS' ? '#1f7a4c' : '#b7791f'};">${l.status}</span></div>
          <div style="font-size:12px;color:#555;">${l.message || ''} ${l.mae !== null ? `(MAE: ${l.mae}, WAPE: ${(l.wape * 100).toFixed(1)}%)` : ''}</div>
        </div>
      `).join('') || '<div style="color:#888;">Chưa có nhật ký huấn luyện/đánh giá</div>';
    }
  } catch (err) {
    console.error('Lỗi tải AI Forecasting:', err);
  }
};

window.loadProductForecastChart = async function (productId, productName) {
  try {
    const res = await ApiClient.get(`/api/admin/ai/product/${productId}/forecast`);
    if (res.status !== 'success' || !res.data) return;
    const { dailyHistory, forecasts } = res.data;
    document.getElementById('ai-chart-title').textContent = `Biểu Đồ Thực Tế & Dự Báo: ${productName || ('SP #' + productId)}`;

    const labels = (dailyHistory || []).map(h => String(h.metric_date).slice(5, 10));
    const actuals = (dailyHistory || []).map(h => h.total_units_sold);
    const fc7 = (forecasts || []).find(f => f.horizon_days === 7);
    const fc14 = (forecasts || []).find(f => f.horizon_days === 14);
    const fc30 = (forecasts || []).find(f => f.horizon_days === 30);

    const chartLabels = [...labels, '+7d', '+14d', '+30d'];
    const actualSeries = [...actuals, null, null, null];
    const forecastSeries = [...actuals.map(() => null), fc7 ? fc7.predicted_quantity : null, fc14 ? fc14.predicted_quantity : null, fc30 ? fc30.predicted_quantity : null];

    const ctx = document.getElementById('ai-forecast-chart');
    if (ctx && typeof Chart !== 'undefined') {
      if (forecastChartInst) forecastChartInst.destroy();
      forecastChartInst = new Chart(ctx, {
        type: 'line',
        data: {
          labels: chartLabels,
          datasets: [
            { label: 'Bán Thực Tế (Ngày)', data: actualSeries, borderColor: '#111', backgroundColor: 'rgba(17,17,17,0.1)', tension: 0.3 },
            { label: 'Tổng Nhu Cầu Dự Báo (7/14/30d)', data: forecastSeries, borderColor: '#d4af37', backgroundColor: 'rgba(212,175,55,0.2)', borderDash: [5, 5], tension: 0.3 }
          ]
        },
        options: { responsive: true }
      });
    }
  } catch (err) {
    console.error('Lỗi tải biểu đồ sản phẩm:', err);
  }
};

window.triggerAIAction = async function (action) {
  const endpointMap = {
    predict: '/api/admin/ai/trigger-predict',
    evaluate: '/api/admin/ai/trigger-evaluate',
    train: '/api/admin/ai/trigger-train'
  };
  const res = await ApiClient.post(endpointMap[action], {});
  await Commerce.notify(res.message || (res.data && res.data.message) || 'Đã thực thi xong!');
  window.loadAIForecasting();
};

window.rollbackModel = async function (modelVersion) {
  const confirmed = await Commerce.dialog(
    'Xác nhận rollback mô hình AI',
    `<p>Xác nhận rollback mô hình Production về phiên bản <strong>${AdminUI.escape(modelVersion)}</strong>?</p>`,
    'Xác nhận rollback'
  );
  if (!confirmed) return;
  const res = await ApiClient.post('/api/admin/ai/model/rollback', { modelVersion });
  await Commerce.notify(res.message || 'Đã rollback thành công!');
  window.loadAIForecasting();
};

// ==========================================================
// PHÂN HỆ QUẢN LÝ DANH MỤC THỜI TRANG (CATEGORY MANAGEMENT)
// ==========================================================
window.adminCategoriesData = [];

window.autoFillSlug = function (name) {
  const slugInput = document.getElementById('cat-slug');
  if (document.getElementById('cat-id').value === '') {
    const slug = String(name || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    slugInput.value = slug;
  }
};

let currentCategoriesPage = 1;
window.loadAdminCategories = async function (page = currentCategoriesPage) {
  currentCategoriesPage = Math.max(1, Number(page) || 1);
  const paginationEl = document.getElementById('admin-categories-pagination');
  if (paginationEl) paginationEl.hidden = true;
  try {
    const res = await window.ApiClient.get(`/api/v1/categories/admin?page=${currentCategoriesPage}&limit=10`);
    const categories = res.data || [];
    const pg = res.pagination || { page: currentCategoriesPage, limit: 10, total: categories.length, totalPages: 1 };
    window.adminCategoriesData = categories;

    const activeCount = categories.filter(c => c.is_active !== false && c.is_active !== 0).length;
    const subtitle = document.getElementById('admin-categories-count-subtitle');
    if (subtitle) {
      subtitle.textContent = `Tổng ${pg.total} danh mục • Trang ${pg.page}/${pg.totalPages} (${activeCount}/${categories.length} đang hiển thị trên trang này • Đã khóa thao tác xóa)`;
    }

    const tbody = document.getElementById('admin-categories-tbody');
    if (!tbody) return;

    if (categories.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding: 2rem;">Chưa có danh mục nào trong hệ thống.</td></tr>';
      return;
    }

    tbody.innerHTML = categories.map(c => {
      const isActive = c.is_active !== false && c.is_active !== 0;
      return `
      <tr style="${isActive ? '' : 'opacity: 0.72;'}">
        <td><strong>#${c.id}</strong></td>
        <td><strong style="color: var(--primary-dark); font-size: 0.95rem;">${AdminUI.escape(c.name)}</strong></td>
        <td><code style="background: #f4efe9; color: #8a6d3b; padding: 3px 8px; border-radius: 4px; font-size: 0.8rem; font-weight: 600;">${AdminUI.escape(c.slug)}</code></td>
        <td style="color: var(--text-muted); font-size: 0.82rem; max-width: 300px;">${AdminUI.escape(c.description || 'Chưa có mô tả chi tiết')}</td>
        <td style="text-align: center; white-space: nowrap;">
          <span style="background: #eef2ff; color: #3730a3; padding: 5px 14px; border-radius: 12px; font-weight: 700; font-size: 0.8rem; white-space: nowrap; display: inline-block;">
            ${c.product_count || 0} sản phẩm
          </span>
        </td>
        <td style="text-align: center; white-space: nowrap;">
          <span class="status-badge ${isActive ? 'active' : 'pending'}">
            ${isActive ? 'Đang hiển thị' : 'Đang ẩn'}
          </span>
        </td>
        <td style="text-align: center; white-space: nowrap;">
          <div class="table-actions-cell" style="justify-content: center; gap: 8px; white-space: nowrap; flex-wrap: nowrap;">
            <button onclick="window.openCategoryAttributesModal(${c.id})" class="admin-action-btn" style="background:#0f766e;color:#fff;padding:0.4rem 0.75rem;font-size:0.75rem;border-radius:6px;font-weight:600;cursor:pointer;border:none;white-space:nowrap;display:inline-flex;align-items:center;gap:4px;" title="Quản lý thuộc tính động">
              <i class="fa-solid fa-sliders"></i> Thuộc tính
            </button>
            <button onclick="window.openEditCategoryModal(${c.id})" class="admin-action-btn" style="background: linear-gradient(135deg, #c5a059, #9e7d3b); color: #ffffff; padding: 0.4rem 0.75rem; font-size: 0.75rem; border-radius: 6px; font-weight: 600; cursor: pointer; border: none; white-space: nowrap; display: inline-flex; align-items: center; gap: 4px; box-shadow: 0 2px 6px rgba(197, 160, 89, 0.35);" title="Chỉnh sửa danh mục">
              <i class="fa-solid fa-pen-to-square"></i> Sửa
            </button>
            <button onclick="window.toggleCategoryStatus(${c.id}, ${!isActive})" class="admin-action-btn" style="background: ${isActive ? '#475569' : '#15803d'}; color: #ffffff; padding: 0.4rem 0.75rem; font-size: 0.75rem; border-radius: 6px; font-weight: 600; cursor: pointer; border: none; white-space: nowrap; display: inline-flex; align-items: center; gap: 4px;" title="${isActive ? 'Ẩn danh mục này khỏi trang bán hàng' : 'Hiển thị lại danh mục này'}">
              <i class="fa-solid ${isActive ? 'fa-eye-slash' : 'fa-eye'}"></i> ${isActive ? 'Ẩn' : 'Hiện'}
            </button>
          </div>
        </td>
      </tr>
    `;
    }).join('');

    // Tự động đồng bộ sang ô chọn Danh Mục ở modal Thêm Sản Phẩm Mới
    const prodCatSelect = document.getElementById('add-prod-category');
    if (prodCatSelect) {
      const selectedCategory = prodCatSelect.value;
      prodCatSelect.innerHTML = categories.map(c => `<option value="${Number(c.id)}" data-slug="${AdminUI.escape(c.slug)}">${AdminUI.escape(c.name)}</option>`).join('');
      if (categories.some(category => String(category.id) === selectedCategory)) prodCatSelect.value = selectedCategory;
    }
    Commerce.renderPagination(paginationEl, pg, nextPage => {
      void window.loadAdminCategories(nextPage);
    }, 'danh mục');
  } catch (err) {
    console.error('Lỗi khi tải danh sách danh mục:', err);
  }
};

window.openAddCategoryModal = function () {
  document.getElementById('cat-id').value = '';
  document.getElementById('cat-name').value = '';
  document.getElementById('cat-slug').value = '';
  document.getElementById('cat-desc').value = '';
  const activeSelect = document.getElementById('cat-is-active');
  if (activeSelect) activeSelect.value = '1';
  document.getElementById('category-modal-title').textContent = 'THÊM DANH MỤC THỜI TRANG MỚI';
  const modal = document.getElementById('admin-category-modal');
  modal.classList.add('active');
  modal.setAttribute('aria-hidden', 'false');
  document.getElementById('cat-name')?.focus();
};

window.openEditCategoryModal = function (id) {
  const category = (window.adminCategoriesData || []).find(c => Number(c.id) === Number(id));
  if (!category) return;
  document.getElementById('cat-id').value = category.id;
  document.getElementById('cat-name').value = category.name;
  document.getElementById('cat-slug').value = category.slug;
  document.getElementById('cat-desc').value = category.description || '';
  const activeSelect = document.getElementById('cat-is-active');
  if (activeSelect) activeSelect.value = (category.is_active === false || category.is_active === 0) ? '0' : '1';
  document.getElementById('category-modal-title').textContent = `CHỈNH SỬA DANH MỤC (#${category.id})`;
  const modal = document.getElementById('admin-category-modal');
  modal.classList.add('active');
  modal.setAttribute('aria-hidden', 'false');
  document.getElementById('cat-name')?.focus();
};

window.closeCategoryModal = function () {
  const modal = document.getElementById('admin-category-modal');
  modal.classList.remove('active');
  modal.setAttribute('aria-hidden', 'true');
};

window.saveCategory = async function (e) {
  e.preventDefault();
  const id = document.getElementById('cat-id').value;
  const name = document.getElementById('cat-name').value.trim();
  const slug = document.getElementById('cat-slug').value.trim();
  const description = document.getElementById('cat-desc').value.trim();
  const activeSelect = document.getElementById('cat-is-active');
  const isActive = activeSelect ? activeSelect.value === '1' : true;

  if (!name) {
    await Commerce.notify('Vui lòng nhập tên danh mục.');
    return;
  }

  const saveBtn = document.getElementById('btn-save-category');
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang lưu...';
  }

  try {
    let res;
    if (id) {
      res = await window.ApiClient.put(`/api/v1/categories/${id}`, { name, slug, description, isActive });
    } else {
      res = await window.ApiClient.post('/api/v1/categories', { name, slug, description, isActive });
    }

    if (res.status === 'success') {
      window.closeCategoryModal();
      await window.loadAdminCategories();
      await Commerce.notify(res.message || 'Thao tác thành công!');
    } else {
      await Commerce.notify(res.message || 'Đã có lỗi xảy ra.');
    }
  } catch (err) {
    await Commerce.notify(err.message || 'Lỗi kết nối máy chủ.');
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.innerHTML = '<i class="fa-solid fa-check"></i> Lưu Danh Mục';
    }
  }
};

let currentAttributeCategoryId = null;

window.closeCategoryAttributesModal = function () {
  const modal = document.getElementById('admin-category-attributes-modal');
  if (!modal) return;
  modal.classList.remove('active');
  modal.setAttribute('aria-hidden', 'true');
  currentAttributeCategoryId = null;
};

window.loadCategoryAttributes = async function () {
  const categoryId = Number(currentAttributeCategoryId);
  const list = document.getElementById('admin-category-attributes-list');
  if (!categoryId || !list) return;
  list.innerHTML = '<div style="padding:0.75rem;text-align:center;color:#777;">Đang tải thuộc tính...</div>';
  try {
    const res = await window.ApiClient.get(`/api/v1/categories/${categoryId}/attributes?includeSystem=1&includeInactive=1`);
    if (res.status !== 'success') throw new Error(res.message || 'Không tải được thuộc tính.');
    const attributes = Array.isArray(res.data) ? res.data : [];
    if (!attributes.length) {
      list.innerHTML = '<div style="padding:0.75rem;text-align:center;color:#777;">Danh mục chưa có thuộc tính.</div>';
      return;
    }
    list.innerHTML = attributes.map(attribute => `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:0.75rem;border:1px solid #e2e8f0;border-radius:7px;padding:0.65rem 0.75rem;background:${attribute.is_active ? '#fff' : '#f8fafc'};opacity:${attribute.is_active ? '1' : '0.65'};">
        <div style="min-width:0;">
          <strong>${AdminUI.escape(attribute.attribute_name)}</strong>
          <code style="margin-left:0.35rem;color:#64748b;">${AdminUI.escape(attribute.attribute_code)}</code>
          <div style="font-size:0.75rem;color:#64748b;margin-top:0.2rem;">Kiểu: ${AdminUI.escape(attribute.data_type)}${attribute.is_required ? ' · Bắt buộc' : ''}${attribute.is_system ? ' · Hệ thống' : ''}</div>
        </div>
        <button type="button" onclick="window.toggleCategoryAttribute(${attribute.id}, ${!attribute.is_active})" class="admin-action-btn" style="background:${attribute.is_active ? '#475569' : '#15803d'};color:#fff;border:none;border-radius:5px;padding:0.35rem 0.55rem;white-space:nowrap;">
          ${attribute.is_active ? 'Ẩn' : 'Hiện'}
        </button>
      </div>
    `).join('');
  } catch (error) {
    list.innerHTML = `<div style="padding:0.75rem;color:#b91c1c;">${AdminUI.escape(error.message || 'Không tải được thuộc tính.')}</div>`;
  }
};

window.openCategoryAttributesModal = async function (categoryId) {
  const category = (window.adminCategoriesData || []).find(item => Number(item.id) === Number(categoryId));
  if (!category) return;
  currentAttributeCategoryId = Number(categoryId);
  document.getElementById('category-attributes-modal-name').textContent = category.name;
  document.getElementById('category-attribute-category-id').value = String(categoryId);
  document.getElementById('admin-category-attribute-form')?.reset();
  document.getElementById('category-attribute-sort').value = '100';
  const modal = document.getElementById('admin-category-attributes-modal');
  modal?.classList.add('active');
  modal?.setAttribute('aria-hidden', 'false');
  await window.loadCategoryAttributes();
};

window.saveCategoryAttribute = async function (event) {
  event.preventDefault();
  const categoryId = Number(currentAttributeCategoryId || document.getElementById('category-attribute-category-id')?.value);
  const name = document.getElementById('category-attribute-name')?.value.trim();
  const code = document.getElementById('category-attribute-code')?.value.trim();
  const dataType = document.getElementById('category-attribute-type')?.value || 'text';
  const options = (document.getElementById('category-attribute-options')?.value || '')
    .split(',').map(value => value.trim()).filter(Boolean);
  const sortOrder = Number(document.getElementById('category-attribute-sort')?.value || 100);
  const isRequired = Boolean(document.getElementById('category-attribute-required')?.checked);
  if (!categoryId || !name) {
    await Commerce.notify('Vui lòng nhập tên thuộc tính.');
    return;
  }
  try {
    const response = await window.ApiClient.post(`/api/v1/categories/${categoryId}/attributes`, {
      name, code, dataType, options, sortOrder, isRequired
    });
    if (response.status !== 'success') throw new Error(response.message || 'Không thể thêm thuộc tính.');
    document.getElementById('admin-category-attribute-form')?.reset();
    document.getElementById('category-attribute-sort').value = '100';
    await window.loadCategoryAttributes();
    await Commerce.notify('Đã thêm thuộc tính cho danh mục.');
  } catch (error) {
    await Commerce.notify(error.message || 'Không thể thêm thuộc tính.');
  }
};

window.toggleCategoryAttribute = async function (attributeId, nextActive) {
  const categoryId = Number(currentAttributeCategoryId);
  if (!categoryId) return;
  try {
    const response = await window.ApiClient.patch(`/api/v1/categories/${categoryId}/attributes/${Number(attributeId)}/status`, { isActive: Boolean(nextActive) });
    if (response.status !== 'success') throw new Error(response.message || 'Không thể cập nhật thuộc tính.');
    await window.loadCategoryAttributes();
  } catch (error) {
    await Commerce.notify(error.message || 'Không thể cập nhật thuộc tính.');
  }
};

window.toggleCategoryStatus = async function (id, nextActive) {
  const category = (window.adminCategoriesData || []).find(c => Number(c.id) === Number(id));
  const catName = AdminUI.escape(category ? category.name : '#' + id);
  const confirmed = await Commerce.dialog(
    nextActive ? 'Hiển thị lại danh mục' : 'Ẩn danh mục khỏi trang bán hàng',
    `<p>Bạn có chắc muốn <strong>${nextActive ? 'hiển thị lại' : 'ẩn khỏi trang bán hàng'}</strong> danh mục <strong>${catName}</strong>?</p>` +
    `<p>${nextActive ? 'Danh mục và sản phẩm liên quan sẽ hiển thị lại trên trang khách hàng.' : 'Khách hàng sẽ không thấy danh mục này trên trang bán hàng, dữ liệu vẫn được bảo toàn trong hệ thống.'}</p>`,
    nextActive ? 'Hiển thị lại' : 'Xác nhận ẩn'
  );
  if (!confirmed) return;

  try {
    const res = await window.ApiClient.patch(`/api/v1/categories/${id}/status`, { isActive: Boolean(nextActive) });
    if (res.status === 'success') {
      await window.loadAdminCategories();
      await Commerce.notify(res.message || 'Đã cập nhật trạng thái danh mục!');
    } else {
      await Commerce.notify(res.message || 'Cập nhật trạng thái danh mục thất bại.');
    }
  } catch (err) {
    await Commerce.notify(err.message || 'Lỗi khi cập nhật trạng thái danh mục.');
  }
};
