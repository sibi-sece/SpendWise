import jwt from 'jsonwebtoken'
import asyncHandler from './asyncHandler.js'
import httpError from './httpError.js'
import getJwtSecret from '../utils/jwtSecret.js'
import { AUTH_COOKIE_NAME } from '../utils/authCookie.js'

export default asyncHandler(async (req, res, next) => {
  const secret = getJwtSecret()
  const token = req.cookies?.[AUTH_COOKIE_NAME]
  if (!token) {
    throw httpError(401, 'Sign in to continue.')
  }

  try {
    const payload = jwt.verify(token, secret)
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
