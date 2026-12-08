import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import winston from 'winston'

const logDirectory = fileURLToPath(new URL('../logs/', import.meta.url))
dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) })
fs.mkdirSync(logDirectory, { recursive: true })

const format = winston.format.combine(
  winston.format.timestamp(),
  winston.format.errors({ stack: false }),
  winston.format.json(),
)

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
  format,
  defaultMeta: { service: 'spendwise-api' },
  transports: [
    new winston.transports.File({
      filename: path.join(logDirectory, 'error.log'),
      level: 'error',
    }),
    new winston.transports.File({
      filename: path.join(logDirectory, 'combined.log'),
    }),
  ],
})

if (process.env.NODE_ENV !== 'production') {
  logger.add(new winston.transports.Console({ format }))
}

export default logger
