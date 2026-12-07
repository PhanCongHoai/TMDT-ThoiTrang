const express = require('express');
const VouchersController = require('./vouchers.controller');

const router = express.Router();
router.get('/stats', VouchersController.getStats);
router.get('/templates', VouchersController.listTemplates);
router.post('/templates', VouchersController.createTemplate);
router.patch('/templates/:id/status', VouchersController.updateTemplateStatus);
router.get('/customers', VouchersController.listCustomers);
router.post('/preview', VouchersController.preview);
router.post('/issue', VouchersController.issueManual);
router.get('/campaigns', VouchersController.listCampaigns);
router.post('/campaigns', VouchersController.createCampaign);
router.patch('/campaigns/:id', VouchersController.updateCampaign);
router.delete('/campaigns/:id', VouchersController.deleteCampaign);
router.get('/campaigns/:id', VouchersController.getCampaign);
router.patch('/campaigns/:id/status', VouchersController.updateCampaignStatus);
router.post('/campaigns/:id/execute', VouchersController.executeCampaign);
router.get('/batches/:id', VouchersController.getBatch);
router.get('/history', VouchersController.getHistory);
router.post('/customer-vouchers/:id/revoke', VouchersController.revoke);

module.exports = router;
