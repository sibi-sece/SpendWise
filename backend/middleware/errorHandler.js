export default function errorHandler(error, req, res, next) {
  let statusCode = error.statusCode || error.status || 500
  let message = error.message || 'Internal server error'

  if (error.name === 'ValidationError' || error.name === 'CastError') {
    statusCode = 400
  } else if (error.code === 11000) {
    statusCode = 409
    message = 'A record with that value already exists'
  }

  if (statusCode >= 500) {
    console.error(error)
    message = 'Internal server error'
  }

  res.status(statusCode).json({ success: false, message })
}
