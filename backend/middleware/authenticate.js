import jwt from 'jsonwebtoken'
import asyncHandler from './asyncHandler.js'
import httpError from './httpError.js'
import getJwtSecret from '../utils/jwtSecret.js'

export default asyncHandler(async (req, res, next) => {
  const secret = getJwtSecret()
  const authorization = req.get('authorization')
  if (!authorization?.startsWith('Bearer ')) {
    throw httpError(401, 'Sign in to access task management.')
  }

  try {
    const payload = jwt.verify(authorization.slice(7), secret)
    if (typeof payload !== 'object' || typeof payload.sub !== 'string') {
      throw httpError(401, 'Your session is invalid. Please sign in again.')
    }
    req.user = { id: payload.sub }
    next()
  } catch (error) {
    if (error.statusCode) throw error
    throw httpError(401, 'Your session is invalid or expired. Please sign in again.')
  }
})
