import mongoose from 'mongoose'
import httpError from '../middleware/httpError.js'
import ChatMessage from '../models/ChatMessage.js'
import { findWorkspaceMembership } from './workspaceAccess.js'
import { userRoom, workspaceRoom } from './workspaceAccess.js'
import logger from '../utils/logger.js'

export function validateChatMessage(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw httpError(400, 'Message request must be a JSON object.')
  }
  const message = typeof input.message === 'string'
    ? input.message.trim().replace(/\s+/g, ' ')
    : ''
  const clientMessageId = input.clientMessageId
  if (!message || message.length > 2000) {
    throw httpError(400, 'Message must be between 1 and 2000 characters.')
  }
  if (
    typeof clientMessageId !== 'string' ||
    clientMessageId.length > 128 ||
    !/^[A-Za-z0-9._:-]{8,128}$/.test(clientMessageId)
  ) {
    throw httpError(400, 'A valid client message ID is required.')
  }
  return { message, clientMessageId }
}

function serializeMessage(message) {
  return {
    id: String(message._id),
    workspaceId: String(message.workspace),
    sender: {
      id: String(message.sender?._id || message.sender),
      name: message.sender?.name || 'Former member',
    },
    message: message.message,
    clientMessageId: message.clientMessageId,
    createdAt: message.createdAt,
  }
}

async function getUnreadCount(workspaceId, member) {
  return ChatMessage.countDocuments({
    workspace: workspaceId,
    sender: { $ne: member.user },
    createdAt: { $gt: member.lastReadAt || member.joinedAt },
  })
}

async function broadcastUnreadCounts(workspace, io) {
  if (!io) return
  await Promise.all(
    workspace.members.map(async (member) => {
      const unreadCount = await getUnreadCount(
        workspace._id,
        member,
      )
      io.to(userRoom(member.user)).emit('workspace:unread', {
        workspaceId: String(workspace._id),
        unreadCount,
      })
    }),
  )
}

async function notifyUnreadCounts(workspace, io) {
  try {
    await broadcastUnreadCounts(workspace, io)
  } catch (error) {
    logger.error({
      event: 'chat.unread.broadcast.failed',
      workspaceId: String(workspace._id),
      errorName: error.name,
    })
  }
}

export async function createWorkspaceMessage({
  workspaceId,
  userId,
  input,
  io,
}) {
  if (!mongoose.isValidObjectId(workspaceId)) {
    throw httpError(404, 'Workspace not found.')
  }
  const { message, clientMessageId } = validateChatMessage(input)
  const access = await findWorkspaceMembership(workspaceId, userId)
  if (!access) {
    logger.warn({
      event: 'chat.message.denied',
      workspaceId: String(workspaceId),
      userId: String(userId),
    })
    throw httpError(404, 'Workspace not found.')
  }

  let created
  try {
    created = await ChatMessage.create({
      workspace: access.workspace._id,
      sender: userId,
      clientMessageId,
      message,
    })
  } catch (error) {
    if (error.code !== 11000) throw error
    const existing = await ChatMessage.findOne({
      workspace: access.workspace._id,
      sender: userId,
      clientMessageId,
    }).populate('sender', 'name')
    if (!existing) throw error
    const payload = serializeMessage(existing)
    io?.to(workspaceRoom(access.workspace._id)).emit('chat:message', payload)
    await notifyUnreadCounts(access.workspace, io)
    return { message: payload, duplicate: true }
  }

  await created.populate('sender', 'name')
  const payload = serializeMessage(created)
  io?.to(workspaceRoom(access.workspace._id)).emit('chat:message', payload)
  await notifyUnreadCounts(access.workspace, io)
  logger.info({
    event: 'chat.message.created',
    workspaceId: String(access.workspace._id),
    userId: String(userId),
    messageId: String(created._id),
  })
  return { message: payload, duplicate: false }
}
