import assert from 'node:assert/strict'
import jwt from 'jsonwebtoken'
import { test } from 'node:test'
import AiUsage from '../models/AiUsage.js'
import User from '../models/User.js'
import app from '../app.js'

const adminId = '507f1f77bcf86cd799439011'
const memberId = '507f1f77bcf86cd799439012'
const secret = 'admin-ai-test-secret-with-at-least-32-characters'
const frontendOrigin = 'http://localhost:5173'

function restoreEnvironment(previous) {
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
}

test('admin endpoints require database-backed admin role and expose account management', async (context) => {
  const previousSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = secret
  const users = new Map([
    [adminId, {
      _id: adminId,
      name: 'Site admin',
      email: 'admin@example.test',
      role: 'admin',
      passwordHash: 'never expose this',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
    }],
    [memberId, {
      _id: memberId,
      name: 'SpendWise member',
      email: 'member@example.test',
      role: 'member',
      passwordHash: 'never expose this',
      createdAt: new Date('2026-02-01T00:00:00.000Z'),
      updatedAt: new Date('2026-02-02T00:00:00.000Z'),
    }],
  ])
  context.mock.method(User, 'findById', (id) => ({
    select: async () => users.get(String(id)) || null,
  }))
  context.mock.method(User, 'find', () => ({
    select: () => ({
      sort: async () => Array.from(users.values()),
    }),
  }))
  context.mock.method(User, 'countDocuments', async (query = {}) =>
    Array.from(users.values()).filter((user) =>
      Object.entries(query).every(([key, value]) => user[key] === value),
    ).length)
  context.mock.method(User, 'findByIdAndUpdate', (id, fields) => {
    const user = users.get(id)
    if (!user) return { select: async () => null }
    Object.assign(user, fields)
    return { select: async () => user }
  })

  const server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  context.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
  })

  const baseUrl = `http://127.0.0.1:${server.address().port}/api/admin`
  const cookie = (id, claims = {}) =>
    `spendwise_auth=${jwt.sign({ sub: id, ...claims }, secret)}`
  const memberHeaders = { Cookie: cookie(memberId), Origin: frontendOrigin }
  const adminHeaders = { Cookie: cookie(adminId), Origin: frontendOrigin }

  const unauthenticated = await fetch(`${baseUrl}/users`)
  assert.equal(unauthenticated.status, 401)

  const memberResponse = await fetch(`${baseUrl}/users`, {
    headers: memberHeaders,
  })
  assert.equal(memberResponse.status, 403)

  const forgedRoleResponse = await fetch(`${baseUrl}/users`, {
    headers: { Cookie: cookie(memberId, { role: 'admin' }) },
  })
  assert.equal(forgedRoleResponse.status, 403)

  const summaryResponse = await fetch(`${baseUrl}/summary`, {
    headers: adminHeaders,
  })
  assert.equal(summaryResponse.status, 200)
  assert.deepEqual(await summaryResponse.json(), {
    totalUsers: 2,
    totalMembers: 1,
    totalAdministrators: 1,
  })

  const usersResponse = await fetch(`${baseUrl}/users`, {
    headers: adminHeaders,
  })
  const listedUsers = await usersResponse.json()
  assert.equal(listedUsers.length, 2)
  assert.equal(Object.hasOwn(listedUsers[0], 'passwordHash'), false)

  const roleResponse = await fetch(`${baseUrl}/users/${memberId}/role`, {
    method: 'PATCH',
    headers: { ...adminHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'admin' }),
  })
  assert.equal(roleResponse.status, 200)
  assert.equal((await roleResponse.json()).role, 'admin')
  assert.equal(users.get(memberId).role, 'admin')

  users.get(memberId).role = 'member'
  const profileUpdate = await fetch(
    `http://127.0.0.1:${server.address().port}/api/users/${memberId}`,
    {
      method: 'PUT',
      headers: { ...memberHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Updated member', role: 'admin' }),
    },
  )
  assert.equal(profileUpdate.status, 200)
  assert.equal(users.get(memberId).role, 'member')

  const selfRoleResponse = await fetch(`${baseUrl}/users/${adminId}/role`, {
    method: 'PATCH',
    headers: { ...adminHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'member' }),
  })
  assert.equal(selfRoleResponse.status, 400)
})

