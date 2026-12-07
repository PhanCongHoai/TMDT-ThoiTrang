(function () {
  const escapeHtml = value => {
    if (window.AdminUI?.escape) return window.AdminUI.escape(String(value ?? ''));
    return String(value ?? '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  };

  const formatDateTime = value => value
    ? new Date(value).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })
    : '—';

  const feedbackLabel = value => value === 'HELPFUL'
    ? '<span style="color:#166534;font-weight:700;">Hữu ích</span>'
    : '<span style="color:#b91c1c;font-weight:700;">Chưa đúng</span>';

  const renderDistribution = (rows, labelMap = {}) => rows?.length
    ? rows.map(row => `<div style="display:flex;justify-content:space-between;gap:12px;padding:5px 0;border-bottom:1px solid #f0eee9;">
        <span>${escapeHtml(labelMap[row.feedback_status] || row.feedback_status || row.intent_detected || 'Khác')}</span>
        <strong>${Number(row.total || 0)}</strong>
      </div>`).join('')
    : '<span style="color:#888;">Chưa có dữ liệu.</span>';

  window.loadAIQuality = async (page = 1) => {
    const tbody = document.getElementById('ai-quality-tbody');
    if (!tbody) return;
    const params = {
      page: String(Math.max(1, Number(page) || 1)),
      limit: '10',
      feedback: document.getElementById('ai-quality-feedback')?.value || 'ALL'
    };
    const from = document.getElementById('ai-quality-from')?.value;
    const to = document.getElementById('ai-quality-to')?.value;
    if (from) params.from = from;
    if (to) params.to = to;

    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;">Đang tải dữ liệu phản hồi AI...</td></tr>';
    try {
      const response = await window.ApiClient.get('/api/v1/admin/reports/ai-feedback', params);
      if (response.status !== 'success') throw new Error(response.message || 'Không thể tải báo cáo AI');
      const report = response.data || {};
      const summary = report.summary || {};
      const summaryEl = document.getElementById('ai-quality-summary');
      if (summaryEl) {
        const cards = [
          ['Tổng phản hồi', Number(summary.totalFeedback || 0), '#faf8f5', '#333'],
          ['Hữu ích', Number(summary.helpfulCount || 0), '#ecfdf5', '#166534'],
          ['Chưa đúng', Number(summary.notHelpfulCount || 0), '#fff1f2', '#b91c1c'],
          ['Tỷ lệ hữu ích', `${Number(summary.helpfulRate || 0)}%`, '#fff7ed', '#9a3412'],
          ['Có ghi chú lỗi', Number(summary.notedCount || 0), '#eff6ff', '#1d4ed8']
        ];
        cards.push(['Guardrail can thiệp trong kỳ', Number(summary.guardrailCount || 0), '#f5f3ff', '#6d28d9']);
        summaryEl.innerHTML = cards.map(([label, value, background, color]) => `
          <div style="padding:14px;border:1px solid #e5dfd5;border-radius:8px;background:${background};">
            <div style="font-size:12px;color:#666;">${label}</div>
            <div style="font-size:22px;font-weight:700;color:${color};margin-top:4px;">${value}</div>
          </div>`).join('');
      }

      const statusEl = document.getElementById('ai-quality-status-distribution');
      if (statusEl) statusEl.innerHTML = renderDistribution(report.statusDistribution, {
        HELPFUL: 'Hữu ích', NOT_HELPFUL: 'Chưa đúng'
      });
      const intentEl = document.getElementById('ai-quality-intent-distribution');
      if (intentEl) intentEl.innerHTML = renderDistribution(report.intentDistribution);

      const items = Array.isArray(report.items) ? report.items : [];
      tbody.innerHTML = items.length ? items.map(row => `
        <tr>
          <td style="white-space:nowrap;">${escapeHtml(formatDateTime(row.feedback_at))}</td>
          <td>${feedbackLabel(row.feedback_status)}</td>
          <td style="max-width:220px;" title="${escapeHtml(row.first_question)}">${escapeHtml(row.first_question || '—')}</td>
          <td><code>${escapeHtml(row.intent_detected || 'GENERAL_QUERY')}</code></td>
          <td style="max-width:180px;" title="${escapeHtml(row.feedback_note)}">${escapeHtml(row.feedback_note || '—')}</td>
          <td style="max-width:300px;" title="${escapeHtml(row.ai_reply)}">${escapeHtml(row.ai_reply || '—')}</td>
        </tr>`).join('') : '<tr><td colspan="6" style="text-align:center;color:#777;">Chưa có phản hồi theo bộ lọc.</td></tr>';

      const pagination = document.getElementById('ai-quality-pagination');
      if (pagination && window.Commerce?.renderPagination) {
        window.Commerce.renderPagination(pagination, report.pagination || null, nextPage => {
          void window.loadAIQuality(nextPage);
        }, 'phản hồi AI');
      }
    } catch (error) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#b91c1c;">${escapeHtml(error.message || 'Lỗi tải báo cáo AI')}</td></tr>`;
    }
  };
})();
