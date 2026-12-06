import httpError from '../middleware/httpError.js'

export default function getJwtSecret() {
  const secret = process.env.JWT_SECRET
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw httpError(503, 'Task authentication is not configured. Set JWT_SECRET to at least 32 bytes.', true)
  }
  return secret
}
