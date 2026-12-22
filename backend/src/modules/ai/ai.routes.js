const express = require('express');
const router = express.Router();
const { optionalAuth } = require('../../middlewares/auth.middleware');
const AiController = require('./ai.controller');
const AiChatService = require('./ai.service');

// Validate the extraction before even optionalAuth can look up an account.
function chatAuth(req, res, next) {
  try {
    const { message, imageData, sessionCode } = req.body || {};
    AiChatService.prepareInput({ message, imageData, sessionCode });
    return optionalAuth(req, res, next);
  } catch (error) { return next(error); }
}

router.post('/chat', chatAuth, AiController.chat);
router.get('/chat/sessions', optionalAuth, AiController.listSessions);
router.get('/chat/history', optionalAuth, AiController.getHistory);
router.post('/chat/feedback', optionalAuth, AiController.feedback);
router.delete('/chat/history', optionalAuth, AiController.clearHistory);
router.post('/search-image', chatAuth, AiController.searchImage);

module.exports = router;
