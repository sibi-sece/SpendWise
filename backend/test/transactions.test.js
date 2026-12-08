import assert from 'node:assert/strict'
import jwt from 'jsonwebtoken'
import { test } from 'node:test'
import Transaction from '../models/Transaction.js'
import User from '../models/User.js'
import app from '../app.js'

const userId = '507f1f77bcf86cd799439011'
const otherUserId = '507f1f77bcf86cd799439012'
const transactionId = '507f1f77bcf86cd799439013'
const secret = 'transactions-test-secret-with-at-least-32-characters'
const frontendOrigin = 'http://localhost:5173'

test('transaction API authenticates users and scopes records to their owner', async (context) => {
  const previousSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = secret
  const records = new Map()
  context.mock.method(User, 'findById', (id) => ({
    select: async () => ({ _id: id, role: 'member' }),
  }))
  context.mock.method(Transaction, 'create', async (fields) => {
    const record = { id: transactionId, ...fields }
    records.set(record.id, record)
    return record
  })
  context.mock.method(Transaction, 'find', ({ user }) => ({
    sort: async () =>
      Array.from(records.values()).filter((record) => record.user === user),
  }))
  context.mock.method(Transaction, 'findOne', async ({ _id, user }) => {
    const record = records.get(_id)
    return record?.user === user ? record : null
  })
  context.mock.method(Transaction, 'findOneAndUpdate', async ({ _id, user }, fields) => {
    const record = records.get(_id)
    if (!record || record.user !== user) return null
    const updated = { ...record, ...fields }
    records.set(_id, updated)
    return updated
  })
  context.mock.method(Transaction, 'findOneAndDelete', async ({ _id, user }) => {
    const record = records.get(_id)
    if (record?.user !== user) return null
    records.delete(_id)
    return record
  })

  const server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  context.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
  })
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/transactions`
  const cookie = (id) => `spendwise_auth=${jwt.sign({ sub: id }, secret)}`
  const headers = {
    Cookie: cookie(userId),
    Origin: frontendOrigin,
    'Content-Type': 'application/json',
  }

  const unauthenticated = await fetch(baseUrl)
  assert.equal(unauthenticated.status, 401)

  records.set('foreign-record', {
    id: 'foreign-record',
    user: otherUserId,
    title: 'Private expense',
  })
  const foreignList = await fetch(baseUrl, { headers: { Cookie: cookie(userId) } })
  assert.deepEqual(await foreignList.json(), [])

  const createdResponse = await fetch(baseUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: '  Lunch   with team ',
      amount: 125,
      type: 'Expense',
      category: 'Food',
      date: '2026-12-01',
      user: otherUserId,
      admin: true,
    }),
  })
  assert.equal(createdResponse.status, 201)
  const created = await createdResponse.json()
  assert.equal(created.id, transactionId)
  assert.equal(created.title, 'Lunch with team')
  assert.equal(created.user, userId)
  assert.equal(Object.hasOwn(created, 'admin'), false)

  const listResponse = await fetch(baseUrl, { headers: { Cookie: cookie(userId) } })
  assert.deepEqual((await listResponse.json()).map(({ id }) => id), [transactionId])

  const foreignRead = await fetch(`${baseUrl}/foreign-record`, {
    headers: { Cookie: cookie(userId) },
  })
  assert.equal(foreignRead.status, 404)

  const updateResponse = await fetch(`${baseUrl}/${transactionId}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      title: 'Updated lunch',
      amount: 140,
      user: otherUserId,
    }),
  })
  assert.equal(updateResponse.status, 200)
  const updated = await updateResponse.json()
  assert.equal(updated.title, 'Updated lunch')
  assert.equal(updated.amount, 140)
  assert.equal(updated.user, userId)

  const foreignDelete = await fetch(`${baseUrl}/foreign-record`, {
    method: 'DELETE',
    headers,
  })
  assert.equal(foreignDelete.status, 404)
  assert.equal(records.has('foreign-record'), true)

  const deleteResponse = await fetch(`${baseUrl}/${transactionId}`, {
    method: 'DELETE',
    headers,
  })
  assert.equal(deleteResponse.status, 204)
  assert.equal(records.has(transactionId), false)
})
