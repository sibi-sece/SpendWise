import AiUsage from '../models/AiUsage.js'
import asyncHandler from './asyncHandler.js'
import httpError from './httpError.js'

function getPositiveSetting(name, fallback) {
  const configured = process.env[name]
  if (configured === undefined || configured === '') return fallback
  const value = Number(configured)
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw httpError(503, `${name} must be a positive integer.`, true)
  }
  return value
}

export default asyncHandler(async (req, res, next) => {
  const limit = getPositiveSetting('AI_RATE_LIMIT', 10)
  const windowMs = getPositiveSetting('AI_RATE_WINDOW_MS', 60 * 60 * 1000)
  const now = new Date()
  const windowBoundary = new Date(now.getTime() - windowMs)
  const resetWindow = {
    $or: [
      { $eq: [{ $type: '$windowStartedAt' }, 'missing'] },
      { $lte: ['$windowStartedAt', windowBoundary] },
    ],
  }
  const update = [{
    $set: {
      windowStartedAt: {
        $cond: [resetWindow, now, '$windowStartedAt'],
      },
      requestCount: {
        $cond: [
          resetWindow,
          1,
          { $add: [{ $ifNull: ['$requestCount', 0] }, 1] },
        ],
      },
    },
  }]

  let usage
  try {
    usage = await AiUsage.findOneAndUpdate(
      { user: req.user.id },
      update,
      {
        upsert: true,
        returnDocument: 'after',
        setDefaultsOnInsert: false,
        updatePipeline: true,
      },
    )
  } catch (error) {
    if (error.code !== 11000) throw error
    usage = await AiUsage.findOneAndUpdate(
      { user: req.user.id },
      update,
      {
        returnDocument: 'after',
        setDefaultsOnInsert: false,
        updatePipeline: true,
      },
    )
  }

  if (!usage) {
    throw httpError(503, 'AI request limits are temporarily unavailable.', true)
  }
  if (usage.requestCount > limit) {
    throw httpError(429, 'AI request limit reached. Please try again later.')
  }
  next()
})
