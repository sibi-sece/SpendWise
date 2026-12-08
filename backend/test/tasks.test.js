import assert from 'node:assert/strict'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { test } from 'node:test'
import { v2 as cloudinary } from 'cloudinary'
import app from '../app.js'
import Task from '../models/Task.js'
import User from '../models/User.js'

const userId = '507f1f77bcf86cd799439011'
const secret = 'test-secret-with-at-least-32-characters'
const frontendOrigin = 'http://localhost:5173'

test('task API authenticates users, scopes ownership, and validates image uploads', async (context) => {
  context.mock.method(console, 'error', () => {})
  const previousSecret = process.env.JWT_SECRET
  const previousCloudinaryConfig = {
    CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
  }
  process.env.JWT_SECRET = secret

  const records = new Map()
  let failTaskCreate = false
  let cleanupCalls = 0
  let userCreateCalls = 0
  let registeredUser
  context.mock.method(Task, 'create', async (fields) => {
    if (failTaskCreate) {
      throw new Error('Simulated database write failure')
    }
    const task = { _id: '507f1f77bcf86cd799439012', ...fields }
    records.set(task._id, task)
    return task
  })
  context.mock.method(Task, 'findOne', async ({ _id, user }) => {
    const task = records.get(_id)
    return task?.user === user ? task : null
  })
  context.mock.method(User, 'create', async (fields) => {
    userCreateCalls += 1
    registeredUser = { _id: userId, ...fields }
    return registeredUser
  })
  context.mock.method(User, 'exists', async () => false)
  context.mock.method(User, 'findById', () => ({
    select: async () => ({ _id: userId, role: 'member' }),
  }))

  const server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  context.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET
    } else {
      process.env.JWT_SECRET = previousSecret
    }
    for (const [key, value] of Object.entries(previousCloudinaryConfig)) {
      if (value === undefined) {
        delete process.env[key]
      } else {
        process.env[key] = value
      }
    }
  })

  const baseUrl = `http://127.0.0.1:${server.address().port}/api/tasks`
  const authUrl = `http://127.0.0.1:${server.address().port}/api/auth`
  const token = jwt.sign({ sub: userId }, secret, { expiresIn: '1h' })
  const headers = {
    Cookie: `spendwise_auth=${token}`,
    Origin: frontendOrigin,
  }

  delete process.env.JWT_SECRET
  const missingSecretResponse = await fetch(baseUrl, { method: 'GET' })
  assert.equal(missingSecretResponse.status, 503)
  assert.match((await missingSecretResponse.json()).message, /Set JWT_SECRET/)
  const registrationWithoutSecret = await fetch(`${authUrl}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: frontendOrigin },
    body: JSON.stringify({
      name: 'Task owner',
      email: 'owner@example.test',
      password: 'a-test-password',
    }),
  })
  assert.equal(registrationWithoutSecret.status, 503)
  assert.equal(userCreateCalls, 0)
  process.env.JWT_SECRET = secret

  const registration = await fetch(
    `${authUrl}/register`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: frontendOrigin },
      body: JSON.stringify({
        name: 'Task owner',
        email: 'owner@example.test',
        password: 'a-test-password',
      }),
    },
  )
  assert.equal(registration.status, 201)
  const registrationResult = await registration.json()
  assert.equal(registrationResult.user.email, 'owner@example.test')
  assert.equal(Object.hasOwn(registrationResult.user, 'passwordHash'), false)
  assert.equal(Object.hasOwn(registrationResult, 'token'), false)
  const registrationCookie = registration.headers.get('set-cookie')
  assert.match(registrationCookie, /HttpOnly/i)
  assert.match(registrationCookie, /SameSite=Lax/i)
  assert.equal(await bcrypt.compare('a-test-password', registeredUser.passwordHash), true)
  const registrationToken = registrationCookie.split(';')[0].split('=')[1]
  assert.equal(jwt.verify(registrationToken, secret).sub, userId)

  const unauthenticated = await fetch(baseUrl, { method: 'GET' })
  assert.equal(unauthenticated.status, 401)

  const bearerOnly = await fetch(baseUrl, {
    headers: { Authorization: `Bearer ${token}` },
  })
  assert.equal(bearerOnly.status, 401)

  const unauthenticatedUpload = await fetch(`${baseUrl}/${userId}/attachments`, {
    method: 'POST',
    headers: { Origin: frontendOrigin },
  })
  assert.equal(unauthenticatedUpload.status, 401)
  const unauthenticatedDelete = await fetch(
    `${baseUrl}/${userId}/attachments/507f1f77bcf86cd799439014`,
    { method: 'DELETE', headers: { Origin: frontendOrigin } },
  )
  assert.equal(unauthenticatedDelete.status, 401)

  const createdResponse = await fetch(baseUrl, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Write report',
      user: '507f1f77bcf86cd799439099',
      attachments: ['data:image/png;base64,should-not-be-saved'],
    }),
  })
  assert.equal(createdResponse.status, 201)
  const created = await createdResponse.json()
  assert.equal(created.user, userId)
  assert.deepEqual(created.attachments, [])

  const foreignTask = await fetch(`${baseUrl}/507f1f77bcf86cd799439013`, {
    headers,
  })
  assert.equal(foreignTask.status, 404)

  const unsupported = new FormData()
  unsupported.append('attachments', new Blob(['image']), 'image.gif')
  const unsupportedResponse = await fetch(baseUrl, {
    method: 'POST',
    headers,
    body: unsupported,
  })
  assert.equal(unsupportedResponse.status, 400)
  assert.match((await unsupportedResponse.json()).message, /JPG, JPEG, PNG, and WEBP/)

  const invalidImage = new FormData()
  invalidImage.append(
    'attachments',
    new Blob(['not an image'], { type: 'image/png' }),
    'image.png',
  )
  const invalidImageResponse = await fetch(baseUrl, {
    method: 'POST',
    headers,
    body: invalidImage,
  })
  assert.equal(invalidImageResponse.status, 400)
  assert.match((await invalidImageResponse.json()).message, /not a valid image/)

  const oversized = new FormData()
  oversized.append(
    'attachments',
    new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'image/png' }),
    'large.png',
  )
  const oversizedResponse = await fetch(baseUrl, {
    method: 'POST',
    headers,
    body: oversized,
  })
  assert.equal(oversizedResponse.status, 413)
  assert.match((await oversizedResponse.json()).message, /5 MB or smaller/)

  process.env.CLOUDINARY_CLOUD_NAME = 'test-cloud'
  process.env.CLOUDINARY_API_KEY = 'test-key'
  process.env.CLOUDINARY_API_SECRET = 'test-secret'
  context.mock.method(cloudinary.uploader, 'upload_stream', (options, callback) => ({
    end() {
      callback(null, {
        secure_url: 'https://res.cloudinary.com/test-cloud/image/upload/test.jpg',
        public_id: 'spendwise/tasks/test',
      })
    },
  }))
  context.mock.method(cloudinary.uploader, 'destroy', async () => {
    cleanupCalls += 1
    return { result: 'ok' }
  })

  const validImage = new FormData()
  validImage.append(
    'attachments',
    new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0x00])], { type: 'image/jpeg' }),
    'valid.jpg',
  )
  const successfulUpload = await fetch(baseUrl, {
    method: 'POST',
    headers,
    body: validImage,
  })
  assert.equal(successfulUpload.status, 201)
  const uploadedTask = await successfulUpload.json()
  assert.equal(uploadedTask.attachments.length, 1)
  assert.match(uploadedTask.attachments[0].secureUrl, /^https:\/\//)
  assert.equal(uploadedTask.attachments[0].publicId, 'spendwise/tasks/test')
  assert.equal(JSON.stringify(uploadedTask).includes('base64'), false)

  const failedUploadForm = new FormData()
  failedUploadForm.append(
    'attachments',
    new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0x00])], { type: 'image/jpeg' }),
    'valid.jpg',
  )
  failTaskCreate = true
  const failedSave = await fetch(baseUrl, {
    method: 'POST',
    headers,
    body: failedUploadForm,
  })
  assert.equal(failedSave.status, 500)
  assert.equal(cleanupCalls, 1)
})
