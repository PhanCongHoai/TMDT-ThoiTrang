const express = require('express');
const router = express.Router();
const { optionalAuth } = require('../../middlewares/auth.middleware');
const AiController = require('./ai.controller');

router.post('/chat', optionalAuth, AiController.chat);
router.get('/chat/sessions', optionalAuth, AiController.listSessions);
router.get('/chat/history', optionalAuth, AiController.getHistory);
router.delete('/chat/history', optionalAuth, AiController.clearHistory);
router.post('/search-image', AiController.searchImage);

module.exports = router;
