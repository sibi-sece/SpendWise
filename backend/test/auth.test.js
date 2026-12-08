import assert from 'node:assert/strict'
import jwt from 'jsonwebtoken'
import { test } from 'node:test'
import app from '../app.js'
import User from '../models/User.js'
import { getAuthCookieOptions } from '../utils/authCookie.js'

const userId = '507f1f77bcf86cd799439011'
const secret = 'auth-test-secret-with-at-least-32-characters'
const frontendOrigin = 'http://localhost:5173'
const cookieName = 'spendwise_auth'

test('auth API issues HttpOnly cookies, restores sessions, and clears logout cookies', async (context) => {
  const previousSecret = process.env.JWT_SECRET
  const previousNodeEnv = process.env.NODE_ENV
  process.env.JWT_SECRET = secret
  process.env.NODE_ENV = 'test'

  const users = new Map()
  context.mock.method(User, 'exists', async ({ email }) => users.has(email))
  context.mock.method(User, 'create', async (fields) => {
    const user = { _id: userId, ...fields }
    users.set(fields.email, user)
    return user
  })
  context.mock.method(User, 'findOne', (query) => ({
    select: async () => users.get(query.email) || null,
  }))
  context.mock.method(
    User,
    'findById',
    (id) => ({
      select: async () =>
        [...users.values()].find((user) => String(user._id) === id) || null,
    }),
  )

  const server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  context.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = previousNodeEnv
  })

  process.env.NODE_ENV = 'production'
  const productionCookieOptions = getAuthCookieOptions()
  process.env.NODE_ENV = 'test'
  assert.equal(productionCookieOptions.httpOnly, true)
  assert.equal(productionCookieOptions.secure, true)
  assert.equal(productionCookieOptions.sameSite, 'none')

  const baseUrl = `http://127.0.0.1:${server.address().port}/api/auth`
  const jsonHeaders = {
    Origin: frontendOrigin,
    'Content-Type': 'application/json',
  }

  const corsResponse = await fetch(`${baseUrl}/me`, {
    headers: { Origin: frontendOrigin },
  })
  assert.equal(corsResponse.headers.get('access-control-allow-origin'), frontendOrigin)
  assert.equal(corsResponse.headers.get('access-control-allow-credentials'), 'true')

  const rejectedOrigin = await fetch(`${baseUrl}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'SpendWise User',
      email: 'user@example.test',
      password: 'a-valid-password',
    }),
  })
  assert.equal(rejectedOrigin.status, 403)

  const registration = await fetch(`${baseUrl}/register`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({
      name: 'SpendWise User',
      email: 'User@example.test',
      password: 'a-valid-password',
      role: 'admin',
    }),
  })
  assert.equal(registration.status, 201)
  const registrationBody = await registration.json()
  assert.deepEqual(registrationBody.user, {
    id: userId,
    name: 'SpendWise User',
    email: 'user@example.test',
    role: 'member',
  })
  assert.equal(Object.hasOwn(registrationBody, 'token'), false)

  const registrationCookie = registration.headers.get('set-cookie')
  assert.match(registrationCookie, new RegExp(`^${cookieName}=`))
  assert.match(registrationCookie, /HttpOnly/i)
  assert.match(registrationCookie, /SameSite=Lax/i)
  assert.match(registrationCookie, /Path=\//i)
  const cookie = registrationCookie.split(';')[0]
  const token = cookie.slice(cookieName.length + 1)
  assert.equal(jwt.verify(token, secret).sub, userId)

  const duplicate = await fetch(`${baseUrl}/register`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({
      name: 'Another User',
      email: 'user@example.test',
      password: 'another-valid-password',
    }),
  })
  assert.equal(duplicate.status, 409)

  const invalidPassword = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({ email: 'user@example.test', password: 'incorrect-password' }),
  })
  assert.equal(invalidPassword.status, 401)

  const login = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify({ email: 'user@example.test', password: 'a-valid-password' }),
  })
  assert.equal(login.status, 200)
  const loginBody = await login.json()
  assert.deepEqual(loginBody.user, registrationBody.user)
  assert.equal(Object.hasOwn(loginBody, 'token'), false)
  const loginCookie = login.headers.get('set-cookie')
  assert.match(loginCookie, /HttpOnly/i)

  const currentUser = await fetch(`${baseUrl}/me`, {
    headers: { Cookie: cookie },
  })
  assert.equal(currentUser.status, 200)
  assert.deepEqual((await currentUser.json()).user, registrationBody.user)

  const missingSession = await fetch(`${baseUrl}/me`)
  assert.equal(missingSession.status, 401)

  const unauthenticatedUserList = await fetch(
    `http://127.0.0.1:${server.address().port}/api/users`,
  )
  assert.equal(unauthenticatedUserList.status, 401)

  const foreignUserProfile = await fetch(
    `http://127.0.0.1:${server.address().port}/api/users/507f1f77bcf86cd799439099`,
    { headers: { Cookie: cookie } },
  )
  assert.equal(foreignUserProfile.status, 404)

  const expiredCookie = `${cookieName}=${jwt.sign({ sub: userId }, secret, { expiresIn: -1 })}`
  const expiredSession = await fetch(`${baseUrl}/me`, {
    headers: { Cookie: expiredCookie },
  })
  assert.equal(expiredSession.status, 401)

  const logout = await fetch(`${baseUrl}/logout`, {
    method: 'POST',
    headers: { Cookie: cookie, Origin: frontendOrigin },
  })
  assert.equal(logout.status, 200)
  assert.deepEqual(await logout.json(), {
    success: true,
    message: 'Signed out successfully.',
  })
  assert.match(logout.headers.get('set-cookie'), new RegExp(`^${cookieName}=;`))
})
