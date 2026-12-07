import { ConsentManager } from './consentManager.js';
import { IdentityManager } from './identityManager.js';
import { SessionManager } from './sessionManager.js';
import { EventQueue } from './eventQueue.js';
import { EventTracker } from './eventTracker.js';

const isInternalAdminTraffic = () => {
  if (window.location.pathname.includes('admin.html')) return true;
  if (!sessionStorage.getItem('auralie_token')) return false;
  try {
    const u = JSON.parse(sessionStorage.getItem('auralie_user') || 'null');
    return u?.role === 'ADMIN';
  } catch {
    return false;
  }
};

const AuralieTracking = {
  _heartbeatTimer: null,

  init() {
    if (isInternalAdminTraffic()) return;
    const anonId = IdentityManager.getAnonymousId();
    const sessionId = SessionManager.getOrCreateSession(anonId);
    if (sessionStorage.getItem('auralie_token')) {
      const linkKey = `auralie_sess_uid_linked_${sessionId}`;
      if (!sessionStorage.getItem(linkKey)) {
        sessionStorage.setItem(linkKey, '1');
        SessionManager.notifyStart(sessionId, anonId);
      }
    }
    EventQueue.startAutoFlush();

    if (!this._heartbeatTimer) {
      this._heartbeatTimer = setInterval(() => {
        if (document.visibilityState === 'visible' && !isInternalAdminTraffic()) {
          SessionManager.sendHeartbeat(SessionManager.getOrCreateSession(IdentityManager.getAnonymousId()), false);
        }
      }, 30000);
    }

    // Ghi nhận page_view tự động
    EventTracker.track('page_view', {
      properties: { title: document.title },
      dedupeKey: `pv:${window.location.pathname}`
    });

    // Theo dõi page_duration & page_exit khi rời trang
    const enterTime = Date.now();
    let maxScroll = 0;
    window.addEventListener('scroll', () => {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      if (h > 0) {
        const pct = Math.min(100, Math.round((window.scrollY / h) * 100));
        if (pct > maxScroll) maxScroll = pct;
      }
    }, { passive: true });

    window.addEventListener('pagehide', () => {
      const durationSec = Math.round((Date.now() - enterTime) / 1000);
      EventTracker.track('page_exit', {
        properties: { duration_sec: durationSec, max_scroll_pct: maxScroll }
      });
      EventQueue.flush(true);
      SessionManager.sendHeartbeat(sessionId, true);
    });

  },

  track(eventName, options = {}) {
    if (isInternalAdminTraffic()) return;
    EventTracker.track(eventName, options);
  },

  onUserAuthenticated() {
    if (isInternalAdminTraffic()) return;
    const anonId = IdentityManager.getAnonymousId();
    const sessionId = SessionManager.getOrCreateSession(anonId);
    if (!ConsentManager.isAnalyticsAllowed()) return;
    SessionManager.notifyStart(sessionId, anonId);
    EventTracker.track('login');
    EventQueue.flush();
  },

  onConsentChanged() {
    if (isInternalAdminTraffic() || !ConsentManager.isAnalyticsAllowed()) return;
    const anonId = IdentityManager.getAnonymousId();
    const sessionId = SessionManager.getOrCreateSession(anonId);
    SessionManager.notifyStart(sessionId, anonId);
    EventTracker.track('page_view', {
      properties: { title: document.title, source: 'personalization_opt_in' },
      dedupeKey: `pv-consent:${window.location.pathname}`
    });
    EventQueue.flush();
  },

  syncCart(cartItems) {
    if (isInternalAdminTraffic() || !ConsentManager.isAnalyticsAllowed()) return;
    const anonId = IdentityManager.getAnonymousId();
    const sessionId = SessionManager.getOrCreateSession(anonId);
    const token = sessionStorage.getItem('auralie_token');
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    fetch('/api/tracking/cart-sync', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        anonymous_id: anonId,
        session_id: sessionId,
        cart_items: cartItems
      })
    }).catch(() => {});
  },

};

window.AuralieTracking = AuralieTracking;
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => AuralieTracking.init());
} else {
  AuralieTracking.init();
}

export default AuralieTracking;

