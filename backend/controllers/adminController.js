import asyncHandler from '../middleware/asyncHandler.js'
import httpError from '../middleware/httpError.js'
import User from '../models/User.js'

const publicFields = '_id name email role createdAt updatedAt'

function toAdminUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role === 'admin' ? 'admin' : 'member',
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  }
}

export const getAdminSummary = asyncHandler(async (req, res) => {
  const [totalUsers, administrators] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: 'admin' }),
  ])
  res.json({
    totalUsers,
    totalMembers: totalUsers - administrators,
    totalAdministrators: administrators,
  })
})

export const getAdminUsers = asyncHandler(async (req, res) => {
  const users = await User.find()
    .select(publicFields)
    .sort({ createdAt: -1 })
  res.json(users.map(toAdminUser))
})

export const getAdminUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select(publicFields)
  if (!user) throw httpError(404, 'User not found.')
  res.json(toAdminUser(user))
})

export const updateUserRole = asyncHandler(async (req, res) => {
  if (req.params.id === req.user.id) {
    throw httpError(400, 'You cannot change your own role.')
  }
  if (!req.body || !['admin', 'member'].includes(req.body.role)) {
    throw httpError(400, 'Role must be admin or member.')
  }

  const user = await User.findByIdAndUpdate(
    req.params.id,
    { role: req.body.role },
    { returnDocument: 'after', runValidators: true },
  ).select(publicFields)
  if (!user) throw httpError(404, 'User not found.')
  res.json(toAdminUser(user))
})
