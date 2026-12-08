import jwt from 'jsonwebtoken'
import { Server } from 'socket.io'
import User from '../models/User.js'
import { createWorkspaceMessage } from '../services/chatService.js'
import {
  findWorkspaceMembership,
  userRoom,
  workspaceRoom,
} from '../services/workspaceAccess.js'
import getJwtSecret from '../utils/jwtSecret.js'
import { AUTH_COOKIE_NAME } from '../utils/authCookie.js'
import logger from '../utils/logger.js'

function getCookieToken(header) {
  if (typeof header !== 'string') return null
  const entry = header.split(';').map((part) => part.trim()).find((part) =>
    part.startsWith(`${AUTH_COOKIE_NAME}=`),
  )
  if (!entry) return null
  try {
    return decodeURIComponent(entry.slice(AUTH_COOKIE_NAME.length + 1))
  } catch {
    return null
  }
}

function isValidWorkspaceId(value) {
  return typeof value === 'string' && /^[a-f\d]{24}$/i.test(value)
}

async function hasActiveSession(socket) {
  const userId = socket.data.user.id
  const token = getCookieToken(socket.handshake.headers.cookie)
  if (!token) {
    logger.warn({ event: 'socket.event.denied', userId, reason: 'missing_cookie' })
    return false
  }

  try {
    const payload = jwt.verify(token, getJwtSecret())
    if (
      typeof payload !== 'object' ||
      typeof payload.sub !== 'string' ||
      payload.sub !== userId
    ) {
      logger.warn({ event: 'socket.event.denied', userId, reason: 'invalid_claims' })
      return false
    }
    const user = await User.findById(userId).select('_id')
    if (!user) {
      logger.warn({ event: 'socket.event.denied', userId, reason: 'unknown_user' })
      return false
    }
    return true
  } catch (error) {
    logger.warn({
      event: 'socket.event.denied',
      userId,
      reason: error.name === 'JsonWebTokenError' ||
        error.name === 'TokenExpiredError' ||
        error.name === 'NotBeforeError'
        ? 'invalid_token'
        : 'authentication_error',
    })
    return false
  }
}

export default function createSocketServer(httpServer, app) {
  const frontendOrigin = new URL(
    process.env.FRONTEND_URL || 'http://localhost:5173',
  ).origin
  const io = new Server(httpServer, {
    cors: { origin: frontendOrigin, credentials: true },
    maxHttpBufferSize: 8 * 1024,
    allowRequest: (request, callback) => {
      callback(null, request.headers.origin === frontendOrigin)
    },
  })

  io.use(async (socket, next) => {
    const token = getCookieToken(socket.handshake.headers.cookie)
    if (!token) {
      logger.warn({ event: 'socket.connection.denied', reason: 'missing_cookie' })
      next(new Error('Authentication required.'))
      return
    }

    try {
      const payload = jwt.verify(token, getJwtSecret())
      if (typeof payload !== 'object' || typeof payload.sub !== 'string') {
        logger.warn({ event: 'socket.connection.denied', reason: 'invalid_claims' })
        next(new Error('Authentication required.'))
        return
      }
      const user = await User.findById(payload.sub).select('_id')
      if (!user) {
        logger.warn({ event: 'socket.connection.denied', reason: 'unknown_user' })
        next(new Error('Authentication required.'))
        return
      }
      socket.data.user = { id: String(user._id) }
      next()
    } catch (error) {
      logger.warn({
        event: 'socket.connection.denied',
        reason: error.name === 'JsonWebTokenError' ||
          error.name === 'TokenExpiredError' ||
          error.name === 'NotBeforeError'
          ? 'invalid_token'
          : 'authentication_error',
      })
      next(new Error('Authentication required.'))
    }
  })

  io.on('connection', (socket) => {
    const userId = socket.data.user.id
    socket.data.workspaceIds = new Set()
    socket.join(userRoom(userId))
    logger.info({ event: 'socket.connected', userId })

    socket.on('workspace:join', async (payload, acknowledge) => {
      if (!(await hasActiveSession(socket))) {
        acknowledge?.({ ok: false, error: 'Authentication required.' })
        socket.disconnect(true)
        return
      }
      const workspaceId = payload?.workspaceId
      if (!isValidWorkspaceId(workspaceId)) {
        acknowledge?.({ ok: false, error: 'Workspace not found.' })
        return
      }

      try {
        const access = await findWorkspaceMembership(workspaceId, userId)
        if (!access) {
          logger.warn({
            event: 'socket.workspace.join.denied',
            workspaceId,
            userId,
          })
          acknowledge?.({ ok: false, error: 'Workspace access denied.' })
          return
        }
        await socket.join(workspaceRoom(workspaceId))
        socket.data.workspaceIds.add(workspaceId)
        logger.debug({
          event: 'socket.workspace.membership.verified',
          workspaceId,
          userId,
        })
        logger.info({
          event: 'socket.workspace.joined',
          workspaceId,
          userId,
        })
        acknowledge?.({ ok: true, workspaceId })
      } catch (error) {
        logger.error({
          event: 'socket.workspace.join.failed',
          workspaceId,
          userId,
          errorName: error.name,
        })
        acknowledge?.({ ok: false, error: 'Could not join this workspace.' })
      }
    })

    socket.on('workspace:leave', async (payload, acknowledge) => {
      if (!(await hasActiveSession(socket))) {
        acknowledge?.({ ok: false, error: 'Authentication required.' })
        socket.disconnect(true)
        return
      }
      const workspaceId = payload?.workspaceId
      if (!isValidWorkspaceId(workspaceId)) {
        acknowledge?.({ ok: false, error: 'Workspace not found.' })
        return
      }
      await socket.leave(workspaceRoom(workspaceId))
      socket.data.workspaceIds.delete(workspaceId)
      logger.info({ event: 'socket.workspace.left', workspaceId, userId })
      acknowledge?.({ ok: true })
    })

    socket.on('chat:send', async (payload, acknowledge) => {
      if (!(await hasActiveSession(socket))) {
        acknowledge?.({ ok: false, error: 'Authentication required.' })
        socket.disconnect(true)
        return
      }
      const workspaceId = payload?.workspaceId
      if (
        !isValidWorkspaceId(workspaceId) ||
        !socket.rooms.has(workspaceRoom(workspaceId))
      ) {
        logger.warn({
          event: 'socket.chat.send.denied',
          workspaceId: isValidWorkspaceId(workspaceId) ? workspaceId : undefined,
          userId,
        })
        acknowledge?.({ ok: false, error: 'Join this workspace before sending a message.' })
        return
      }

      try {
        const result = await createWorkspaceMessage({
          workspaceId,
          userId,
          input: payload,
          io,
        })
        acknowledge?.({ ok: true, ...result })
      } catch (error) {
        if ((error.statusCode || 500) >= 500) {
          logger.error({
            event: 'socket.chat.send.failed',
            workspaceId,
            userId,
          })
        } else {
          logger.warn({
            event: 'socket.chat.send.rejected',
            workspaceId,
            userId,
            statusCode: error.statusCode,
          })
        }
        acknowledge?.({
          ok: false,
          error: error.statusCode && error.statusCode < 500
            ? error.message
            : 'Could not send this message.',
        })
      }
    })

    socket.on('disconnect', (reason) => {
      logger.info({
        event: 'socket.disconnected',
        userId,
        reason: reason === 'server namespace disconnect' ? 'server' : 'client',
      })
      for (const workspaceId of socket.data.workspaceIds) {
        logger.info({ event: 'socket.workspace.left', workspaceId, userId })
      }
    })
  })

  app.set('io', io)
  return io
}
