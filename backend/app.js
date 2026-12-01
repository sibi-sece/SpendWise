import cors from 'cors'
import dotenv from 'dotenv'
import express from 'express'
import helmet from 'helmet'
import errorHandler from './middleware/errorHandler.js'
import notFound from './middleware/notFound.js'
import taskRoutes from './routes/taskRoutes.js'
import userRoutes from './routes/userRoutes.js'

dotenv.config()

const app = express()
const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173'

app.use(helmet())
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

app.use('/api/users', userRoutes)
app.use('/api/tasks', taskRoutes)
app.use(notFound)
app.use(errorHandler)

export default app
