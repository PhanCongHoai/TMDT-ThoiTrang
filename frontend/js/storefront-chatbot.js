// AURALIÈ Storefront - AI Concierge, Image Search, Cart Reminder, Contact & Newsletter
document.addEventListener('DOMContentLoaded', () => {
  // 16. Luxury AI Concierge / Stylist Live Chat Widget
  const createChatWidget = () => {
    if (document.getElementById('luxury-chat-widget')) return;

    const chatDiv = document.createElement('div');
    chatDiv.id = 'luxury-chat-widget';
    chatDiv.style.cssText = 'position: fixed; bottom: 16px; right: 20px; z-index: 9999;';
    chatDiv.innerHTML = `
      <button id="chat-toggle-btn" title="Trợ lý AI AURALIÈ" style="background: var(--primary-dark); color: var(--accent-gold); border: 1px solid var(--accent-gold); width: 55px; height: 55px; border-radius: 50%; box-shadow: 0 4px 20px rgba(0,0,0,0.35); font-size: 1.4rem; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: all 0.3s ease; position: relative;">
        <i class="fa-solid fa-headset"></i>
        <span style="position: absolute; top: 0; right: 0; width: 14px; height: 14px; background: #2e7d32; border: 2px solid #fff; border-radius: 50%;"></span>
      </button>

      <div id="chat-window-box" style="display: none; position: absolute; bottom: 70px; right: 0; width: 360px; max-width: calc(100vw - 30px); background: #ffffff; border-radius: 16px; border: 1px solid var(--border-light); box-shadow: 0 12px 35px rgba(0,0,0,0.25); overflow: hidden; flex-direction: column; transition: all 0.3s ease;">
        
        <!-- Header -->
        <div style="background: var(--primary-dark); color: #fff; padding: 0.85rem 1rem; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid rgba(212, 175, 55, 0.3);">
          <div style="display: flex; align-items: center; gap: 0.6rem;">
            <div style="width: 34px; height: 34px; border-radius: 50%; background: linear-gradient(135deg, var(--accent-gold), #b38728); color: #121212; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 0.85rem; box-shadow: 0 2px 8px rgba(212,175,55,0.4);">
              <i class="fa-solid fa-sparkles"></i>
            </div>
            <div>
              <strong style="font-size: 0.9rem; display: block; color: #fff; letter-spacing: 0.5px;">AURALIÈ AI Stylist</strong>
              <span style="font-size: 0.7rem; color: var(--accent-gold); display: flex; align-items: center; gap: 0.3rem;">
                <span style="width: 6px; height: 6px; background: #4caf50; border-radius: 50%; display: inline-block;"></span> 
                Trực tuyến | AI Stylist Concierge
              </span>
            </div>
          </div>
          <div style="display: flex; align-items: center; gap: 0.45rem;">
            <button id="chat-history-btn" title="Lịch sử tư vấn AI" style="background: none; border: none; color: var(--accent-gold); font-size: 0.85rem; cursor: pointer; padding: 4px;"><i class="fa-solid fa-clock-rotate-left"></i></button>
            <button id="chat-clear-btn" title="Tạo cuộc trò chuyện mới" style="background: none; border: none; color: var(--accent-gold); font-size: 0.85rem; cursor: pointer; padding: 4px;"><i class="fa-solid fa-rotate-right"></i></button>
            <button id="chat-close-btn" title="Đóng" style="background: none; border: none; color: #fff; font-size: 1.2rem; cursor: pointer; padding: 4px; line-height: 1;">&times;</button>
          </div>
        </div>

        <!-- History Panel (Hidden by default) -->
        <div id="chat-history-panel" style="display: none; padding: 0.85rem; height: 280px; overflow-y: auto; flex-direction: column; gap: 0.55rem; font-size: 0.8rem; background: #faf8f5;">
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--border-light);padding-bottom:0.45rem;">
            <strong style="color:var(--primary-dark);">Lịch sử tư vấn đã lưu</strong>
            <button type="button" id="chat-history-back-btn" style="background:none;border:none;color:var(--accent-gold);font-weight:700;cursor:pointer;font-size:0.75rem;">← Quay lại chat</button>
          </div>
          <div id="chat-history-list" style="display:flex;flex-direction:column;gap:0.45rem;"></div>
        </div>

        <!-- Messages Area -->
        <div id="chat-messages-container" style="padding: 1rem; height: 280px; overflow-y: auto; display: flex; flex-direction: column; gap: 0.75rem; font-size: 0.82rem; background: #faf8f5;">
          <div style="background: #fff; padding: 0.8rem 0.95rem; border-radius: 14px 14px 14px 2px; max-width: 88%; border: 1px solid var(--border-light); box-shadow: 0 2px 6px rgba(0,0,0,0.04); line-height: 1.45;">
            ✨ Xin chào quý khách! Tôi là <strong>AURALIÈ AI Concierge</strong> - Trợ lý phong cách & tư vấn thời trang VIP.<br><br>Tôi có thể giúp quý khách chọn phom Size chuẩn, gợi ý túi xách phối đồ đi tiệc hoặc kiểm tra đơn hàng.
          </div>
        </div>

        <!-- Quick Action Pills -->
        <div style="padding: 0.5rem 0.75rem; background: #fff; border-top: 1px solid var(--border-light); display: flex; gap: 0.4rem; overflow-x: auto; white-space: nowrap; scrollbar-width: none;">
          <button class="chat-quick-pill" onclick="sendQuickReply('✨ Tối nay mặc gì đi tiệc?')" style="padding: 0.35rem 0.75rem; border-radius: 20px; border: 1px solid var(--accent-gold); font-size: 0.72rem; background: #faf8f5; color: var(--primary-dark); font-weight: 500; cursor: pointer; transition: all 0.2s;">✨ Phối đồ đi tiệc</button>
          <button class="chat-quick-pill" onclick="sendQuickReply('🔥 Bán chạy nhất')" style="padding: 0.35rem 0.75rem; border-radius: 20px; border: 1px solid var(--border-light); font-size: 0.72rem; background: #f5f5f5; color: #333; cursor: pointer;">🔥 Sản phẩm Hot</button>
          <button class="chat-quick-pill" onclick="sendQuickReply('Tư vấn chọn Size')" style="padding: 0.35rem 0.75rem; border-radius: 20px; border: 1px solid var(--border-light); font-size: 0.72rem; background: #f5f5f5; color: #333; cursor: pointer;">📏 Chọn Size chuẩn</button>
          <button class="chat-quick-pill" onclick="sendQuickReply('Chính sách đổi trả')" style="padding: 0.35rem 0.75rem; border-radius: 20px; border: 1px solid var(--border-light); font-size: 0.72rem; background: #f5f5f5; color: #333; cursor: pointer;">Chính sách đổi trả</button>
          <button class="chat-quick-pill" onclick="openOrderTrackerModal()" style="padding: 0.35rem 0.75rem; border-radius: 20px; border: 1px solid var(--border-light); font-size: 0.72rem; background: #f5f5f5; color: #333; cursor: pointer;">📦 Tra cứu đơn hàng</button>
        </div>

        <!-- Attachment Preview Bar (Hidden by default) -->
        <div id="chat-attachment-preview" style="display: none; padding: 0.4rem 0.75rem; background: #fff3e0; border-top: 1px solid #ffe0b2; align-items: center; justify-content: space-between; font-size: 0.75rem; color: #e65100;">
          <span style="display: flex; align-items: center; gap: 0.4rem;">
            <i class="fa-solid fa-image"></i> <span id="chat-attachment-name">ảnh_trang_phuc.jpg</span>
          </span>
          <button id="chat-remove-attachment" style="background: none; border: none; color: #e65100; cursor: pointer; font-size: 0.9rem;">&times;</button>
        </div>

        <!-- Hidden Photo Input -->
        <input type="file" id="chat-photo-input" accept="image/png,image/jpeg,image/webp" style="display: none;">

        <!-- Input Bar with Voice Mic & Attachment & Send -->
        <div style="padding: 0.6rem 0.75rem; background: #fff; border-top: 1px solid var(--border-light); display: flex; align-items: center; gap: 0.4rem;">
          <button id="chat-attach-btn" title="Gửi ảnh để AI phân tích trang phục" style="background: #f5f5f5; color: #555; border: 1px solid var(--border-light); width: 34px; height: 34px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 0.85rem; transition: all 0.2s;">
            <i class="fa-solid fa-paperclip"></i>
          </button>
          
          <button id="chat-mic-btn" title="Nói chuyện bằng giọng nói (Voice Input)" style="background: #f5f5f5; color: #555; border: 1px solid var(--border-light); width: 34px; height: 34px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 0.85rem; transition: all 0.2s;">
            <i class="fa-solid fa-microphone"></i>
          </button>

          <input type="text" id="chat-input-field" placeholder="Nhập tin nhắn hoặc nói..." style="flex: 1; padding: 0.55rem 0.85rem; border: 1px solid var(--border-light); border-radius: 20px; font-size: 0.8rem; outline: none; background: #fafafa;">
          
          <button id="chat-send-btn" title="Gửi" style="background: var(--accent-gold); color: #fff; border: none; width: 34px; height: 34px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 6px rgba(212,175,55,0.4); font-size: 0.85rem;">
            <i class="fa-solid fa-paper-plane"></i>
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(chatDiv);

    const toggleBtn = document.getElementById('chat-toggle-btn');
    const closeBtn = document.getElementById('chat-close-btn');
    const historyBtn = document.getElementById('chat-history-btn');
    const historyBackBtn = document.getElementById('chat-history-back-btn');
    const historyPanel = document.getElementById('chat-history-panel');
    const historyList = document.getElementById('chat-history-list');
    const clearBtn = document.getElementById('chat-clear-btn');
    const chatBox = document.getElementById('chat-window-box');
    const sendBtn = document.getElementById('chat-send-btn');
    const inputField = document.getElementById('chat-input-field');
    const msgContainer = document.getElementById('chat-messages-container');
    const attachBtn = document.getElementById('chat-attach-btn');
    const photoInput = document.getElementById('chat-photo-input');
    const micBtn = document.getElementById('chat-mic-btn');
    const attachPreview = document.getElementById('chat-attachment-preview');
    const attachName = document.getElementById('chat-attachment-name');
    const removeAttachBtn = document.getElementById('chat-remove-attachment');

    const CHAT_SESSION_KEY = 'auralie_ai_session_code';
    const CHAT_SESSION_LIST_KEY = 'auralie_ai_session_codes';
    let currentAttachment = null; // { name, dataUrl }
    let isRecording = false;
    let isSending = false;
    let isClearing = false;
    let historyLoaded = false;
    let historyLoadPromise = null;
    let hasUserSentMessage = false;
    const CHAT_REQUEST_TIMEOUT_MS = 18000;

    const getSavedCodes = () => {
      try {
        const arr = JSON.parse(localStorage.getItem(CHAT_SESSION_LIST_KEY) || '[]');
        return Array.isArray(arr) ? arr : [];
      } catch {
        return [];
      }
    };
    const rememberSessionCode = (code) => {
      if (!code) return;
      localStorage.setItem(CHAT_SESSION_KEY, code);
      const updated = [code, ...getSavedCodes().filter(c => c !== code)].slice(0, 20);
      localStorage.setItem(CHAT_SESSION_LIST_KEY, JSON.stringify(updated));
    };

    const escape = (val) => (window.Commerce && typeof window.Commerce.escape === 'function')
      ? window.Commerce.escape(val)
      : String(val ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

    const formatRichReply = (text) => escape(text)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\n/g, '<br>');

    const defaultGreetingHtml = `
      <div style="background: #fff; padding: 0.8rem 0.95rem; border-radius: 14px 14px 14px 2px; max-width: 88%; border: 1px solid var(--border-light); box-shadow: 0 2px 6px rgba(0,0,0,0.04); line-height: 1.45;">
        ✨ Xin chào quý khách! Tôi là <strong>AURALIÈ AI Concierge</strong> - Trợ lý phong cách & tư vấn thời trang VIP.<br><br>Tôi có thể giúp quý khách chọn phom Size chuẩn, gợi ý thiết kế đang có sẵn, hoặc kiểm tra đơn hàng.
      </div>
    `;

    const appendUserBubble = ({ text, imageUrl, imageName }) => {
      const userMsg = document.createElement('div');
      userMsg.style.cssText = 'background: var(--primary-dark); color: #fff; padding: 0.65rem 0.9rem; border-radius: 14px 14px 2px 14px; align-self: flex-end; max-width: 82%; box-shadow: 0 2px 6px rgba(0,0,0,0.1); line-height: 1.4;';
      let inner = '';
      if (imageUrl) {
        inner += `<div style="margin-bottom:0.35rem;"><img src="${escape(imageUrl)}" alt="${escape(imageName || 'Ảnh đính kèm')}" style="max-width:160px; max-height:130px; border-radius:8px; display:block; object-fit:cover;"></div>`;
      } else if (imageName) {
        inner += `<div style="font-size:0.75rem;opacity:0.85;"><i class="fa-solid fa-image"></i> <i>${escape(imageName)}</i></div>`;
      }
      if (text) inner += `<div>${escape(text).replace(/\n/g, '<br>')}</div>`;
      userMsg.innerHTML = inner;
      msgContainer.appendChild(userMsg);
    };

    const appendBotBubble = ({ reply, recommendedProducts = [], messageId = null, feedbackStatus = null, sessionCode = null }) => {
      const botMsg = document.createElement('div');
      botMsg.style.cssText = 'background: #fff; padding: 0.8rem 0.95rem; border-radius: 14px 14px 14px 2px; max-width: 90%; border: 1px solid var(--border-light); box-shadow: 0 2px 6px rgba(0,0,0,0.04); line-height: 1.45;';

      let html = `<div>${formatRichReply(reply)}</div>`;

      if (Array.isArray(recommendedProducts) && recommendedProducts.length > 0) {
        html += recommendedProducts.map(p => {
          const pid = Number(p.id);
          const productHref = `index.html?product=${pid}#catalog`;
          return `
            <div class="chat-product-card" data-id="${pid}" style="margin-top: 0.6rem; background: #faf8f5; border: 1px solid var(--accent-gold); border-radius: 8px; padding: 0.55rem; display: flex; gap: 0.55rem; align-items: center; cursor: pointer;">
              <a href="${productHref}" class="chat-view-product-link" data-id="${pid}" style="flex-shrink:0;">
                <img src="${escape(p.img || 'assets/card_1.jpg')}" alt="${escape(p.name)}" style="width: 48px; height: 55px; object-fit: cover; border-radius: 4px; display:block;">
              </a>
              <div style="flex: 1; min-width:0; font-size: 0.74rem;">
                <a href="${productHref}" class="chat-view-product-link" data-id="${pid}" style="font-weight:700; display:block; color:#121212; text-decoration:none; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escape(p.name)}</a>
                <span style="color: var(--accent-gold); font-weight: bold;">${Number(p.price || 0).toLocaleString('en-US')} ₫</span>
                <a href="${productHref}" class="chat-view-product-link" data-id="${pid}" style="display:block;font-size:0.68rem;color:#666;text-decoration:underline;margin-top:2px;">Xem chi tiết →</a>
              </div>
              <button type="button" class="chat-add-cart-btn" data-id="${pid}" data-name="${escape(p.name)}" style="background: var(--primary-dark); color: var(--accent-gold); border: 1px solid var(--accent-gold); padding: 0.35rem 0.55rem; border-radius: 4px; font-size: 0.68rem; cursor: pointer; font-weight: 600; flex-shrink:0;">
                <i class="fa-solid fa-cart-plus"></i> Thêm
              </button>
            </div>
          `;
        }).join('');
      }

      const feedbackMessageId = Number(messageId);
      if (Number.isSafeInteger(feedbackMessageId) && feedbackMessageId > 0) {
        html += `
          <div class="ai-feedback-bar" data-ai-feedback="${feedbackMessageId}" style="display:flex;align-items:center;gap:.45rem;margin-top:.7rem;padding-top:.55rem;border-top:1px solid var(--border-light);font-size:.7rem;color:#777;">
            <span style="margin-right:.15rem;">Câu trả lời này hữu ích?</span>
            <button type="button" data-feedback="HELPFUL" title="Hữu ích" style="border:1px solid #d9e8dc;background:#f4fbf5;color:#2e7d32;border-radius:14px;padding:.25rem .5rem;cursor:pointer;"><i class="fa-regular fa-thumbs-up"></i> Có</button>
            <button type="button" data-feedback="NOT_HELPFUL" title="Chưa đúng" style="border:1px solid #ead7d7;background:#fff8f8;color:#a33a3a;border-radius:14px;padding:.25rem .5rem;cursor:pointer;"><i class="fa-regular fa-thumbs-down"></i> Chưa đúng</button>
          </div>
        `;
      }

      botMsg.innerHTML = html;
      const feedbackBar = botMsg.querySelector('.ai-feedback-bar');
      if (feedbackBar) {
        const feedbackButtons = [...feedbackBar.querySelectorAll('button[data-feedback]')];
        const paintFeedback = (value) => {
          feedbackButtons.forEach(button => {
            const selected = button.dataset.feedback === value;
            button.style.fontWeight = selected ? '700' : '400';
            button.style.boxShadow = selected ? '0 0 0 2px rgba(212,175,55,.25)' : 'none';
          });
          const label = feedbackBar.querySelector('span');
          if (label && value) label.textContent = value === 'HELPFUL' ? 'Đã ghi nhận: Hữu ích.' : 'Đã ghi nhận: Chưa đúng.';
        };
        if (feedbackStatus) paintFeedback(feedbackStatus);
        feedbackButtons.forEach(button => {
          button.addEventListener('click', async () => {
            const value = button.dataset.feedback;
            let feedbackNote = '';
            if (value === 'NOT_HELPFUL' && typeof window.Commerce?.dialog === 'function') {
              const noteResult = await window.Commerce.dialog(
                'Giúp AURALIÈ cải thiện tư vấn',
                '<label>Điểm nào chưa đúng? <textarea name="note" maxlength="500" rows="3" placeholder="Ví dụ: Tôi hỏi quần tây nhưng AI lại gợi ý blazer."></textarea></label>',
                'Gửi phản hồi',
                undefined,
                'Bỏ qua'
              );
              feedbackNote = String(noteResult?.note || '').trim().slice(0, 500);
            }
            feedbackButtons.forEach(item => { item.disabled = true; item.style.opacity = '.65'; });
            try {
              await window.Commerce.request('/api/v1/ai/chat/feedback', {
                method: 'POST',
                body: JSON.stringify({
                  messageId: feedbackMessageId,
                  feedback: value,
                  ...(feedbackNote ? { note: feedbackNote } : {}),
                  sessionCode: sessionCode || localStorage.getItem(CHAT_SESSION_KEY) || undefined
                })
              });
              paintFeedback(value);
            } catch (error) {
              feedbackButtons.forEach(item => { item.disabled = false; item.style.opacity = '1'; });
              await window.Commerce?.notify?.(error.message || 'Không thể ghi nhận phản hồi lúc này.');
            }
          });
        });
      }
      botMsg.querySelectorAll('.chat-product-card').forEach(cardEl => {
        cardEl.addEventListener('click', (e) => {
          if (e.target.closest('.chat-add-cart-btn')) return;
          const pid = Number(cardEl.dataset.id);
          if (!pid) return;
          if (typeof window.openProductById === 'function' && document.getElementById('product-detail-modal')) {
            e.preventDefault();
            void window.openProductById(pid);
          } else {
            window.location.href = `index.html?product=${pid}#catalog`;
          }
        });
      });
      botMsg.querySelectorAll('.chat-add-cart-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          window.addToCart?.({ id: Number(btn.dataset.id), name: btn.dataset.name });
        });
      });
      msgContainer.appendChild(botMsg);
    };

    const showMessagesView = () => {
      if (historyPanel) historyPanel.style.display = 'none';
      if (msgContainer) msgContainer.style.display = 'flex';
    };

    const loadChatHistory = async (explicitCode = null, includeClosed = false) => {
      if (!explicitCode && historyLoadPromise) return historyLoadPromise;
      if (!explicitCode && historyLoaded) return;

      const runLoad = async () => {
        const targetCode = explicitCode || localStorage.getItem(CHAT_SESSION_KEY);
        const isLoggedIn = Boolean(window.Commerce?.token?.() || sessionStorage.getItem('auralie_token'));
        if (!explicitCode) historyLoaded = true;
        if (!targetCode && !isLoggedIn) return;
        try {
          const params = new URLSearchParams();
          if (targetCode) params.set('sessionCode', targetCode);
          if (includeClosed) params.set('includeClosed', '1');
          const qs = params.toString();
          let res = await window.Commerce.request(`/api/v1/ai/chat/history${qs ? '?' + qs : ''}`, {
            timeoutMs: CHAT_REQUEST_TIMEOUT_MS
          });

          if (!explicitCode && targetCode && !res?.session) {
            localStorage.removeItem(CHAT_SESSION_KEY);
            if (isLoggedIn) {
              res = await window.Commerce.request('/api/v1/ai/chat/history', {
                timeoutMs: CHAT_REQUEST_TIMEOUT_MS
              });
            }
          }

          const msgs = res?.messages || [];
          if (res?.session?.session_code) {
            rememberSessionCode(res.session.session_code);
          }
          if (msgs.length > 0 && (explicitCode || !hasUserSentMessage)) {
            if (explicitCode) hasUserSentMessage = false;
            msgContainer.innerHTML = defaultGreetingHtml;
            msgs.forEach(m => {
              if (m.sender_type === 'USER') {
                appendUserBubble({
                  text: m.message_text === '[Đã gửi hình ảnh trang phục]' && m.attachment_url ? '' : m.message_text,
                  imageUrl: m.attachment_url
                });
              } else {
                appendBotBubble({
                  reply: m.message_text,
                  recommendedProducts: m.metadata?.recommendedProducts || [],
                  messageId: m.id,
                  feedbackStatus: m.feedback_status,
                  sessionCode: res?.session?.session_code || targetCode
                });
              }
            });
            msgContainer.scrollTop = msgContainer.scrollHeight;
          }
        } catch {
          // Ignore stale session load error
        }
      };

      if (!explicitCode) {
        historyLoadPromise = runLoad().finally(() => { historyLoadPromise = null; });
        return historyLoadPromise;
      }
      return runLoad();
    };

    const renderSessionHistoryPanel = async (page = 1) => {
      if (!historyPanel || !historyList) return;
      msgContainer.style.display = 'none';
      historyPanel.style.display = 'flex';
      historyList.innerHTML = '<div style="padding:1rem;text-align:center;color:#777;"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải lịch sử...</div>';
      try {
        const codes = getSavedCodes();
        const params = new URLSearchParams({ page: String(Math.max(1, Number(page) || 1)), limit: '10' });
        if (codes.length) params.set('codes', codes.join(','));
        const envelope = await window.Commerce.request(`/api/v1/ai/chat/sessions?${params.toString()}`, { responseEnvelope: true });
        const sessions = Array.isArray(envelope?.data) ? envelope.data : [];
        const pg = envelope?.pagination;
        if (sessions.length === 0) {
          historyList.innerHTML = '<div style="padding:1.25rem;text-align:center;color:#777;">Chưa có cuộc trò chuyện nào được lưu.</div>';
          return;
        }
        const itemsHtml = sessions.map(s => {
          const title = escape((s.first_question || s.last_message || 'Tư vấn thời trang AURALIÈ').slice(0, 58));
          const when = s.updated_at ? Commerce.formatVietnamDateTime(s.updated_at) : '';
          const activeLabel = s.status === 'ACTIVE' ? '<span style="color:#16a34a;font-weight:700;">Đang mở</span>' : '<span style="color:#64748b;">Đã lưu</span>';
          return `
            <div class="chat-history-item" style="background:#fff;border:1px solid var(--border-light);border-radius:8px;padding:0.55rem 0.65rem;display:flex;justify-content:space-between;align-items:center;gap:0.45rem;">
              <button type="button" data-open-session="${escape(s.session_code)}" style="flex:1;min-width:0;text-align:left;background:none;border:none;padding:0;cursor:pointer;font:inherit;">
                <div style="font-weight:700;color:var(--primary-dark);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${title}</div>
                <div style="font-size:0.7rem;color:#666;margin-top:2px;">${activeLabel} · ${Number(s.message_count || 0)} tin nhắn · ${escape(when)}</div>
              </button>
              <button type="button" data-delete-session="${escape(s.session_code)}" title="Xóa khỏi lịch sử" style="background:none;border:none;color:#b91c1c;cursor:pointer;padding:4px 6px;font-size:0.8rem;">
                <i class="fa-solid fa-trash-can"></i>
              </button>
            </div>
          `;
        }).join('');
        historyList.innerHTML = `${itemsHtml}<div class="chat-history-pagination store-pagination-bar" hidden></div>`;
        const pagWrap = historyList.querySelector('.chat-history-pagination');
        if (pg) window.Commerce.renderPagination(pagWrap, pg, nextPage => void renderSessionHistoryPanel(nextPage), 'cuộc trò chuyện');

        historyList.querySelectorAll('button[data-open-session]').forEach(btn => {
          btn.addEventListener('click', async () => {
            showMessagesView();
            await loadChatHistory(btn.dataset.openSession, true);
          });
        });
        historyList.querySelectorAll('button[data-delete-session]').forEach(btn => {
          btn.addEventListener('click', async () => {
            const code = btn.dataset.deleteSession;
            btn.disabled = true;
            try {
              await window.Commerce.request(`/api/v1/ai/chat/history?sessionCode=${encodeURIComponent(code)}&permanent=1`, { method: 'DELETE' });
              const remaining = getSavedCodes().filter(c => c !== code);
              localStorage.setItem(CHAT_SESSION_LIST_KEY, JSON.stringify(remaining));
              if (localStorage.getItem(CHAT_SESSION_KEY) === code) {
                localStorage.removeItem(CHAT_SESSION_KEY);
                msgContainer.innerHTML = defaultGreetingHtml;
              }
              await renderSessionHistoryPanel();
            } catch (err) {
              btn.disabled = false;
              await window.Commerce?.notify?.(`Không thể xóa cuộc trò chuyện (${err.message}).`);
            }
          });
        });
      } catch (err) {
        historyList.innerHTML = `<div style="padding:1rem;text-align:center;color:#b91c1c;">Không tải được lịch sử (${escape(err.message)}).</div>`;
      }
    };

    toggleBtn.addEventListener('click', () => {
      const opening = chatBox.style.display === 'none';
      chatBox.style.display = opening ? 'flex' : 'none';
      if (opening) {
        showMessagesView();
        void loadChatHistory();
      }
    });
    closeBtn.addEventListener('click', () => {
      chatBox.style.display = 'none';
    });
    historyBtn?.addEventListener('click', () => {
      if (historyPanel && historyPanel.style.display === 'flex') {
        showMessagesView();
      } else {
        void renderSessionHistoryPanel();
      }
    });
    historyBackBtn?.addEventListener('click', showMessagesView);

    clearBtn.addEventListener('click', async () => {
      if (isClearing) return;
      isClearing = true;
      showMessagesView();
      const savedCode = localStorage.getItem(CHAT_SESSION_KEY);
      localStorage.removeItem(CHAT_SESSION_KEY);
      hasUserSentMessage = false;
      msgContainer.innerHTML = `
        <div style="background: #fff; padding: 0.8rem 0.95rem; border-radius: 14px 14px 14px 2px; max-width: 88%; border: 1px solid var(--border-light); box-shadow: 0 2px 6px rgba(0,0,0,0.04); line-height: 1.45;">
          🧹 <i>Đã lưu cuộc trò chuyện cũ vào Lịch sử và mở phiên mới.</i><br><br>✨ Xin chào quý khách! Tôi có thể giúp gì cho quý khách ngay lúc này?
        </div>
      `;
      try {
        if (savedCode) {
          await window.Commerce?.request?.(`/api/v1/ai/chat/history?sessionCode=${encodeURIComponent(savedCode)}`, { method: 'DELETE' }).catch(() => {});
        }
      } finally {
        isClearing = false;
      }
    });

    // Image attachment (validated base64 for AI analysis)
    attachBtn.addEventListener('click', () => photoInput.click());
    photoInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
        window.Commerce?.notify?.('Vui lòng chọn ảnh PNG, JPEG hoặc WebP có dung lượng không quá 2 MB.');
        photoInput.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        currentAttachment = { name: file.name, dataUrl: reader.result };
        attachName.textContent = file.name;
        attachPreview.style.display = 'flex';
      };
      reader.readAsDataURL(file);
    });
    removeAttachBtn.addEventListener('click', () => {
      currentAttachment = null;
      photoInput.value = '';
      attachPreview.style.display = 'none';
    });

    // Voice recognition (Web Speech API)
    micBtn.addEventListener('click', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.lang = 'vi-VN';

        if (!isRecording) {
          recognition.start();
          isRecording = true;
          micBtn.style.background = '#e53935';
          micBtn.style.color = '#fff';
          micBtn.innerHTML = '<i class="fa-solid fa-microphone-slash fa-spin"></i>';
          inputField.placeholder = 'Đang lắng nghe giọng nói của bạn...';
        } else {
          recognition.stop();
          isRecording = false;
          micBtn.style.background = '#f5f5f5';
          micBtn.style.color = '#555';
          micBtn.innerHTML = '<i class="fa-solid fa-microphone"></i>';
          inputField.placeholder = 'Nhập tin nhắn hoặc nói...';
        }

        recognition.onresult = (event) => {
          const speechText = event.results[0][0].transcript;
          inputField.value = speechText;
          isRecording = false;
          micBtn.style.background = '#f5f5f5';
          micBtn.style.color = '#555';
          micBtn.innerHTML = '<i class="fa-solid fa-microphone"></i>';
          inputField.placeholder = 'Nhập tin nhắn hoặc nói...';
        };

        recognition.onerror = () => {
          isRecording = false;
          micBtn.style.background = '#f5f5f5';
          micBtn.style.color = '#555';
          micBtn.innerHTML = '<i class="fa-solid fa-microphone"></i>';
          inputField.placeholder = 'Nhập tin nhắn hoặc nói...';
        };
      } else {
        inputField.value = 'Gợi ý cho tôi túi xách da cao cấp';
        inputField.focus();
      }
    });

    // Handle Send -> Real Backend AI Chat API
    const handleSend = async (text) => {
      if (isSending) return;
      const msg = (text ?? inputField.value).trim();
      const attachmentSnapshot = currentAttachment;
      if (!msg && !attachmentSnapshot) return;

      isSending = true;
      if (sendBtn) sendBtn.disabled = true;
      showMessagesView();
      if (historyLoadPromise) {
        try {
          await historyLoadPromise;
        } catch (error) {
          appendBotBubble({
            reply: `Không thể tải lịch sử trò chuyện (${error.message}). Quý khách vui lòng thử lại.`
          });
          isSending = false;
          if (sendBtn) sendBtn.disabled = false;
          return;
        }
      }
      hasUserSentMessage = true;

      appendUserBubble({
        text: msg,
        imageUrl: attachmentSnapshot?.dataUrl,
        imageName: attachmentSnapshot?.name
      });

      if (inputField) inputField.value = '';
      if (currentAttachment) {
        currentAttachment = null;
        photoInput.value = '';
        attachPreview.style.display = 'none';
      }
      msgContainer.scrollTop = msgContainer.scrollHeight;

      const typingBubble = document.createElement('div');
      typingBubble.id = 'chat-typing-indicator';
      typingBubble.style.cssText = 'background: #fff; padding: 0.6rem 0.8rem; border-radius: 14px 14px 14px 2px; max-width: 95px; border: 1px solid var(--border-light); display: flex; align-items: center; gap: 5px;';
      typingBubble.innerHTML = `
        <span style="width: 6px; height: 6px; background: var(--accent-gold); border-radius: 50%; animation: pulse 1s infinite alternate;"></span>
        <span style="width: 6px; height: 6px; background: var(--accent-gold); border-radius: 50%; animation: pulse 1s infinite alternate 0.2s;"></span>
        <span style="width: 6px; height: 6px; background: var(--accent-gold); border-radius: 50%; animation: pulse 1s infinite alternate 0.4s;"></span>
        <span style="font-size: 0.68rem; color: #888; margin-left: 2px;">AI...</span>
      `;
      msgContainer.appendChild(typingBubble);
      msgContainer.scrollTop = msgContainer.scrollHeight;

      try {
        const result = await window.Commerce.request('/api/v1/ai/chat', {
          method: 'POST',
          timeoutMs: CHAT_REQUEST_TIMEOUT_MS,
          body: JSON.stringify({
            sessionCode: localStorage.getItem(CHAT_SESSION_KEY) || undefined,
            message: msg,
            imageData: attachmentSnapshot?.dataUrl || undefined,
            channel: 'WEB_WIDGET'
          })
        });
        if (result?.sessionCode) {
          rememberSessionCode(result.sessionCode);
        }
        appendBotBubble({
          reply: result?.reply || 'AURALIÈ AI Concierge đã tiếp nhận yêu cầu của Quý khách.',
          recommendedProducts: result?.recommendedProducts || (result?.recommendedProduct ? [result.recommendedProduct] : []),
          messageId: result?.aiMessageId,
          sessionCode: result?.sessionCode
        });
      } catch (error) {
        const message = error?.code === 'REQUEST_TIMEOUT'
          ? 'ChatBox phản hồi quá lâu. Quý khách vui lòng thử lại sau ít giây.'
          : `Xin lỗi Quý khách, kết nối trợ lý AI tạm gián đoạn (${error.message}). Quý khách vui lòng thử lại sau ít giây.`;
        appendBotBubble({
          reply: message
        });
      } finally {
        document.getElementById('chat-typing-indicator')?.remove();
        msgContainer.scrollTop = msgContainer.scrollHeight;
        isSending = false;
        if (sendBtn) sendBtn.disabled = false;
      }
    };

    window.openAiChatSession = async (sessionCode) => {
      chatBox.style.display = 'flex';
      showMessagesView();
      await loadChatHistory(sessionCode, true);
    };

    window.sendQuickReply = async (text) => {
      if (chatBox.style.display === 'none') {
        chatBox.style.display = 'flex';
        await loadChatHistory();
      }
      showMessagesView();
      await handleSend(text);
    };
    if (sendBtn) sendBtn.addEventListener('click', () => void handleSend());
    if (inputField) inputField.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') void handleSend();
    });
  };

  createChatWidget();

  // 17. AI Image-Based Product Search Modal (Computer Vision Search)
  window.openAIImageSearchModal = () => {
    const previousModal = document.querySelector('.image-search-dialog');
    if (previousModal) {
      if (previousModal.open) return;
      previousModal.remove();
    }
    const modal = document.createElement('dialog');
    modal.className = 'image-search-dialog';
    modal.setAttribute('aria-labelledby', 'ai-search-title');
    modal.innerHTML = `
      <div>
        <button type="button" class="modal-close-btn" aria-label="Đóng tìm kiếm bằng hình ảnh">&times;</button>
        <div id="ai-search-title" style="background: var(--primary-dark); color: var(--accent-gold); padding: 0.8rem; border-radius: 8px; margin-bottom: 1.25rem;">
          <i class="fa-solid fa-camera"></i> AI COMPUTER VISION: TÌM KIẾM BẰNG HÌNH ẢNH
        </div>
        <p style="font-size: 0.85rem; color: #666; margin-bottom: 1.25rem;">Tải lên ảnh trang phục thời trang bạn yêu thích để AI nhận diện kiểu dáng và gợi ý thiết kế tương tự từ AURALIÈ.</p>
        
        <button type="button" id="ai-upload-area" class="image-search-upload">
          <i class="fa-solid fa-cloud-arrow-up" style="font-size: 2.5rem; color: var(--accent-gold); margin-bottom: 0.5rem;"></i>
          <strong>Nhấp để tải ảnh lên hoặc kéo thả vào đây</strong>
          <span style="font-size: 0.75rem; color: #888;">Hỗ trợ định dạng JPG, PNG, WEBP (Tối đa 2MB)</span>
        </button>
        <input type="file" id="ai-file-input" accept="image/jpeg,image/png,image/webp" hidden>
        <p class="image-search-error" role="status"></p>

        <div id="ai-image-preview-box" class="image-search-preview" hidden>
          <img id="ai-image-preview" alt="Ảnh người dùng tải lên">
          <div class="image-search-preview-info">
            <strong id="ai-image-preview-name">Ảnh đã chọn</strong>
            <span id="ai-image-preview-status">Đang nhận diện ảnh</span>
          </div>
        </div>

        <div id="ai-processing-box" class="image-search-progress" style="display: none;">
          <div class="image-search-progress-steps" aria-live="polite">
            <span class="image-search-step active" data-search-step="1"><b>1</b> Nhận diện ảnh</span>
            <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
            <span class="image-search-step" data-search-step="2"><b>2</b> Tìm sản phẩm</span>
          </div>
          <p id="ai-processing-status">Đang nhận diện ảnh...</p>
        </div>

        <div id="ai-result-box" style="display: none; text-align: left; background: #fff; border: 1px solid var(--border-light); border-radius: 8px; padding: 1rem;"></div>
      </div>
    `;
    const upload = modal.querySelector('#ai-upload-area');
    const input = modal.querySelector('#ai-file-input');
    const previewBox = modal.querySelector('#ai-image-preview-box');
    const preview = modal.querySelector('#ai-image-preview');
    const previewName = modal.querySelector('#ai-image-preview-name');
    const previewStatus = modal.querySelector('#ai-image-preview-status');
    const processing = modal.querySelector('#ai-processing-box');
    const processingStatus = modal.querySelector('#ai-processing-status');
    const resultBox = modal.querySelector('#ai-result-box');
    const error = modal.querySelector('.image-search-error');
    const esc = (v) => (window.Commerce && typeof window.Commerce.escape === 'function')
      ? window.Commerce.escape(v)
      : String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

    const readAsDataUrl = (file) => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Không thể đọc tệp hình ảnh.'));
      reader.readAsDataURL(file);
    });

    const setSearchProgress = step => {
      const isFindingProducts = step === 2;
      modal.querySelectorAll('.image-search-step').forEach(item => {
        item.classList.toggle('active', Number(item.dataset.searchStep) === step);
        item.classList.toggle('done', Number(item.dataset.searchStep) < step);
      });
      const message = isFindingProducts ? 'Đang tìm sản phẩm tương tự...' : 'Đang nhận diện ảnh...';
      if (processingStatus) processingStatus.textContent = message;
      if (previewStatus) previewStatus.textContent = message;
    };

    const processImage = async (file) => {
      if (!file || upload.hidden) return;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
        error.textContent = 'Vui lòng chọn ảnh JPG, PNG hoặc WEBP không quá 2 MB.';
        input.value = '';
        return;
      }
      error.textContent = '';
      upload.hidden = true;
      const previewUrl = URL.createObjectURL(file);
      if (preview) {
        preview.src = previewUrl;
        preview.alt = `Ảnh tìm kiếm: ${file.name}`;
      }
      if (previewName) previewName.textContent = file.name;
      if (previewBox) previewBox.hidden = false;
      processing.style.display = 'block';
      setSearchProgress(1);
      const recognitionStartedAt = Date.now();
      try {
        const imageData = await readAsDataUrl(file);
        if (preview) {
          preview.src = imageData;
          preview.alt = `Ảnh tìm kiếm: ${file.name}`;
        }
        const minimumRecognitionDelay = Math.max(0, 450 - (Date.now() - recognitionStartedAt));
        if (minimumRecognitionDelay) await new Promise(resolve => setTimeout(resolve, minimumRecognitionDelay));
        setSearchProgress(2);
        const context = typeof window.getCatalogSearchContext === 'function'
          ? window.getCatalogSearchContext()
          : {};
        const envelope = await window.Commerce.request('/api/v1/products/visual-search', {
          method: 'POST',
          responseEnvelope: true,
          body: JSON.stringify({ imageData, ...context, limit: 15 })
        });
        const data = envelope?.data || [];
        const meta = envelope?.meta || {};
        if (document.getElementById('product-grid-container') && typeof window.activateVisualSearch === 'function') {
          window.activateVisualSearch(imageData, envelope);
          // Kết quả được render vào catalog giống tìm kiếm bằng văn bản.
          // Xóa dialog ngay để lần bấm camera tiếp theo luôn tạo được phiên mới.
          if (modal.open) modal.close();
          modal.remove();
          document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
        const items = Array.isArray(data) ? data : [];
        const detectedCategoryName = meta.detectedCategoryName
          || ({ 'giay-phu-kien': 'Giày', 'vest-blazer': 'Áo vest & blazer', 'vay-dam': 'Váy đầm', 'tui-xach': 'Túi xách' }[meta.detectedCategory] || 'Thời trang');
        resultBox.innerHTML = `
          <div class="image-search-detected-chip"><i class="fa-solid fa-circle-check"></i> Đã nhận diện: ${esc(detectedCategoryName)}</div>
          <div style="font-size: 0.8rem; color: #2e7d32; font-weight: bold; margin-bottom: 0.5rem;">
            ✓ Phân tích AI (${data?.aiProvider === 'gemini' ? 'Gemini Vision' : 'Smart DB'}):
          </div>
          <p style="font-size: 0.82rem; color: #333; margin: 0 0 0.75rem 0; line-height: 1.5;">${esc(meta?.analysis || '')}</p>
          <div style="display:flex;flex-direction:column;gap:0.5rem;">
            ${items.map(p => `
              <div style="display: flex; gap: 0.75rem; align-items: center; background: #faf8f5; padding: 0.5rem; border-radius: 6px;">
                <img src="${esc(p.img || 'assets/card_1.jpg')}" alt="${esc(p.name)}" style="width: 50px; height: 60px; object-fit: cover; border-radius: 4px;">
                <div style="min-width:0;flex:1;">
                  <strong style="font-size: 0.85rem;display:block;">${esc(p.name)}</strong>
                  <div style="font-size: 0.8rem; color: var(--accent-gold); font-weight: bold;">${Number(p.price || 0).toLocaleString('en-US')} ₫</div>
                </div>
                <a href="index.html?product=${Number(p.id)}#catalog" class="btn-primary-luxury ai-visual-view-btn" data-id="${Number(p.id)}" style="padding: 0.4rem 0.7rem; font-size: 0.72rem; text-decoration:none; white-space:nowrap;">Xem</a>
              </div>
            `).join('') || '<p style="font-size:0.8rem;color:#666;margin:0;">Chưa tìm thấy mẫu khớp trực tiếp trong kho.</p>'}
          </div>
          <button type="button" id="ai-search-again-btn" style="margin-top:0.75rem;background:none;border:1px solid var(--border-light);padding:0.4rem 0.75rem;border-radius:6px;font-size:0.78rem;cursor:pointer;">Thử ảnh khác</button>
        `;
        resultBox.querySelectorAll('.ai-visual-view-btn').forEach(btn => {
          btn.addEventListener('click', (e) => {
            const pid = Number(btn.dataset.id);
            if (pid && typeof window.openProductById === 'function' && document.getElementById('product-detail-modal')) {
              e.preventDefault();
              modal.close();
              void window.openProductById(pid);
            }
          });
        });
        resultBox.querySelector('#ai-search-again-btn')?.addEventListener('click', () => {
          resultBox.style.display = 'none';
          resultBox.innerHTML = '';
          upload.hidden = false;
          if (previewBox) previewBox.hidden = true;
          input.value = '';
        });
        resultBox.style.display = 'block';
      } catch (err) {
        upload.hidden = false;
        if (previewBox) previewBox.hidden = true;
        input.value = '';
        error.textContent = err.message || 'Không thể phân tích hình ảnh lúc này.';
      } finally {
        URL.revokeObjectURL(previewUrl);
        processing.style.display = 'none';
      }
    };

    modal.querySelector('.modal-close-btn').addEventListener('click', () => modal.close());
    modal.addEventListener('close', () => {
      modal.remove();
    });
    modal.addEventListener('click', event => { if (event.target === modal) modal.close(); });
    upload.addEventListener('click', () => input.click());
    input.addEventListener('change', () => processImage(input.files[0]));
    upload.addEventListener('dragover', event => event.preventDefault());
    upload.addEventListener('drop', event => {
      event.preventDefault();
      processImage(event.dataTransfer.files[0]);
    });
    document.body.appendChild(modal);
    modal.showModal();
  };
  document.querySelector('.mobile-image-search-btn')?.addEventListener('click', window.openAIImageSearchModal);

  // 18. Abandoned Cart Recovery & Marketing Notification
  const initAbandonedCartNotification = () => {
    const triggerCartAlert = () => {
      // 1. Chỉ thông báo khi ĐÃ ĐĂNG NHẬP
      const userRole = localStorage.getItem('userRole');
      if (!userRole) return;

      // 2. Chỉ thông báo 1 LẦN DUY NHẤT sau khi đăng nhập
      if (sessionStorage.getItem('cartReminderShownAfterLogin') === 'true') return;

      // 3. Chỉ thông báo khi GIỎ HÀNG CÓ SẢN PHẨM
      const cart = (typeof window.getCart === 'function') ? window.getCart() : [];
      if (!cart || cart.length === 0) return;

      // Đánh dấu đã thông báo 1 lần sau đăng nhập
      sessionStorage.setItem('cartReminderShownAfterLogin', 'true');

      // Đảm bảo không trùng lặp toast trên màn hình
      const existing = document.querySelector('.abandoned-cart-toast');
      if (existing) existing.remove();

      const toast = document.createElement('div');
      toast.className = 'abandoned-cart-toast';
      toast.style.cssText = `
        position: fixed; bottom: 90px; left: 20px; z-index: 9998;
        background: #121212; color: #fff; border: 1px solid var(--accent-gold);
        border-radius: 12px; padding: 1.25rem; width: 340px;
        box-shadow: 0 10px 30px rgba(0,0,0,0.45);
        opacity: 0; transform: translateY(20px);
        transition: opacity 0.4s ease, transform 0.4s ease;
        overflow: hidden;
      `;
      toast.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
          <span style="color: var(--accent-gold); font-size: 0.8rem; font-weight: bold; letter-spacing: 1px;">
            <i class="fa-solid fa-bell"></i> ƯU ĐÃI GIỮ GIỎ HÀNG AURALIÈ
          </span>
          <button id="close-abandoned-toast-x" style="background: none; border: none; color: #aaa; cursor: pointer; font-size: 1.1rem; line-height: 1;">&times;</button>
        </div>
        <p style="font-size: 0.82rem; color: #e5e0d8; margin: 0 0 0.85rem 0; line-height: 1.45;">
          Bạn vẫn còn thiết kế cao cấp trong giỏ hàng. Hoàn tất đơn hàng ngay để giữ tồn kho trước khi hết mẫu.
        </p>
        <div style="display: flex; gap: 0.5rem; margin-bottom: 0.4rem;">
          <a href="cart.html" class="btn-primary-luxury" style="padding: 0.55rem 0.8rem; font-size: 0.75rem; flex: 1; text-align: center; text-decoration: none; justify-content: center;">
            Hoàn Tất Đơn Hàng Ngay
          </a>
          <button id="close-abandoned-toast-btn" style="background: rgba(255,255,255,0.1); color: #fff; border: none; border-radius: 6px; padding: 0.55rem 0.75rem; font-size: 0.75rem; cursor: pointer;">
            Để Sau
          </button>
        </div>
        <div style="position: absolute; bottom: 0; left: 0; right: 0; height: 3px; background: rgba(255,255,255,0.1);">
          <div id="abandoned-cart-progress-bar" style="height: 100%; width: 100%; background: var(--accent-gold); transform-origin: left; transition: transform 20000ms linear;"></div>
        </div>
      `;
      document.body.appendChild(toast);

      // Hiệu ứng xuất hiện mượt mà
      requestAnimationFrame(() => {
        toast.style.opacity = '1';
        toast.style.transform = 'translateY(0)';
        const bar = toast.querySelector('#abandoned-cart-progress-bar');
        if (bar) {
          requestAnimationFrame(() => {
            bar.style.transform = 'scaleX(0)';
          });
        }
      });

      // Tự động tắt sau đúng 20 giây (20s = 20000ms)
      let autoCloseTimer = setTimeout(() => {
        closeToast();
      }, 20000);

      const closeToast = () => {
        if (autoCloseTimer) clearTimeout(autoCloseTimer);
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(20px)';
        setTimeout(() => {
          if (toast.parentNode) toast.remove();
        }, 400);
      };

      toast.querySelector('#close-abandoned-toast-x')?.addEventListener('click', closeToast);
      toast.querySelector('#close-abandoned-toast-btn')?.addEventListener('click', closeToast);
    };

    // Kiểm tra và kích hoạt sau khi vào trang 5s
    setTimeout(triggerCartAlert, 5000);

    // Hoặc kích hoạt nếu người dùng rê chuột lên đầu trang (exit intent)
    document.addEventListener('mouseleave', (e) => {
      if (e.clientY <= 0) triggerCartAlert();
    });
  };

  // 19. Contact Form & Concierge Booking Logic (contact.html) — Lưu DB thật
  const contactForm = document.getElementById('contact-form');
  if (contactForm) {
    contactForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = contactForm.querySelector('button[type="submit"]');

      // Lấy dữ liệu form
      const fullName = contactForm.querySelector('input[name="name"], input[placeholder*="tên"], input[placeholder*="Họ"]')?.value.trim()
        || contactForm.querySelector('input[type="text"]')?.value.trim() || '';
      const email = contactForm.querySelector('input[name="email"], input[type="email"]')?.value.trim() || '';
      const phone = contactForm.querySelector('input[name="phone"], input[type="tel"]')?.value.trim() || '';
      const service = contactForm.querySelector('select')?.value || 'Tư vấn chung';
      const message = contactForm.querySelector('textarea')?.value.trim() || '';

      if (!fullName || !email) {
        window.showLuxuryAlert({ title: 'Lưu Ý', message: 'Vui lòng nhập họ tên và email.', type: 'warning' });
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang gửi yêu cầu...';
      }

      try {
        const res = await fetch('/api/v1/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fullName, email, phone, service, message })
        });
        const data = await res.json();

        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = 'Gửi Yêu Cầu Tư Vấn VIP <i class="fa-solid fa-paper-plane"></i>';
        }

        if (data.status === 'success') {
          contactForm.reset();
          window.showLuxuryAlert({
            title: 'Đã Tiếp Nhận Lịch Hẹn',
            message: `Cảm ơn <strong>${fullName}</strong>! Yêu cầu tư vấn đã được lưu vào hệ thống.<br>Chuyên viên VIP sẽ liên hệ trong vòng 30 phút.`,
            type: 'success',
            btnText: 'Hoàn Tất'
          });
        } else {
          window.showLuxuryAlert({ title: 'Lỗi', message: data.message, type: 'warning' });
        }
      } catch (err) {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = 'Gửi Yêu Cầu Tư Vấn VIP <i class="fa-solid fa-paper-plane"></i>';
        }
        window.showLuxuryAlert({ title: 'Lỗi Kết Nối', message: 'Không thể gửi yêu cầu. Vui lòng thử lại.', type: 'warning' });
      }
    });
  }

  // 20. Newsletter Subscription Handler (All Footers - Lưu DB thật)
  document.querySelectorAll('.newsletter-box button').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      const input = btn.closest('.newsletter-box')?.querySelector('input');
      const val = input ? input.value.trim() : '';
      if (!val || !val.includes('@')) {
        window.showLuxuryAlert({ title: 'Lưu Ý', message: 'Vui lòng nhập địa chỉ email hợp lệ để nhận ưu đãi VIP!', type: 'warning' });
        return;
      }
      btn.disabled = true;
      try {
        const res = await fetch('/api/v1/newsletter/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: val })
        });
        const data = await res.json();
        if (data.status === 'success') {
          if (input) input.value = '';
          window.showLuxuryAlert({ title: 'Đăng Ký Thành Công', message: data.message || `Email <strong>${val}</strong> đã được lưu vào danh sách nhận bản tin AURALIÈ.`, type: 'success', btnText: 'Đã Hiểu' });
        } else {
          window.showLuxuryAlert({ title: 'Lưu Ý', message: data.message || 'Không thể đăng ký nhận tin.', type: 'warning' });
        }
      } catch (_) {
        window.showLuxuryAlert({ title: 'Lỗi Kết Nối', message: 'Không thể kết nối máy chủ. Vui lòng thử lại.', type: 'warning' });
      } finally {
        btn.disabled = false;
      }
    });
  });
  initAbandonedCartNotification();
});
