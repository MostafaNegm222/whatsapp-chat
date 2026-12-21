class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function notFound(req, res) {
  res.status(404).json({ error: `No route for ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(error, req, res, next) {
  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: error.message });
  }
  if (error && error.name === 'ValidationError') {
    const first = Object.values(error.errors)[0];
    return res.status(400).json({ error: first ? first.message : 'Invalid request' });
  }
  if (error && error.code === 11000) {
    const field = Object.keys(error.keyPattern || { field: 1 })[0];
    return res.status(409).json({ error: `${field} is already taken` });
  }
  if (error && error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body is not valid JSON' });
  }
  console.error(error);
  return res.status(500).json({ error: 'Something went wrong on the server' });
}

module.exports = { HttpError, notFound, errorHandler };
