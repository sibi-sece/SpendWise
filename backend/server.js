import mongoose from 'mongoose'
import process from 'node:process'
import app from './app.js'

const port = Number(process.env.PORT) || 5000
const mongoUri =
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/spendwise'

try {
  await mongoose.connect(mongoUri)
  app.listen(port, () => {
    console.log(`SpendWise backend is running on port ${port}`)
  })
} catch (error) {
  console.error('Failed to connect to MongoDB:', error)
  process.exitCode = 1
}
