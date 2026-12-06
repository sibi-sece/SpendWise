export default function httpError(statusCode, message, expose = statusCode < 500) {
  const error = new Error(message)
  error.statusCode = statusCode
  error.expose = expose
  return error
}
