/**
 * Wraps an async route so a rejected promise reaches Express's error handler.
 * Express 4 does not forward rejections on its own.
 */
module.exports = function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
};