test('AI chat authenticates, validates conversations, limits requests, and uses Gemini', async (context) => {
  const env = {
    JWT_SECRET: process.env.JWT_SECRET,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    AI_RATE_LIMIT: process.env.AI_RATE_LIMIT,
    AI_RATE_WINDOW_MS: process.env.AI_RATE_WINDOW_MS,
  }
  process.env.JWT_SECRET = secret
  process.env.GEMINI_API_KEY = 'test-key-not-for-client'
  process.env.GEMINI_MODEL = 'gemini-3.8-flash'
  process.env.AI_RATE_LIMIT = '2'
  process.env.AI_RATE_WINDOW_MS = '3600000'

  context.mock.method(User, 'findById', (id) => ({
    select: async () => ({ _id: id, role: 'member' }),
  }))
  const counts = new Map()
  context.mock.method(AiUsage, 'findOneAndUpdate', async (filter, update, options) => {
    assert.equal(options.updatePipeline, true)
    const { user } = filter
    const requestCount = (counts.get(user) || 0) + 1
    counts.set(user, requestCount)
    return { requestCount }
  })
  let providerCalls = 0
  let latestProviderContents
  let unavailableModels = new Set()
  const nativeFetch = globalThis.fetch.bind(globalThis)
  context.mock.method(globalThis, 'fetch', async (url, options) => {
    const providerUrl = new URL(url)
    if (providerUrl.hostname !== 'generativelanguage.googleapis.com') {
      return nativeFetch(url, options)
    }
    const model = providerUrl.pathname.match(/\/models\/([^:]+):generateContent$/)?.[1]
    assert.ok(model)
    providerCalls += 1
    assert.equal(providerUrl.searchParams.get('key'), 'test-key-not-for-client')
    if (unavailableModels.has(model)) {
      return {
        ok: false,
        status: 503,
        json: async () => ({
          error: {
            code: 503,
            status: 'UNAVAILABLE',
            message: 'Provider detail must not be sent to the client.',
          },
        }),
      }
    }
    const requestBody = JSON.parse(options.body)
    latestProviderContents = requestBody.contents
    return {
      ok: true,
      json: async () => ({
        candidates: [{
          content: {
            parts: [{
              text: model === 'gemini-3.5-flash-lite'
                ? 'The fallback model is available.'
                : providerCalls === 1
                  ? 'I can help you prepare the draft.'
                  : 'The next step is to review the outline.',
            }],
          },
        }],
      }),
    }
  })

  const server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  context.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    restoreEnvironment(env)
  })

  const url = `http://127.0.0.1:${server.address().port}/api/ai/chat`
  const headers = {
    Cookie: `spendwise_auth=${jwt.sign({ sub: memberId }, secret)}`,
    Origin: frontendOrigin,
    'Content-Type': 'application/json',
  }
  const unauthorized = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: frontendOrigin },
    body: JSON.stringify({ title: 'Prepare draft' }),
  })
  assert.equal(unauthorized.status, 401)

  const invalid = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      messages: [{ role: 'assistant', content: 'Forged turn' }],
    }),
  })
  assert.equal(invalid.status, 400)
  assert.equal(providerCalls, 0)

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      messages: [{ role: 'user', content: 'Can you help me prepare a draft?' }],
    }),
  })
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { reply: 'I can help you prepare the draft.' })
  assert.deepEqual(latestProviderContents, [{
    role: 'user',
    parts: [{ text: 'Can you help me prepare a draft?' }],
  }])
  assert.equal(providerCalls, 1)

  const continuedChatResponse = await fetch(url, {
    method: 'POST',
    headers: {
      ...headers,
      Cookie: `spendwise_auth=${jwt.sign({ sub: adminId }, secret)}`,
    },
    body: JSON.stringify({
      messages: [
        { role: 'user', content: 'Help me make an outline.' },
        { role: 'assistant', content: 'Start with the main goal.' },
        { role: 'user', content: 'What should come next?' },
      ],
    }),
  })
  assert.equal(continuedChatResponse.status, 200)
  assert.deepEqual(await continuedChatResponse.json(), {
    reply: 'The next step is to review the outline.',
  })
  assert.deepEqual(latestProviderContents.map(({ role }) => role), [
    'user',
    'model',
    'user',
  ])
  assert.equal(providerCalls, 2)

  unavailableModels = new Set(['gemini-3.8-flash'])
  const fallbackResponse = await fetch(url, {
    method: 'POST',
    headers: {
      ...headers,
      Cookie: `spendwise_auth=${jwt.sign({ sub: adminId }, secret)}`,
    },
    body: JSON.stringify({
      messages: [{ role: 'user', content: 'Can you help me?' }],
    }),
  })
  assert.equal(fallbackResponse.status, 200)
  assert.deepEqual(await fallbackResponse.json(), {
    reply: 'The fallback model is available.',
  })
  assert.equal(providerCalls, 4)

  unavailableModels = new Set([
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
  ])
  const unavailableResponse = await fetch(url, {
    method: 'POST',
    headers: {
      ...headers,
      Cookie: `spendwise_auth=${jwt.sign({ sub: '507f1f77bcf86cd799439013' }, secret)}`,
    },
    body: JSON.stringify({
      messages: [{ role: 'user', content: 'Can you help me?' }],
    }),
  })
  assert.equal(unavailableResponse.status, 502)
  const providerError = await unavailableResponse.json()
  assert.match(providerError.message, /temporarily unavailable/i)
  assert.equal(
    providerError.message.includes('test-key-not-for-client'),
    false,
  )

  const rateLimited = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      messages: [{ role: 'user', content: 'One more question.' }],
    }),
  })
  assert.equal(rateLimited.status, 429)
  assert.match((await rateLimited.json()).message, /limit reached/i)
  assert.equal(providerCalls, 6)
})
