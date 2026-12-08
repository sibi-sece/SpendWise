import logger from '../utils/logger.js'

export default function errorHandler(error, req, res, next) {
  let statusCode = error.statusCode || error.status || 500
  let message = error.message || 'Internal server error'

  if (error.name === 'MulterError' && error.code === 'LIMIT_FILE_SIZE') {
    statusCode = 413
    message = 'Each image must be 5 MB or smaller.'
  } else if (
    error.name === 'MulterError' &&
    (error.code === 'LIMIT_FILE_COUNT' ||
      (error.code === 'LIMIT_UNEXPECTED_FILE' && error.field === 'attachments'))
  ) {
    statusCode = 400
    message = 'A task can have at most 10 image attachments.'
  } else if (error.name === 'MulterError' && error.code === 'LIMIT_UNEXPECTED_FILE') {
    statusCode = 400
    message = 'Upload images using the attachments field.'
  } else if (error.name === 'ValidationError' || error.name === 'CastError') {
    statusCode = 400
  } else if (error.code === 11000) {
    statusCode = 409
    message = 'A record with that value already exists'
  }

  if (statusCode >= 500) {
    logger.error({
      event: 'api.request.failed',
      statusCode,
      errorName: error.name || 'Error',
      method: req.method,
    })
    if (!error.expose) {
      message = 'Internal server error'
    }
  } else if (statusCode >= 400) {
    logger.warn({
      event: 'api.request.rejected',
      statusCode,
      errorName: error.name || 'Error',
      method: req.method,
    })
  }

  res.status(statusCode).json({ success: false, message })
}
