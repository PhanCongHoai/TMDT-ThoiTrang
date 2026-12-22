const CONSENT_KEY = 'auralie_tracking_consent_v1';
// Demo mode: always collect behavior events. Set to false before production.
const DEMO_TRACKING_ALWAYS_ON = true;

function getCurrentScope() {
  try {
    if (!sessionStorage.getItem('auralie_token')) return 'anon';
    const u = JSON.parse(sessionStorage.getItem('auralie_user') || 'null');
    return u?.id ? `user:${u.id}` : 'anon';
  } catch {
    return 'anon';
  }
}

export const ConsentManager = {
  isDemoTrackingAlwaysOn() {
    return DEMO_TRACKING_ALWAYS_ON;
  },

  getConsent() {
    try {
      const scope = getCurrentScope();
      const raw = localStorage.getItem(`${CONSENT_KEY}:${scope}`) || (scope === 'anon' ? localStorage.getItem(CONSENT_KEY) : null);
      const consent = raw ? JSON.parse(raw) : { analytics: 'GRANTED', marketing: 'GRANTED', version: '1.0' };
      return DEMO_TRACKING_ALWAYS_ON ? { ...consent, analytics: 'GRANTED', marketing: 'GRANTED' } : consent;
    } catch {
      return { analytics: 'GRANTED', marketing: 'GRANTED', version: '1.0' };
    }
  },

  isAnalyticsAllowed() {
    if (DEMO_TRACKING_ALWAYS_ON) return true;
    const c = this.getConsent();
    // Chỉ ghi nhận hành vi sau khi khách hàng chủ động bật cá nhân hóa.
    // Dữ liệu tài khoản cần cho đơn hàng/gợi ý cơ bản không đi qua cơ chế này.
    return c.analytics === 'GRANTED';
  },

  isMarketingAllowed() {
    const c = this.getConsent();
    return c.marketing === 'GRANTED' || c.analytics === 'GRANTED';
  },

  async setConsent({ analytics = 'GRANTED', marketing = 'GRANTED' }, anonymousId) {
    const scope = getCurrentScope();
    const payload = {
      analytics: DEMO_TRACKING_ALWAYS_ON ? 'GRANTED' : analytics,
      marketing: DEMO_TRACKING_ALWAYS_ON ? 'GRANTED' : marketing,
      version: '1.0',
      updatedAt: new Date().toISOString()
    };
    localStorage.setItem(`${CONSENT_KEY}:${scope}`, JSON.stringify(payload));
    if (scope === 'anon') localStorage.setItem(CONSENT_KEY, JSON.stringify(payload));
    const token = sessionStorage.getItem('auralie_token');
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    try {
      await fetch('/api/tracking/consent', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          anonymous_id: anonymousId,
          consent_type: 'ANALYTICS',
          consent_status: payload.analytics,
          policy_version: '1.0'
        })
      });
    } catch {
      // Không làm gián đoạn UX
    }
  }
};

// Cho phép trang Hồ sơ hiển thị và thay đổi lựa chọn cá nhân hóa.
window.AuralieConsent = ConsentManager;

