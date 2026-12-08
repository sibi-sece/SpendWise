import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import jwt from 'jsonwebtoken'
import { io as createClient } from 'socket.io-client'
import { test } from 'node:test'
import app from '../app.js'
import ChatMessage from '../models/ChatMessage.js'
import User from '../models/User.js'
import Workspace from '../models/Workspace.js'
import WorkspaceActivity from '../models/WorkspaceActivity.js'
import { createWorkspaceMessage } from '../services/chatService.js'
import { createWorkspaceActivity } from '../services/workspaceActivity.js'
import createSocketServer from '../socket/index.js'

const userId = '507f1f77bcf86cd799439011'
const workspaceId = '507f1f77bcf86cd799439014'
const secret = 'workspace-test-secret-with-at-least-32-characters'
const frontendOrigin = 'http://localhost:5173'

test('socket authentication and workspace membership are enforced', async (context) => {
  const previousSecret = process.env.JWT_SECRET
  const previousOrigin = process.env.FRONTEND_URL
  process.env.JWT_SECRET = secret
  process.env.FRONTEND_URL = frontendOrigin
  context.mock.method(User, 'findById', (id) => ({
    select: async () => ({ _id: id }),
  }))
  context.mock.method(Workspace, 'findOne', async ({ _id }) =>
    String(_id) === workspaceId
      ? {
          _id: workspaceId,
          members: [{ user: userId, role: 'owner' }],
        }
      : null,
  )
  context.mock.method(ChatMessage, 'create', async (fields) => ({
    _id: '507f1f77bcf86cd799439018',
    workspace: fields.workspace,
    sender: fields.sender,
    clientMessageId: fields.clientMessageId,
    message: fields.message,
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    async populate() {
      this.sender = { _id: userId, name: 'Workspace member' }
      return this
    },
  }))
  context.mock.method(ChatMessage, 'countDocuments', async () => 0)

  const httpServer = createServer(app)
  const socketServer = createSocketServer(httpServer, app)
  await new Promise((resolve) => httpServer.listen(0, resolve))
  const address = httpServer.address()
  const serverUrl = `http://127.0.0.1:${address.port}`
  context.after(async () => {
    await new Promise((resolve) => socketServer.close(resolve))
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
    if (previousOrigin === undefined) delete process.env.FRONTEND_URL
    else process.env.FRONTEND_URL = previousOrigin
  })

  const unauthenticated = createClient(serverUrl, {
    transports: ['websocket'],
    extraHeaders: { Origin: frontendOrigin },
    reconnection: false,
  })
  const rejection = await new Promise((resolve) => {
    unauthenticated.once('connect_error', resolve)
  })
  assert.match(rejection.message, /Authentication required/)
  unauthenticated.close()

  const token = jwt.sign({ sub: userId }, secret)
  const untrustedOrigin = createClient(serverUrl, {
    transports: ['websocket'],
    extraHeaders: {
      Cookie: `spendwise_auth=${token}`,
      Origin: 'https://untrusted.example',
    },
    reconnection: false,
  })
  const originRejection = await new Promise((resolve) => {
    untrustedOrigin.once('connect_error', resolve)
  })
  assert.ok(originRejection)
  untrustedOrigin.close()

  const client = createClient(serverUrl, {
    transports: ['websocket'],
    extraHeaders: {
      Cookie: `spendwise_auth=${token}`,
      Origin: frontendOrigin,
    },
    reconnectionAttempts: 3,
    reconnectionDelay: 20,
  })
  await new Promise((resolve, reject) => {
    client.once('connect', resolve)
    client.once('connect_error', reject)
  })

  const authorized = await new Promise((resolve) => {
    client.emit('workspace:join', { workspaceId }, resolve)
  })
  assert.deepEqual(authorized, { ok: true, workspaceId })
  const liveMessage = new Promise((resolve) => {
    client.once('chat:message', resolve)
  })
  const sentMessage = await new Promise((resolve) => {
    client.emit('chat:send', {
      workspaceId,
      message: 'A real-time message',
      clientMessageId: 'socket-msg-0001',
    }, resolve)
  })
  assert.equal(sentMessage.ok, true)
  assert.equal(sentMessage.message.message, 'A real-time message')
  assert.equal((await liveMessage).id, sentMessage.message.id)

  const denied = await new Promise((resolve) => {
    client.emit('workspace:join', {
      workspaceId: '507f1f77bcf86cd799439015',
    }, resolve)
  })
  assert.deepEqual(denied, { ok: false, error: 'Workspace access denied.' })

  const reconnected = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Socket did not reconnect.')), 3000)
    client.once('connect', () => {
      clearTimeout(timeout)
      resolve()
    })
  })
  client.io.engine.close()
  await reconnected
  assert.equal(client.connected, true)
  const rejoined = await new Promise((resolve) => {
    client.emit('workspace:join', { workspaceId }, resolve)
  })
  assert.deepEqual(rejoined, { ok: true, workspaceId })
  client.close()
})

