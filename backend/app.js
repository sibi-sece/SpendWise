import cors from 'cors'
import cookieParser from 'cookie-parser'
import dotenv from 'dotenv'
import express from 'express'
import helmet from 'helmet'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import errorHandler from './middleware/errorHandler.js'
import notFound from './middleware/notFound.js'
import requireSameOrigin from './middleware/requireSameOrigin.js'
import adminRoutes from './routes/adminRoutes.js'
import aiRoutes from './routes/aiRoutes.js'
import authRoutes from './routes/authRoutes.js'
import taskRoutes from './routes/taskRoutes.js'
import transactionRoutes from './routes/transactionRoutes.js'
import userRoutes from './routes/userRoutes.js'
import workspaceRoutes from './routes/workspaceRoutes.js'

dotenv.config({
  path: fileURLToPath(new URL('.env', import.meta.url)),
})

const app = express()
const frontendOrigin = new URL(
  process.env.FRONTEND_URL || 'http://localhost:5173',
).origin

app.use(helmet())
app.use(cors({ origin: frontendOrigin, credentials: true }))
app.use(express.json())
app.use(cookieParser())

app.get('/api/status', (req, res) => {
  res.json({
    success: true,
    message: 'SpendWise Backend is Running',
  })
})

app.use('/api/transactions', requireSameOrigin(frontendOrigin), transactionRoutes)
app.use('/api/auth', requireSameOrigin(frontendOrigin), authRoutes)
app.use('/api/admin', requireSameOrigin(frontendOrigin), adminRoutes)
app.use('/api/ai', requireSameOrigin(frontendOrigin), aiRoutes)
app.use('/api/users', requireSameOrigin(frontendOrigin), userRoutes)
app.use('/api/tasks', requireSameOrigin(frontendOrigin), taskRoutes)
app.use('/api/workspaces', requireSameOrigin(frontendOrigin), workspaceRoutes)
app.use(notFound)
app.use(errorHandler)

export default app
