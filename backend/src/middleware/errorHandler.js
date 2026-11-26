/** Terminal middleware: converts thrown errors into JSON responses. */

export function notFound(_req, _res, next) {
  const error = new Error('Route not found');
  error.status = 404;
  next(error);
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(error, _req, res, _next) {
  const status = error.status || 500;
  if (status >= 500) console.error('[http] unhandled error:', error);

  res.status(status).json({
    error: status >= 500 ? 'Internal server error' : error.message,
  });
}
