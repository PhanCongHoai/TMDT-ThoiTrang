(() => {
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const money = value => Number(value || 0).toLocaleString('en-US') + ' ₫';
  const stateLabel = value => ({ AVAILABLE: 'Có thể sử dụng', USED: 'Đã sử dụng', EXPIRED: 'Hết hạn', REVOKED: 'Đã thu hồi', RESERVED: 'Đang giữ cho đơn hàng' }[value] || value);
  const statusClass = value => String(value || '').toLowerCase();
  async function ensureUser() { try { const user = await ApiClient.request('/api/v1/auth/me'); if (user.status === 'success') return user.data; } catch {} location.href = 'login.html?return=voucher-wallet.html'; return null; }
  async function request(url, options = {}) { const response = await ApiClient.request(url, options); if (response.status !== 'success') throw new Error(response.message || 'Không thể tải dữ liệu Ví ưu đãi.'); return response.data; }
  const campaignDiscount = campaign => campaign.voucherType === 'FREE_SHIPPING' ? 'FREESHIP' : campaign.voucherType.includes('PERCENT') ? `-${Number(campaign.discountValue)}%` : `-${money(campaign.discountValue)}`;
  const campaignStateLabel = campaign => campaign.claimState === 'CLAIMED' ? 'Đã nhận' : campaign.claimState === 'SOLD_OUT' ? 'Đã hết voucher' : campaign.claimState === 'UPCOMING' ? 'Sắp mở nhận' : campaign.claimState === 'NOT_ELIGIBLE' ? 'Không thuộc nhóm áp dụng' : 'Đang mở nhận';
  async function loadClaimCampaigns() {
    const list = document.getElementById('voucher-campaign-list');
    if (!list) return;
    const data = await request('/api/v1/vouchers/campaigns?limit=20');
    list.innerHTML = data.items?.length ? data.items.map(campaign => `<article class="voucher-campaign-card ${campaign.canClaim ? 'is-available' : 'is-disabled'}"><div class="voucher-campaign-card-main"><div class="voucher-campaign-card-top"><span class="voucher-campaign-label">${escape(campaignStateLabel(campaign))}</span><span class="voucher-campaign-quota">Còn ${Number(campaign.remainingRecipients || 0).toLocaleString('en-US')} suất</span></div><h3>${escape(campaign.name)}</h3><p>${escape(campaign.description || 'Ưu đãi giới hạn dành cho khách hàng AURALIÈ.')}</p><div class="voucher-campaign-meta"><span><i class="fa-solid fa-ticket"></i> ${escape(campaign.templateName || 'Voucher AURALIÈ')}</span><span><i class="fa-solid fa-tag"></i> ${escape(campaignDiscount(campaign))}</span><span><i class="fa-solid fa-user-check"></i> ${Number(campaign.perCustomer || 1)} voucher/tài khoản</span></div></div><div class="voucher-campaign-card-action"><strong>${escape(campaignDiscount(campaign))}</strong><button type="button" class="voucher-claim-button" data-claim-campaign="${Number(campaign.id)}" ${campaign.canClaim ? '' : 'disabled'}>${campaign.canClaim ? 'Nhận voucher' : escape(campaign.reason || campaignStateLabel(campaign))}</button></div></article>`).join('') : '<p class="voucher-empty">Hiện chưa có chiến dịch voucher mở nhận.</p>';
    list.querySelectorAll('[data-claim-campaign]').forEach(button => button.onclick = async () => {
      const campaignId = Number(button.dataset.claimCampaign);
      if (!campaignId || button.disabled) return;
      button.disabled = true;
      button.textContent = 'Đang giữ suất…';
      try {
        await request(`/api/v1/vouchers/campaigns/${campaignId}/claim`, { method: 'POST', body: JSON.stringify({}) });
        button.textContent = 'Đã nhận thành công';
        button.classList.add('is-success');
        await Promise.all([loadWallet(), loadNotifications(), loadClaimCampaigns()]);
      } catch (error) {
        button.disabled = false;
        button.textContent = 'Nhận voucher';
        await loadClaimCampaigns();
        window.showLuxuryAlert?.({ title: 'Không thể nhận voucher', message: error.message, type: 'customer', btnText: 'Đã hiểu', autoCloseMs: 2200 });
      }
    });
  }
  async function loadWallet(status = '') {
    const data = await request('/api/v1/vouchers/wallet' + (status ? `?status=${encodeURIComponent(status)}` : ''));
    const list = document.getElementById('voucher-wallet-list');
    list.innerHTML = data.items?.length ? data.items.map(v => `<article class="voucher-ticket"><div class="voucher-ticket-edge"></div><div><h3>${escape(v.name)}</h3><p>${escape(v.description || 'Ưu đãi riêng từ AURALIÈ')}</p><div class="voucher-ticket-meta"><span>Nhận: ${new Date(v.received_at).toLocaleDateString('vi-VN')}</span><span>Hạn: ${new Date(v.expires_at).toLocaleDateString('vi-VN')}</span><span>Nguồn: ${escape(v.campaign_name || (v.source_type === 'MANUAL' ? 'Admin tặng riêng' : 'Chiến dịch AURALIÈ'))}</span></div></div><div class="voucher-ticket-value"><strong>${v.voucher_type === 'FREE_SHIPPING' ? 'FREESHIP' : v.voucher_type.includes('PERCENT') ? `-${Number(v.discount_value)}%` : `-${money(v.discount_value)}`}</strong><span class="voucher-state ${statusClass(v.status)}">${escape(stateLabel(v.status))}</span></div></article>`).join('') : '<p class="voucher-empty">Ví ưu đãi chưa có voucher phù hợp.</p>';
  }
  async function loadNotifications() {
    const data = await request('/api/v1/vouchers/notifications?limit=20');
    const unread = (data.items || []).filter(item => !item.is_read).length;
    document.getElementById('voucher-unread-count').textContent = unread;
    document.getElementById('voucher-notifications').innerHTML = data.items?.length ? data.items.map(n => `<article class="voucher-notification ${n.is_read ? '' : 'unread'}" data-notification-id="${Number(n.id)}"><strong>${escape(n.title)}</strong><p>${escape(n.content)}</p><small>${new Date(n.created_at).toLocaleString('vi-VN')}</small></article>`).join('') : '<p class="voucher-empty">Chưa có thông báo voucher.</p>';
    document.querySelectorAll('[data-notification-id]').forEach(node => node.onclick = async () => { if (node.classList.contains('unread')) { await request(`/api/v1/vouchers/notifications/${node.dataset.notificationId}/read`, { method: 'PATCH' }); await loadNotifications(); } });
  }
  document.addEventListener('DOMContentLoaded', async () => {
    if (!await ensureUser()) return;
    document.querySelectorAll('.voucher-wallet-tabs button').forEach(button => button.onclick = async () => { document.querySelectorAll('.voucher-wallet-tabs button').forEach(item => item.classList.toggle('active', item === button)); await loadWallet(button.dataset.status); });
    void loadClaimCampaigns().catch(() => {});
    try { await Promise.all([loadWallet(), loadNotifications()]); } catch (error) { document.getElementById('voucher-wallet-list').innerHTML = `<p class="voucher-empty">${escape(error.message)}</p>`; }
  });
})();
