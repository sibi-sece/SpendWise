import asyncHandler from '../middleware/asyncHandler.js'
import Task from '../models/Task.js'

const editableFields = ['title', 'description', 'status', 'dueDate', 'user']

function getTaskFields(body) {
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

export const createTask = asyncHandler(async (req, res) => {
  const task = await Task.create(getTaskFields(req.body))
  res.status(201).json(task)
})

export const getTasks = asyncHandler(async (req, res) => {
  const tasks = await Task.find().sort({ createdAt: -1 })
  res.json(tasks)
})

export const getTaskById = asyncHandler(async (req, res) => {
  const task = await Task.findById(req.params.id)
  if (!task) {
    const error = new Error('Task not found')
    error.statusCode = 404
    throw error
  }
  res.json(task)
})

export const updateTask = asyncHandler(async (req, res) => {
  const fields = getTaskFields(req.body)
  if (Object.keys(fields).length === 0) {
    const error = new Error('Provide at least one editable task field')
    error.statusCode = 400
    throw error
  }

  const task = await Task.findByIdAndUpdate(req.params.id, fields, {
    returnDocument: 'after',
    runValidators: true,
  })
  if (!task) {
    const error = new Error('Task not found')
    error.statusCode = 404
    throw error
  }
  res.json(task)
})

export const deleteTask = asyncHandler(async (req, res) => {
  const task = await Task.findByIdAndDelete(req.params.id)
  if (!task) {
    const error = new Error('Task not found')
    error.statusCode = 404
    throw error
  }
  res.status(204).end()
})
