import cors from 'cors'
import dotenv from 'dotenv'
import express from 'express'
import process from 'node:process'

dotenv.config()

const app = express()
const port = process.env.PORT || 5000
const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173'

app.use(cors({ origin: frontendUrl }))
app.use(express.json())

app.get('/api/status', (req, res) => {
  res.json({
    success: true,
    message: 'SpendWise Backend is Running',
  })
})

app.get('/api/transactions', (req, res) => {
  res.json([
    {
      title: 'Grocery Shopping',
      amount: 1200,
      type: 'Expense',
      category: 'Food',
      date: '2026-11-28',
    },
    {
      title: 'Freelance Work',
      amount: 5000,
      type: 'Income',
      category: 'Income',
      date: '2026-11-28',
    },
    {
      title: 'Bus Ticket',
      amount: 100,
      type: 'Expense',
      category: 'Transport',
      date: '2026-11-28',
    },
  ])
})

app.listen(port, () => {
  console.log(`SpendWise backend is running on port ${port}`)
})
