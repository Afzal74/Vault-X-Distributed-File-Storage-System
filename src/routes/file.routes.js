const express = require('express');

const controller = require('../controllers/file.controller');
const asyncHandler = require('../lib/async-handler');
const { authenticate } = require('../middleware/auth');
const { singleFile } = require('../middleware/upload');

const router = express.Router();

// Every file route requires a valid token; ownership is enforced per record
// in the service layer.
router.use(authenticate);

router.post('/', singleFile, asyncHandler(controller.upload));
router.get('/', asyncHandler(controller.list));
router.get('/:id', asyncHandler(controller.getOne));
router.get('/:id/download', asyncHandler(controller.download));
router.delete('/:id', asyncHandler(controller.remove));

module.exports = router;
