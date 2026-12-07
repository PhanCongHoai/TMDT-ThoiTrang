const express = require('express');
const { verifyToken } = require('../../middlewares/auth.middleware');
const VouchersController = require('./vouchers.controller');

const router = express.Router();
router.get('/wallet', verifyToken, VouchersController.getWallet);
router.post('/wallet/:id/validate', verifyToken, VouchersController.validateWalletVoucher);
router.get('/notifications', verifyToken, VouchersController.getNotifications);
router.patch('/notifications/:id/read', verifyToken, VouchersController.markNotificationRead);
router.get('/campaigns', verifyToken, VouchersController.listFirstComeCampaigns);
router.post('/campaigns/:id/claim', verifyToken, VouchersController.claimFirstComeCampaign);

module.exports = router;
