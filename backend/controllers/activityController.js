import asyncHandler from '../middleware/asyncHandler.js'
import httpError from '../middleware/httpError.js'
import WorkspaceActivity from '../models/WorkspaceActivity.js'
import { findWorkspaceMembership } from '../services/workspaceAccess.js'
import {
  beforeCursorQuery,
  decodeCursor,
  encodeCursor,
  getPageSize,
} from '../utils/paginationCursor.js'

export const getWorkspaceActivities = asyncHandler(async (req, res) => {
  const access = await findWorkspaceMembership(req.params.workspaceId, req.user.id)
  if (!access) throw httpError(404, 'Workspace not found.')

  const limit = getPageSize(req.query.limit)
  const cursor = decodeCursor(req.query.cursor)
  if (!limit || cursor === false) {
    throw httpError(400, 'Activity pagination parameters are invalid.')
  }

  const items = await WorkspaceActivity.find({
    workspace: access.workspace._id,
    ...beforeCursorQuery(cursor),
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .populate('user', 'name')
  const hasMore = items.length > limit
  const page = items.slice(0, limit)
  res.json({
    activities: page.map((item) => ({
      id: String(item._id),
      workspaceId: String(item.workspace),
      user: {
        id: String(item.user?._id || item.user),
        name: item.user?.name || 'Former member',
      },
      action: item.action,
      description: item.description,
      createdAt: item.createdAt,
    })),
    nextCursor: hasMore && page.length ? encodeCursor(page[page.length - 1]) : null,
    hasMore,
  })
})
