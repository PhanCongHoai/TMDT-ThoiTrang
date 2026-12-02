const express = require('express');
const router = express.Router();
const { verifyToken, requireAdmin } = require('../../middlewares/auth.middleware');
const UserController = require('./users.controller');
const UserValidation = require('./users.validation');

// User Profile & Checkout Shipping
router.get('/profile', verifyToken, UserController.getProfile);
router.put('/profile', verifyToken, UserValidation.validateProfileUpdate, UserController.updateProfile);
router.get('/shipping-info', verifyToken, UserController.getShippingInfo);

// Admin Customer Management
router.get('/', verifyToken, requireAdmin, UserController.getAllUsers);
router.put('/:id', verifyToken, requireAdmin, UserValidation.validateUpdateUser, UserController.updateUser);
router.patch('/:id/status', verifyToken, requireAdmin, UserValidation.validateStatusUpdate, UserController.updateAccountStatus);
router.delete('/:id', verifyToken, requireAdmin, UserController.deleteDisabled);

module.exports = router;
