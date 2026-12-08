
import { createServer } from 'node:http'
import mongoose from 'mongoose'
import process from 'node:process'
import dotenv from 'dotenv'
import app from './app.js'
import createSocketServer from './socket/index.js'
import logger from './utils/logger.js'

// Load environment variables
dotenv.config()

const PORT = Number(process.env.PORT) || 5000
const MONGODB_URI = process.env.MONGODB_URI

const startServer = async () => {
  try {
    await mongoose.connect(MONGODB_URI)

    logger.info({ event: 'database.connected' })

    const httpServer = createServer(app)
    createSocketServer(httpServer, app)
    httpServer.on('error', (error) => {
      logger.error({
        event: 'server.listen.failed',
        errorName: error.name,
      })
      process.exitCode = 1
      mongoose.disconnect().catch((disconnectError) => {
        logger.error({
          event: 'database.disconnect.failed',
          errorName: disconnectError.name,
        })
      })
    })
    httpServer.listen(PORT, () => {
      logger.info({ event: 'server.started', port: PORT })
    })

  } catch (error) {
    logger.error({
      event: 'server.start.failed',
      errorName: error.name,
    })
    process.exitCode = 1
  }
}

if (!MONGODB_URI) {
  logger.error({
    event: 'server.configuration.invalid',
    reason: 'missing_mongodb_uri',
  })
  process.exitCode = 1
  logger.end()
} else if (/[<>]/.test(MONGODB_URI) || MONGODB_URI.includes('cluster-host')) {
  logger.error({
    event: 'server.configuration.invalid',
    reason: 'placeholder_mongodb_uri',
  })
  process.exitCode = 1
  logger.end()
} else {
  startServer()
}
