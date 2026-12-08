import asyncHandler from '../middleware/asyncHandler.js'
import httpError from '../middleware/httpError.js'
import logger from '../utils/logger.js'

const MAX_MESSAGES = 21
const MAX_MESSAGE_LENGTH = 4000
const MAX_ASSISTANT_MESSAGE_LENGTH = 8000
const MAX_CONVERSATION_LENGTH = 20000

function validateInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw httpError(400, 'Request body must be a JSON object.')
  }

  if (
    !Array.isArray(body.messages) ||
    body.messages.length === 0 ||
    body.messages.length > MAX_MESSAGES
  ) {
    throw httpError(
      400,
      `messages must contain between 1 and ${MAX_MESSAGES} chat messages.`,
    )
  }

  let conversationLength = 0
  const messages = body.messages.map((message, index) => {
    if (!message || typeof message !== 'object' || Array.isArray(message)) {
      throw httpError(400, `messages[${index}] must be an object.`)
    }

    const expectedRole = index % 2 === 0 ? 'user' : 'assistant'
    if (message.role !== expectedRole) {
      throw httpError(400, 'Chat messages must alternate, starting and ending with you.')
    }
    if (typeof message.content !== 'string') {
      throw httpError(400, `messages[${index}].content must be a string.`)
    }

    const content = message.content.trim()
    if (!content) {
      throw httpError(400, `messages[${index}].content cannot be empty.`)
    }
    const maxLength =
      message.role === 'assistant'
        ? MAX_ASSISTANT_MESSAGE_LENGTH
        : MAX_MESSAGE_LENGTH
    if (content.length > maxLength) {
      throw httpError(
        400,
        `Each chat message must be ${maxLength} characters or fewer.`,
      )
    }

    conversationLength += content.length
    return { role: message.role, content }
  })

  if (messages[messages.length - 1].role !== 'user') {
    throw httpError(400, 'The latest chat message must be from you.')
  }
  if (conversationLength > MAX_CONVERSATION_LENGTH) {
    throw httpError(400, 'This conversation is too long. Start a new chat.')
  }

  return messages
}

export const chat = asyncHandler(async (req, res) => {
  const messages = validateInput(req.body)
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw httpError(503, 'AI chat is not configured.', true)

  const timeoutValue = Number(process.env.AI_PROVIDER_TIMEOUT_MS || 15000)
  if (!Number.isSafeInteger(timeoutValue) || timeoutValue <= 0) {
    throw httpError(503, 'AI_PROVIDER_TIMEOUT_MS must be a positive integer.', true)
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutValue)

  let providerResponse
  try {
    const models = [...new Set([
      process.env.GEMINI_MODEL || 'gemini-3.8-flash',
      'gemini-3.5-flash-lite',
    ])]
    for (const [index, model] of models.entries()) {
      const endpoint = new URL(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      )
      endpoint.searchParams.set('key', apiKey)
      providerResponse = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: "You are SpendWise AI, a helpful general-purpose assistant. Answer clearly and accurately. You do not have access to the user's SpendWise account, transactions, or other private data unless the user includes information in this conversation. Do not claim otherwise.",
            }],
          },
          contents: messages.map(({ role, content }) => ({
            role: role === 'assistant' ? 'model' : 'user',
            parts: [{ text: content }],
          })),
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 1024,
          },
        }),
      })

      if (providerResponse.status !== 503 || index === models.length - 1) break
      await providerResponse.body?.cancel()
      logger.warn({
        event: 'ai.provider.fallback',
        fromModel: model,
        toModel: models[index + 1],
        httpStatus: providerResponse.status,
      })
    }
  } catch (error) {
    if (error.name === 'AbortError') {
      throw httpError(504, 'The AI provider timed out. Please try again.', true)
    }
    throw httpError(502, 'The AI provider could not process the request.', true)
  } finally {
    clearTimeout(timeout)
  }

  if (!providerResponse.ok) {
    let providerError
    try {
      providerError = (await providerResponse.json()).error
    } catch {
      providerError = null
    }

    const providerStatus =
      typeof providerError?.status === 'string' &&
      /^[A-Z0-9_]{1,60}$/.test(providerError.status)
        ? providerError.status
        : undefined
    const providerCode = Number.isSafeInteger(providerError?.code)
      ? providerError.code
      : undefined
    logger.warn({
      event: 'ai.provider.rejected',
      httpStatus: providerResponse.status,
      providerStatus,
      providerCode,
    })

    let message = 'Google Gemini could not process this request. Please try again.'
    if ([400, 401, 403].includes(providerResponse.status)) {
      message = 'Google Gemini rejected the request. Check the backend API key, API access, and GEMINI_MODEL.'
    } else if (providerResponse.status === 404) {
      message = 'The configured Gemini model was not found. Check GEMINI_MODEL in backend/.env.'
    } else if (providerResponse.status === 429) {
      message = 'Google Gemini quota or rate limit reached. Check the AI Studio project quota and try again later.'
    } else if (providerResponse.status === 503 || providerStatus === 'UNAVAILABLE') {
      message = 'Google Gemini is temporarily unavailable. Please wait a moment and try again.'
    }
    throw httpError(502, message, true)
  }

  let providerData
  try {
    providerData = await providerResponse.json()
  } catch {
    throw httpError(502, 'The AI provider returned an invalid response.', true)
  }

  const reply = providerData.candidates?.[0]?.content?.parts
    ?.map((part) => part.text)
    .filter((text) => typeof text === 'string')
    .join('')
    .trim()

  if (!reply) {
    throw httpError(502, 'The AI provider returned an incomplete response.', true)
  }

  res.json({ reply: reply.slice(0, 8000) })
})
