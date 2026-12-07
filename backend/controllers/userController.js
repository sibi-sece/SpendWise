import asyncHandler from '../middleware/asyncHandler.js'
import User from '../models/User.js'

const editableFields = ['name', 'email']

function getUserFields(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    const error = new Error('Request body must be a JSON object')
    error.statusCode = 400
    throw error
  }

  return Object.fromEntries(
    editableFields
      .filter((field) => Object.hasOwn(body, field))
      .map((field) => [field, body[field]]),
  )
}

export const getUsers = asyncHandler(async (req, res) => {
  const users = await User.find({ _id: req.user.id })
    .select('_id name email')
    .sort({ createdAt: -1 })
  res.json(users)
})

export const getUserById = asyncHandler(async (req, res) => {
  if (req.params.id !== req.user.id) {
    const error = new Error('User not found')
    error.statusCode = 404
    throw error
  }

  const user = await User.findById(req.user.id).select('_id name email')
  if (!user) {
    const error = new Error('User not found')
    error.statusCode = 404
    throw error
  }
  res.json(user)
})

export const updateUser = asyncHandler(async (req, res) => {
  if (req.params.id !== req.user.id) {
    const error = new Error('User not found')
    error.statusCode = 404
    throw error
  }

  const fields = getUserFields(req.body)
  if (Object.keys(fields).length === 0) {
    const error = new Error('Provide at least one editable user field')
    error.statusCode = 400
    throw error
  }

  const user = await User.findByIdAndUpdate(req.user.id, fields, {
    returnDocument: 'after',
    runValidators: true,
  })
  if (!user) {
    const error = new Error('User not found')
    error.statusCode = 404
    throw error
  }
  res.json(user)
})

export const deleteUser = asyncHandler(async (req, res) => {
  if (req.params.id !== req.user.id) {
    const error = new Error('User not found')
    error.statusCode = 404
    throw error
  }

  const user = await User.findByIdAndDelete(req.user.id)
  if (!user) {
    const error = new Error('User not found')
    error.statusCode = 404
    throw error
  }
  res.status(204).end()
})
