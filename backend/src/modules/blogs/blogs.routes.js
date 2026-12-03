const express = require('express');
const router = express.Router();
const BlogsController = require('./blogs.controller');

router.get('/', BlogsController.list);
router.get('/:idOrSlug', BlogsController.getByIdOrSlug);

module.exports = router;
