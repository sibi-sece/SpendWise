import asyncHandler from '../middleware/asyncHandler.js'
import httpError from '../middleware/httpError.js'
import ChatMessage from '../models/ChatMessage.js'
import Workspace from '../models/Workspace.js'
import { findWorkspaceMembership } from '../services/workspaceAccess.js'
import { createWorkspaceMessage } from '../services/chatService.js'
import {
  beforeCursorQuery,
  decodeCursor,
  encodeCursor,
  getPageSize,
} from '../utils/paginationCursor.js'

export const getWorkspaceMessages = asyncHandler(async (req, res) => {
  const access = await findWorkspaceMembership(req.params.workspaceId, req.user.id)
  if (!access) throw httpError(404, 'Workspace not found.')
  const limit = getPageSize(req.query.limit, 50)
  const cursor = decodeCursor(req.query.cursor)
  if (!limit || cursor === false) {
    throw httpError(400, 'Message pagination parameters are invalid.')
  }

  const newestFirst = await ChatMessage.find({
    workspace: access.workspace._id,
    ...beforeCursorQuery(cursor),
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .populate('sender', 'name')
  const hasMore = newestFirst.length > limit
  const page = newestFirst.slice(0, limit)
  const messages = page.reverse()
  res.json({
    messages: messages.map((message) => ({
      id: String(message._id),
      workspaceId: String(message.workspace),
      sender: {
        id: String(message.sender?._id || message.sender),
        name: message.sender?.name || 'Former member',
      },
      message: message.message,
      clientMessageId: message.clientMessageId,
      createdAt: message.createdAt,
    })),
    nextCursor: hasMore && page.length ? encodeCursor(page[0]) : null,
    hasMore,
  })
})

export const postWorkspaceMessage = asyncHandler(async (req, res) => {
  const result = await createWorkspaceMessage({
    workspaceId: req.params.workspaceId,
    userId: req.user.id,
    input: req.body,
    io: req.app.get('io'),
  })
  res.status(result.duplicate ? 200 : 201).json(result)
})

export const markWorkspaceMessagesRead = asyncHandler(async (req, res) => {
  const access = await findWorkspaceMembership(req.params.workspaceId, req.user.id)
  if (!access) throw httpError(404, 'Workspace not found.')
  const lastReadAt = new Date()
  await Workspace.updateOne(
    { _id: access.workspace._id, 'members.user': req.user.id },
    { $set: { 'members.$.lastReadAt': lastReadAt } },
  )
  const unreadCount = await ChatMessage.countDocuments({
    workspace: access.workspace._id,
    sender: { $ne: req.user.id },
    createdAt: { $gt: lastReadAt },
  })
  req.app.get('io')?.to(`user:${req.user.id}`).emit('workspace:unread', {
    workspaceId: String(access.workspace._id),
    unreadCount,
  })
  res.json({ unreadCount })
})
