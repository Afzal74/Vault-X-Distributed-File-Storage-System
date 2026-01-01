const multer = require('multer');

const env = require('../config/env');
const { ApiError } = require('./error');

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'application/zip',
  'application/json',
  'text/plain',
  'text/csv',
  'text/markdown',
]);

/**
 * Buffers the upload in memory so the checksum can be computed and the bytes
 * streamed to S3 without ever touching the container filesystem.
 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter(req, file, cb) {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(
        new ApiError(
          415,
          `Unsupported file type: ${file.mimetype}`,
          { allowed: [...ALLOWED_MIME_TYPES] }
        )
      );
    }
    return cb(null, true);
  },
});

module.exports = {
  singleFile: upload.single('file'),
  ALLOWED_MIME_TYPES,
};
