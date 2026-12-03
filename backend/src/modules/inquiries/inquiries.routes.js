const express = require('express');
const router = express.Router();
const { verifyToken, requireAdmin } = require('../../middlewares/auth.middleware');
const InquiriesController = require('./inquiries.controller');

router.post('/contact', InquiriesController.submitContact);
router.get('/admin/inquiries', verifyToken, requireAdmin, InquiriesController.getInquiries);
router.post('/newsletter/subscribe', InquiriesController.subscribeNewsletter);
router.get('/admin/newsletter-subscribers', verifyToken, requireAdmin, InquiriesController.getSubscribers);

module.exports = router;
