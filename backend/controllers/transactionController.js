import asyncHandler from '../middleware/asyncHandler.js'
import Transaction from '../models/Transaction.js'
import { recordActivityForUser } from '../services/workspaceActivity.js'

const editableFields = ['title', 'amount', 'type', 'category', 'date']

function badRequest(message) {
  const error = new Error(message)
  error.statusCode = 400
  return error
}

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }

  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

function getTransactionFields(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Request body must be a JSON object')
  }

  const fields = Object.fromEntries(
    editableFields
      .filter((field) => Object.hasOwn(body, field))
      .map((field) => [field, body[field]]),
  )

  if (Object.hasOwn(fields, 'title')) {
    if (typeof fields.title !== 'string') {
      throw badRequest('Transaction title must be a string')
    }
    fields.title = fields.title.trim().replace(/\s+/g, ' ')
  }

  if (Object.hasOwn(fields, 'amount')) {
    if (
      typeof fields.amount !== 'number' ||
      !Number.isFinite(fields.amount) ||
      fields.amount <= 0
    ) {
      throw badRequest('Amount must be a positive number')
    }
  }

  for (const field of ['type', 'category']) {
    if (Object.hasOwn(fields, field)) {
      if (typeof fields[field] !== 'string') {
        throw badRequest(`${field} must be a string`)
      }
      fields[field] = fields[field].trim()
    }
  }

  if (Object.hasOwn(fields, 'date') && !isValidDate(fields.date)) {
    throw badRequest('Date must be a valid date in YYYY-MM-DD format')
  }

  return fields
}

export const createTransaction = asyncHandler(async (req, res) => {
  const transaction = await Transaction.create({
    ...getTransactionFields(req.body),
    user: req.user.id,
  })
  if (transaction.type === 'Expense') {
    await recordActivityForUser({
      userId: req.user.id,
      action: 'expense.created',
      description: 'Created an expense.',
      io: req.app.get('io'),
    })
  }
  res.status(201).json(transaction)
})

export const getTransactions = asyncHandler(async (req, res) => {
  const transactions = await Transaction.find({ user: req.user.id }).sort({
    date: -1,
    createdAt: -1,
  })
  res.json(transactions)
})

export const getTransactionById = asyncHandler(async (req, res) => {
  const transaction = await Transaction.findOne({
    _id: req.params.id,
    user: req.user.id,
  })
  if (!transaction) {
    const error = new Error('Transaction not found')
    error.statusCode = 404
    throw error
  }
  res.json(transaction)
})

export const updateTransaction = asyncHandler(async (req, res) => {
  const fields = getTransactionFields(req.body)
  if (Object.keys(fields).length === 0) {
    throw badRequest('Provide at least one editable transaction field')
  }

  const previous = await Transaction.findOne({
    _id: req.params.id,
    user: req.user.id,
  })
  if (!previous) {
    const error = new Error('Transaction not found')
    error.statusCode = 404
    throw error
  }
  const transaction = await Transaction.findOneAndUpdate(
    { _id: req.params.id, user: req.user.id },
    fields,
    { returnDocument: 'after', runValidators: true },
  )
  if (!transaction) {
    const error = new Error('Transaction not found')
    error.statusCode = 404
    throw error
  }
  if (previous.type === 'Expense' || transaction.type === 'Expense') {
    await recordActivityForUser({
      userId: req.user.id,
      action: 'expense.updated',
      description: 'Updated an expense.',
      io: req.app.get('io'),
    })
  }
  res.json(transaction)
})

export const deleteTransaction = asyncHandler(async (req, res) => {
  const transaction = await Transaction.findOneAndDelete({
    _id: req.params.id,
    user: req.user.id,
  })
  if (!transaction) {
    const error = new Error('Transaction not found')
    error.statusCode = 404
    throw error
  }
  if (transaction.type === 'Expense') {
    await recordActivityForUser({
      userId: req.user.id,
      action: 'expense.deleted',
      description: 'Deleted an expense.',
      io: req.app.get('io'),
    })
  }
  res.status(204).end()
})