test('workspace APIs do not expose activity or chat to non-members', async (context) => {
  const previousSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = secret
  context.mock.method(User, 'findById', (id) => ({
    select: async () => ({ _id: id, role: 'member' }),
  }))
  context.mock.method(Workspace, 'findOne', async () => null)

  const server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  context.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
  })
  const cookie = `spendwise_auth=${jwt.sign({ sub: userId }, secret)}`
  const url = `http://127.0.0.1:${server.address().port}/api/workspaces/${workspaceId}`

  const activityResponse = await fetch(`${url}/activities`, {
    headers: { Cookie: cookie },
  })
  assert.equal(activityResponse.status, 404)

  const messagesResponse = await fetch(`${url}/messages`, {
    headers: { Cookie: cookie },
  })
  assert.equal(messagesResponse.status, 404)

  const sendResponse = await fetch(`${url}/messages`, {
    method: 'POST',
    headers: {
      Cookie: cookie,
      Origin: frontendOrigin,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message: 'Should not be delivered',
      clientMessageId: 'client-msg-denied',
    }),
  })
  assert.equal(sendResponse.status, 404)
})

test('workspace chat read status updates the member cursor and unread count', async (context) => {
  const previousSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = secret
  context.mock.method(User, 'findById', (id) => ({
    select: async () => ({ _id: id, role: 'member' }),
  }))
  context.mock.method(Workspace, 'findOne', async () => ({
    _id: workspaceId,
    members: [{ user: userId, role: 'member', lastReadAt: new Date(0) }],
  }))
  let update
  context.mock.method(Workspace, 'updateOne', async (filter, changes) => {
    update = { filter, changes }
    return { modifiedCount: 1 }
  })
  context.mock.method(ChatMessage, 'countDocuments', async () => 2)

  const server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  context.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
  })
  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/api/workspaces/${workspaceId}/messages/read`,
    {
      method: 'PATCH',
      headers: {
        Cookie: `spendwise_auth=${jwt.sign({ sub: userId }, secret)}`,
        Origin: frontendOrigin,
      },
    },
  )

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { unreadCount: 2 })
  assert.equal(update.filter._id, workspaceId)
  assert.ok(update.changes.$set['members.$.lastReadAt'] instanceof Date)
})

test('workspace socket reconnects and can rejoin authorized rooms', async (context) => {
  const previousSecret = process.env.JWT_SECRET
  const previousOrigin = process.env.FRONTEND_URL
  process.env.JWT_SECRET = secret
  process.env.FRONTEND_URL = frontendOrigin
  context.mock.method(User, 'findById', (id) => ({
    select: async () => ({ _id: id }),
  }))
  context.mock.method(Workspace, 'findOne', async () => ({
    _id: workspaceId,
    members: [{ user: userId, role: 'owner' }],
  }))

  const httpServer = createServer(app)
  const socketServer = createSocketServer(httpServer, app)
  await new Promise((resolve) => httpServer.listen(0, resolve))
  const client = createClient(`http://127.0.0.1:${httpServer.address().port}`, {
    transports: ['websocket'],
    extraHeaders: {
      Cookie: `spendwise_auth=${jwt.sign({ sub: userId }, secret)}`,
      Origin: frontendOrigin,
    },
    reconnectionAttempts: 3,
    reconnectionDelay: 20,
  })
  await new Promise((resolve, reject) => {
    client.once('connect', resolve)
    client.once('connect_error', reject)
  })
  context.after(async () => {
    client.close()
    await new Promise((resolve) => socketServer.close(resolve))
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
    if (previousOrigin === undefined) delete process.env.FRONTEND_URL
    else process.env.FRONTEND_URL = previousOrigin
  })

  const initialJoin = await new Promise((resolve) => {
    client.emit('workspace:join', { workspaceId }, resolve)
  })
  assert.equal(initialJoin.ok, true)
  const reconnected = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Socket did not reconnect.')), 3000)
    client.io.once('reconnect', () => {
      clearTimeout(timeout)
      resolve()
    })
  })
  client.io.engine.close()
  await reconnected
  const rejoined = await new Promise((resolve) => {
    client.emit('workspace:join', { workspaceId }, resolve)
  })
  assert.deepEqual(rejoined, { ok: true, workspaceId })
})

