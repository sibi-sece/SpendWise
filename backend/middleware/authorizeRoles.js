import httpError from './httpError.js'

export default function authorizeRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      next(httpError(403, 'You do not have permission to access this resource.'))
      return
    }
    next()
  }
}
