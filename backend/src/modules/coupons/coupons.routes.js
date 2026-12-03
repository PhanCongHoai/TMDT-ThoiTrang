const express = require('express');
const router = express.Router();
const CouponsController = require('./coupons.controller');

router.post('/apply', CouponsController.applyCoupon);

module.exports = router;
