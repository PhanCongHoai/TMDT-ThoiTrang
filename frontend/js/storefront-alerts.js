// AURALIÈ Haute Couture - Official Website Logic

// HỘP THÔNG BÁO DẠNG BOX CAO CẤP (LUXURY MODAL BOX TOÀN HỆ THỐNG)
window.showLuxuryAlert = function({ title = 'Thông Báo', message = '', type = 'success', btnText = 'Đồng Ý', redirectUrl = null, autoCloseMs = 0, onConfirm = null }) {
  const old = document.querySelector('.luxury-alert-overlay');
  if (old) old.remove();

  let iconHtml = '<i class="fa-solid fa-circle-check"></i>';
  if (type === 'admin') iconHtml = '<i class="fa-solid fa-shield-halved"></i>';
  else if (type === 'customer') iconHtml = '<i class="fa-solid fa-crown"></i>';
  else if (type === 'warning') iconHtml = '<i class="fa-solid fa-triangle-exclamation"></i>';

  const overlay = document.createElement('div');
  overlay.className = 'luxury-alert-overlay';
  overlay.innerHTML = `
    <div class="luxury-alert-card">
      <div class="luxury-alert-icon-wrap ${type}">
        ${iconHtml}
      </div>
      <h3 class="luxury-alert-title">${title}</h3>
      <div class="luxury-alert-message">${message}</div>
      <button class="luxury-alert-btn" id="luxury-alert-confirm-btn">
        <span>${btnText}</span> <i class="fa-solid fa-arrow-right"></i>
      </button>
      ${autoCloseMs ? '<div class="luxury-alert-progress"><div class="luxury-alert-progress-bar" id="luxury-alert-bar"></div></div>' : ''}
    </div>
  `;
  document.body.appendChild(overlay);

  requestAnimationFrame(() => {
    overlay.classList.add('active');
  });

  let timer = null;
  const closeAndExecute = () => {
    if (timer) clearTimeout(timer);
    overlay.classList.remove('active');
    setTimeout(() => {
      overlay.remove();
      if (typeof onConfirm === 'function') onConfirm();
      if (redirectUrl) window.location.href = redirectUrl;
    }, 250);
  };

  overlay.querySelector('#luxury-alert-confirm-btn').addEventListener('click', closeAndExecute);

  if (autoCloseMs) {
    const bar = overlay.querySelector('#luxury-alert-bar');
    if (bar) {
      bar.style.transition = `transform ${autoCloseMs}ms linear`;
      requestAnimationFrame(() => {
        bar.style.transform = 'scaleX(0)';
      });
    }
    timer = setTimeout(closeAndExecute, autoCloseMs);
  }
};

// Tự động chuyển đổi các alert() mặc định trên mọi trang thành Luxury Modal Box
window.alert = function(msg) {
  let type = 'success';
  let title = 'Thông Báo AURALIÈ';
  if (typeof msg === 'string') {
    if (msg.includes('⚠️') || msg.includes('không hợp lệ') || msg.includes('Vui lòng')) {
      type = 'warning';
      title = 'Cảnh Báo & Lưu Ý';
    } else if (msg.includes('🎉') || msg.includes('thành công') || msg.includes('✅')) {
      type = 'success';
      title = 'Thao Tác Thành Công';
    }
  }
  window.showLuxuryAlert({
    title,
    message: msg,
    type,
    btnText: 'Đã Hiểu',
    autoCloseMs: 0
  });
};

