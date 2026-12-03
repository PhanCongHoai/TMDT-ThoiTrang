const express = require('express');
const router = express.Router();
const { optionalAuth } = require('../../middlewares/auth.middleware');
const RecommendationsController = require('./recommendations.controller');

router.get('/', optionalAuth, RecommendationsController.list);
router.get('/similar/:productId', optionalAuth, RecommendationsController.similar);

module.exports = router;
