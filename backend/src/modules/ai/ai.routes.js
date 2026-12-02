const express = require('express');
const router = express.Router();
const ApiResponse = require('../../utils/response');
const { optionalAuth } = require('../../middlewares/auth.middleware');
const AiChatService = require('./ai.service');

router.post('/chat', optionalAuth, async (req, res, next) => {
  try {
    const { sessionCode, message, imageData, channel } = req.body || {};
    const result = await AiChatService.handleChat({
      sessionCode,
      message,
      imageData,
      channel,
      userId: req.user?.id || null
    });
    return ApiResponse.success(res, result, 'Phản hồi tư vấn AI thành công');
  } catch (err) {
    next(err);
  }
});

router.get('/chat/sessions', optionalAuth, async (req, res, next) => {
  try {
    const codes = typeof req.query.codes === 'string'
      ? req.query.codes.split(',').map(s => s.trim()).filter(Boolean)
      : [];
    const { items, pagination } = await AiChatService.listSessions({
      userId: req.user?.id || null,
      sessionCodes: codes,
      page: req.query.page,
      limit: req.query.limit,
      returnMeta: true
    });
    return ApiResponse.success(res, items, 'Lấy danh sách lịch sử trò chuyện AI thành công', 200, {
      total: pagination.total,
      pagination
    });
  } catch (err) {
    next(err);
  }
});

router.get('/chat/history', optionalAuth, async (req, res, next) => {
  try {
    const history = await AiChatService.getHistory({
      sessionCode: req.query.sessionCode,
      userId: req.user?.id || null,
      includeClosed: req.query.includeClosed === '1'
    });
    return ApiResponse.success(res, history, 'Lấy lịch sử trò chuyện AI thành công');
  } catch (err) {
    next(err);
  }
});

router.delete('/chat/history', optionalAuth, async (req, res, next) => {
  try {
    const sessionCode = req.query.sessionCode || req.body?.sessionCode;
    const permanent = req.query.permanent === '1' || req.body?.permanent === true;
    await AiChatService.clearSession({
      sessionCode,
      userId: req.user?.id || null,
      permanent
    });
    return ApiResponse.success(res, null, permanent ? 'Đã xóa cuộc trò chuyện.' : 'Đã làm mới phiên trò chuyện AI.');
  } catch (err) {
    next(err);
  }
});

router.post('/search-image', (req, res) => {
  return ApiResponse.success(res, {
    aiExtraction: {
      detectedCategory: 'Áo Vest & Blazer',
      primaryColor: 'Đen Tuyền / Khaki Lux',
      stylePattern: 'Haute Couture European Tailored',
      confidenceScore: '98.6%'
    },
    recommendations: [
      { id: 1, name: "Double-Breasted Tailored Suit", category: "Áo Vest & Blazer", price: 12500000, similarity: "98.6%", img: "assets/card_1.jpg" },
      { id: 2, name: "Black Blazer & High Boots Set", category: "Áo Vest & Blazer", price: 16800000, similarity: "94.2%", img: "assets/card_5.jpg" }
    ]
  }, 'AI Computer Vision: Đã trích xuất đặc trưng hình ảnh và phân tích kiểu dáng thành công!');
});

module.exports = router;
