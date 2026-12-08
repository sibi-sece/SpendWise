import mongoose from 'mongoose'

export function encodeCursor(document) {
  return Buffer.from(
    `${document.createdAt.toISOString()}|${String(document._id)}`,
  ).toString('base64url')
}

export function decodeCursor(value) {
  if (value === undefined) return null
  if (typeof value !== 'string' || value.length > 200) return false

  try {
    const decoded = Buffer.from(value, 'base64url').toString('utf8')
    const separator = decoded.lastIndexOf('|')
    if (separator < 0) return false
    const createdAt = new Date(decoded.slice(0, separator))
    const id = decoded.slice(separator + 1)
    if (
      Number.isNaN(createdAt.getTime()) ||
      !mongoose.isValidObjectId(id)
    ) {
      return false
    }
    return { createdAt, id }
  } catch {
    return false
  }
}

export function beforeCursorQuery(cursor) {
  if (!cursor) return {}
  return {
    $or: [
      { createdAt: { $lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, _id: { $lt: cursor.id } },
    ],
  }
}

export function getPageSize(value, fallback = 20) {
  if (value === undefined) return fallback
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 50
    ? parsed
    : null
}
