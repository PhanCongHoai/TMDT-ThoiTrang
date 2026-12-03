const express = require('express');
const router = express.Router();
const { verifyToken } = require('../../middlewares/auth.middleware');
const WishlistController = require('./wishlist.controller');

router.get('/', verifyToken, WishlistController.list);
router.post('/', verifyToken, WishlistController.add);
router.delete('/:productId', verifyToken, WishlistController.remove);

module.exports = router;
