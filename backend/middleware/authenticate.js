import jwt from 'jsonwebtoken'
import asyncHandler from './asyncHandler.js'
import httpError from './httpError.js'
import getJwtSecret from '../utils/jwtSecret.js'
import { AUTH_COOKIE_NAME } from '../utils/authCookie.js'
import User from '../models/User.js'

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
    const user = await User.findById(payload.sub).select('_id role')
    if (!user) {
      throw httpError(401, 'Your account is no longer available. Please sign in again.')
    }
    req.user = {
      id: String(user._id),
      role: user.role === 'admin' ? 'admin' : 'member',
    }
    next()
  } catch (error) {
    if (error.statusCode) throw error
    throw httpError(401, 'Your session is invalid or expired. Please sign in again.')
  }
})
