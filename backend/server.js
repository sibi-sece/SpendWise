
import mongoose from 'mongoose'
import process from 'node:process'
import dotenv from 'dotenv'
import app from './app.js'

// Load environment variables
dotenv.config()

const PORT = Number(process.env.PORT) || 5000
const MONGODB_URI = process.env.MONGODB_URI

// Check MongoDB URI
if (!MONGODB_URI) {
  console.error('Error: MONGODB_URI is missing in backend/.env')
  process.exit(1)
}

// Check placeholder values
if (/[<>]/.test(MONGODB_URI) || MONGODB_URI.includes('cluster-host')) {
  console.error('Error: Replace placeholder values in MONGODB_URI')
  process.exit(1)
}

// Connect MongoDB and start server
const startServer = async () => {
  try {
    await mongoose.connect(MONGODB_URI)

    console.log('MongoDB Connected Successfully!')

    app.listen(PORT, () => {
      console.log(`SpendWise backend is running on port ${PORT}`)
    })

  } catch (error) {
    console.error('Failed to connect to MongoDB:', error.message)
    process.exit(1)
  }
}

startServer()
