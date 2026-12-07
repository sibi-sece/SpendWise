import httpError from './httpError.js'

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS'])

export default function requireSameOrigin(allowedOrigin) {
  return (req, res, next) => {
    if (safeMethods.has(req.method)) {
      next()
      return
    }

    if (req.get('origin') !== allowedOrigin) {
      next(httpError(403, 'Request origin is not allowed.'))
      return
    }

    next()
  }
}
