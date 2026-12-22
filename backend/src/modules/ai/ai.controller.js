const ApiResponse = require('../../utils/response');
const AiChatService = require('./ai.service');

/**
 * AiController - Điều hướng HTTP cho AURALIÈ AI Concierge.
 */
class AiController {
  static async chat(req, res, next) {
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
  }

  static async listSessions(req, res, next) {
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
  }

  static async getHistory(req, res, next) {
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
  }

  static async feedback(req, res, next) {
    try {
      const { messageId, feedback, note, sessionCode } = req.body || {};
      const result = await AiChatService.saveFeedback({
        messageId,
        feedback,
        note,
        sessionCode,
        userId: req.user?.id || null
      });
      return ApiResponse.success(res, result, 'Đã ghi nhận phản hồi cho câu trả lời AI.');
    } catch (err) {
      next(err);
    }
  }

  static async clearHistory(req, res, next) {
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
  }

  static async searchImage(req, res, next) {
    try {
      const { imageData, message } = req.body || {};
      if (!imageData) {
        return ApiResponse.error(res, 'Vui lòng tải lên hình ảnh trang phục để AI phân tích.', 400);
      }
      const result = await AiChatService.handleChat({
        imageData,
        message: message || '',
        channel: 'IMAGE_SEARCH',
        userId: req.user?.id || null
      });
      return ApiResponse.success(res, {
        intent: result.intent, confidence: result.confidence, entities: result.entities,
        missingSlots: result.missingSlots, stateAction: result.stateAction, responseMode: result.responseMode,
        evidence: result.evidence,
        analysis: result.reply,
        aiProvider: result.aiProvider,
        attachmentUrl: result.attachmentUrl,
        recommendations: result.recommendedProducts || []
      }, 'AI Vision đã phân tích hình ảnh và đối chiếu sản phẩm trong kho!');
    } catch (err) {
      next(err);
    }
  }
}

module.exports = AiController;
