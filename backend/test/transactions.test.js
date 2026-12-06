import assert from 'node:assert/strict'
import { test } from 'node:test'
import Transaction from '../models/Transaction.js'
import app from '../app.js'

const transactionId = '507f1f77bcf86cd799439011'

test('transaction API creates, reads, sanitizes, updates, and deletes records', async (context) => {
  const records = new Map()
  context.mock.method(Transaction, 'create', async (fields) => {
    const record = { id: transactionId, ...fields }
    records.set(record.id, record)
    return record
  })
  context.mock.method(Transaction, 'find', () => ({
    sort: async () => Array.from(records.values()),
  }))
  context.mock.method(Transaction, 'findById', async (id) => records.get(id) || null)
  context.mock.method(Transaction, 'findByIdAndUpdate', async (id, fields) => {
    const record = records.get(id)
    if (!record) return null
    const updated = { ...record, ...fields }
    records.set(id, updated)
    return updated
  })
  context.mock.method(Transaction, 'findByIdAndDelete', async (id) => {
    const record = records.get(id) || null
    records.delete(id)
    return record
  })

  const server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  context.after(() => new Promise((resolve) => server.close(resolve)))
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/transactions`

  const invalid = await fetch(baseUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Bad amount',
      amount: '100',
      type: 'Expense',
      category: 'Food',
      date: '2026-12-01',
    }),
  })
  assert.equal(invalid.status, 400)

  const createdResponse = await fetch(baseUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: '  Lunch   with team ',
      amount: 125,
      type: 'Expense',
      category: 'Food',
      date: '2026-12-01',
      admin: true,
      $set: { amount: 0 },
    }),
  })
  assert.equal(createdResponse.status, 201)
  const created = await createdResponse.json()
  assert.equal(created.id, transactionId)
  assert.equal(created.title, 'Lunch with team')
  assert.equal(created.amount, 125)
  assert.equal(Object.hasOwn(created, 'admin'), false)

  const listResponse = await fetch(baseUrl)
  assert.equal(listResponse.status, 200)
  assert.equal((await listResponse.json()).length, 1)

  const readResponse = await fetch(`${baseUrl}/${transactionId}`)
  assert.equal(readResponse.status, 200)
  assert.equal((await readResponse.json()).id, transactionId)

  const updateResponse = await fetch(`${baseUrl}/${transactionId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Updated lunch',
      amount: 140,
      $set: { type: 'Income' },
    }),
  })
  assert.equal(updateResponse.status, 200)
  const updated = await updateResponse.json()
  assert.equal(updated.title, 'Updated lunch')
  assert.equal(updated.amount, 140)
  assert.equal(updated.type, 'Expense')

  const deleteResponse = await fetch(`${baseUrl}/${transactionId}`, {
    method: 'DELETE',
  })
  assert.equal(deleteResponse.status, 204)
  assert.equal(records.size, 0)

  const missingResponse = await fetch(`${baseUrl}/${transactionId}`)
  assert.equal(missingResponse.status, 404)
})