test('chat messages are authorized, persisted once, and safely retried', async (context) => {
  const workspace = {
    _id: workspaceId,
    members: [{ user: userId, role: 'owner', lastReadAt: new Date() }],
  }
  context.mock.method(Workspace, 'findOne', async ({ _id }) =>
    String(_id) === workspaceId ? workspace : null,
  )

  let persisted = 0
  const createdMessage = {
    _id: '507f1f77bcf86cd799439016',
    workspace: workspaceId,
    sender: userId,
    clientMessageId: 'client-msg-1234',
    message: 'Hello workspace',
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    async populate() {
      this.sender = { _id: userId, name: 'Workspace member' }
      return this
    },
  }
  context.mock.method(ChatMessage, 'create', async () => {
    persisted += 1
    return createdMessage
  })
  context.mock.method(ChatMessage, 'countDocuments', async () => 0)
  const emitted = []
  const io = {
    to(room) {
      return {
        emit(event, payload) {
          emitted.push({ room, event, payload })
        },
      }
    },
  }

  await assert.rejects(
    createWorkspaceMessage({
      workspaceId: '507f1f77bcf86cd799439015',
      userId,
      input: { message: 'Not allowed', clientMessageId: 'client-msg-1234' },
    }),
    { statusCode: 404 },
  )
  assert.equal(persisted, 0)

  const result = await createWorkspaceMessage({
    workspaceId,
    userId,
    input: { message: '  Hello   workspace ', clientMessageId: 'client-msg-1234' },
    io,
  })
  assert.equal(result.duplicate, false)
  assert.equal(result.message.message, 'Hello workspace')
  assert.equal(result.message.sender.name, 'Workspace member')
  assert.equal(persisted, 1)
  assert.ok(emitted.some((event) =>
    event.room === `workspace:${workspaceId}` && event.event === 'chat:message',
  ))
  assert.ok(emitted.some((event) =>
    event.room === `user:${userId}` && event.event === 'workspace:unread',
  ))
})

test('duplicate chat message submissions return the existing persisted message', async (context) => {
  const workspace = {
    _id: workspaceId,
    members: [{ user: userId, role: 'owner', lastReadAt: new Date() }],
  }
  context.mock.method(Workspace, 'findOne', async ({ _id }) =>
    String(_id) === workspaceId ? workspace : null,
  )
  const createdMessage = {
    _id: '507f1f77bcf86cd799439016',
    workspace: workspaceId,
    sender: { _id: userId, name: 'Workspace member' },
    clientMessageId: 'client-msg-1234',
    message: 'Hello workspace',
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
  }
  const duplicateError = Object.assign(new Error('duplicate key'), { code: 11000 })
  context.mock.method(ChatMessage, 'create', async () => {
    throw duplicateError
  })
  context.mock.method(ChatMessage, 'findOne', () => ({
    populate: async () => createdMessage,
  }))
  const retry = await createWorkspaceMessage({
    workspaceId,
    userId,
    input: { message: 'Hello workspace', clientMessageId: 'client-msg-1234' },
  })
  assert.equal(retry.duplicate, true)
  assert.equal(retry.message.id, createdMessage._id)
})

test('workspace activities are persisted and broadcast without expense details', async (context) => {
  const createdAt = new Date('2026-12-01T10:00:00.000Z')
  const record = {
    _id: '507f1f77bcf86cd799439017',
    workspace: workspaceId,
    user: userId,
    action: 'expense.created',
    description: 'Created an expense.',
    createdAt,
  }
  context.mock.method(WorkspaceActivity, 'create', async () => record)
  context.mock.method(User, 'findById', () => ({
    select: async () => ({ name: 'Workspace member' }),
  }))
  const emitted = []
  const io = {
    to(room) {
      return {
        emit(event, payload) {
          emitted.push({ room, event, payload })
        },
      }
    },
  }

  const activity = await createWorkspaceActivity({
    workspaceId,
    userId,
    action: 'expense.created',
    description: 'Created an expense.',
    io,
  })
  assert.equal(activity.description, 'Created an expense.')
  assert.equal(activity.user.name, 'Workspace member')
  assert.ok(emitted.some((event) =>
    event.room === `workspace:${workspaceId}` &&
    event.event === 'activity:new' &&
    !Object.hasOwn(event.payload, 'amount'),
  ))
})
