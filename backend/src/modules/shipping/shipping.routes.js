const express = require('express');
const ShippingController = require('./shipping.controller');
const { verifyToken } = require('../../middlewares/auth.middleware');

const router = express.Router();
router.get('/provinces', verifyToken, ShippingController.provinces);
router.get('/districts', verifyToken, ShippingController.districts);
router.get('/wards', verifyToken, ShippingController.wards);
router.post('/quote', verifyToken, ShippingController.quote);

module.exports = router;
