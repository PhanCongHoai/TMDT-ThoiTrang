(() => {
  const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
  const getToken = () => sessionStorage.getItem('auralie_token') || '';
  const state = { items: [], loading: false };

  const formatDate = value => {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : Commerce.formatVietnamDateTime(date);
  };

  const getParts = () => ({
    badge: document.querySelector('[data-user-notification-badge]'),
    list: document.querySelector('[data-user-notification-list]'),
    menu: document.querySelector('[data-user-notification-menu]'),
    trigger: document.querySelector('[data-user-notification-trigger]')
  });

  const render = (message = '') => {
    const { badge, list } = getParts();
    if (!badge || !list) return;
    const unread = state.items.filter(item => !item.is_read).length;
    badge.hidden = unread === 0;
    badge.textContent = unread > 99 ? '99+' : String(unread);
    if (message) {
      list.innerHTML = `<p class="user-notification-empty">${escape(message)}</p>`;
      return;
    }
    list.innerHTML = state.items.length
      ? state.items.slice(0, 6).map(item => `<button type="button" class="user-notification-item ${item.is_read ? '' : 'unread'}" data-user-notification-id="${Number(item.id)}"><strong>${escape(item.title || 'Thông báo AURALIÈ')}</strong><span>${escape(item.content || '')}</span><small>${escape(formatDate(item.created_at))}</small></button>`).join('')
      : '<p class="user-notification-empty">Bạn chưa có thông báo mới.</p>';
    list.querySelectorAll('[data-user-notification-id]').forEach(item => {
      item.addEventListener('click', async () => {
        const id = Number(item.dataset.userNotificationId);
        if (!id || !item.classList.contains('unread')) return;
        try {
          await fetch(`/api/v1/vouchers/notifications/${id}/read`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` }
          });
          const notification = state.items.find(row => Number(row.id) === id);
          if (notification) notification.is_read = true;
          render();
        } catch (error) {
          console.warn('[UserNotifications] Không thể đánh dấu thông báo đã đọc.', error);
        }
      });
    });
  };

  const load = async () => {
    if (state.loading) return;
    const token = getToken();
    if (!token) {
      render('Đăng nhập để xem thông báo ưu đãi.');
      return;
    }
    state.loading = true;
    try {
      const response = await fetch('/api/v1/vouchers/notifications?limit=20', {
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
        cache: 'no-store'
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.status !== 'success') throw new Error(payload.message || 'Không tải được thông báo.');
      state.items = payload.data?.items || [];
      render();
    } catch (error) {
      render('Không tải được thông báo. Vui lòng thử lại sau.');
      console.warn('[UserNotifications] Không thể tải thông báo.', error);
    } finally {
      state.loading = false;
    }
  };

  const mount = () => {
    if (location.pathname.includes('admin.html')) return;
    const actions = document.querySelector('.d-user-actions');
    if (!actions || actions.querySelector('[data-user-notification-trigger]')) return;
    const wrapper = document.createElement('div');
    wrapper.className = 'user-notification-wrap';
    wrapper.innerHTML = `<button type="button" class="d-btn-icon user-notification-trigger" data-user-notification-trigger aria-label="Mở thông báo" aria-expanded="false" aria-controls="user-notification-menu" title="Thông báo"><i class="fa-regular fa-bell" aria-hidden="true"></i><span class="user-notification-badge" data-user-notification-badge hidden>0</span></button><div class="user-notification-menu" id="user-notification-menu" data-user-notification-menu hidden><div class="user-notification-menu-header"><strong>Thông báo ưu đãi</strong><a href="voucher-wallet.html">Ví ưu đãi</a></div><div class="user-notification-list" data-user-notification-list><p class="user-notification-empty">Đang tải thông báo…</p></div><a class="user-notification-footer" href="voucher-wallet.html">Xem tất cả thông báo <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a></div>`;
    const userMenu = actions.querySelector('.user-dropdown-wrapper');
    actions.insertBefore(wrapper, userMenu || actions.firstElementChild);
    const { trigger, menu } = getParts();
    trigger?.addEventListener('click', event => {
      event.stopPropagation();
      if (!getToken()) {
        const returnTo = `${location.pathname.split('/').pop() || 'index.html'}${location.search}${location.hash}`;
        location.href = `login.html?return=${encodeURIComponent(returnTo)}`;
        return;
      }
      menu.hidden = !menu.hidden;
      trigger.setAttribute('aria-expanded', String(!menu.hidden));
      if (!menu.hidden) void load();
    });
    document.addEventListener('click', event => {
      if (menu && !menu.hidden && !event.target.closest('.user-notification-wrap')) {
        menu.hidden = true;
        trigger?.setAttribute('aria-expanded', 'false');
      }
    });
    void load();
  };

  document.addEventListener('DOMContentLoaded', mount);
  window.UserNotifications = { mount, refresh: load };
})();
