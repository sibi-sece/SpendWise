import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import asyncHandler from '../middleware/asyncHandler.js'
import httpError from '../middleware/httpError.js'
import User from '../models/User.js'
import {
  AUTH_COOKIE_MAX_AGE,
  AUTH_COOKIE_NAME,
  getAuthCookieOptions,
} from '../utils/authCookie.js'
import getJwtSecret from '../utils/jwtSecret.js'

function validateCredentials(body, registration = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw httpError(400, 'Request body must be a JSON object.')
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const name = typeof body.name === 'string' ? body.name.trim() : ''

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw httpError(400, 'Enter a valid email address.')
  }
  const passwordBytes = Buffer.byteLength(password, 'utf8')
  if (passwordBytes < 8 || passwordBytes > 72) {
    throw httpError(400, 'Password must be between 8 and 72 UTF-8 bytes.')
  }
  if (registration && (!name || name.length > 100)) {
    throw httpError(400, 'Name is required and must be 100 characters or fewer.')
  }

  return { email, password, name }
}

function createToken(user) {
  const secret = getJwtSecret()
  return jwt.sign({ sub: String(user._id) }, secret, { expiresIn: '1d' })
}

function toPublicUser(user) {
  return { id: String(user._id), name: user.name, email: user.email }
}

export const register = asyncHandler(async (req, res) => {
  getJwtSecret()
  const { name, email, password } = validateCredentials(req.body, true)
  if (await User.exists({ email })) {
    throw httpError(409, 'An account with this email already exists.')
  }
  const passwordHash = await bcrypt.hash(password, 12)
  const user = await User.create({ name, email, passwordHash })
  res
    .status(201)
    .cookie(AUTH_COOKIE_NAME, createToken(user), {
      ...getAuthCookieOptions(),
      maxAge: AUTH_COOKIE_MAX_AGE,
    })
    .json({ user: toPublicUser(user) })
})

export const login = asyncHandler(async (req, res) => {
  getJwtSecret()
  const { email, password } = validateCredentials(req.body)
  const user = await User.findOne({ email }).select('+passwordHash')
  if (!user || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
    throw httpError(401, 'Email or password is incorrect.')
  }
  res
    .cookie(AUTH_COOKIE_NAME, createToken(user), {
      ...getAuthCookieOptions(),
      maxAge: AUTH_COOKIE_MAX_AGE,
    })
    .json({ user: toPublicUser(user) })
})

export const getCurrentUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select('_id name email')
  if (!user) {
    throw httpError(401, 'Your account is no longer available. Please sign in again.')
  }
  res.json({ user: toPublicUser(user) })
})

export const logout = asyncHandler(async (req, res) => {
  res
    .clearCookie(AUTH_COOKIE_NAME, getAuthCookieOptions())
    .json({ success: true, message: 'Signed out successfully.' })
})
