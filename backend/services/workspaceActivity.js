import mongoose from 'mongoose'
import Workspace from '../models/Workspace.js'
import WorkspaceActivity from '../models/WorkspaceActivity.js'
import User from '../models/User.js'
import logger from '../utils/logger.js'

function toActivityPayload(activity, userName) {
  return {
    id: String(activity._id),
    workspaceId: String(activity.workspace),
    user: { id: String(activity.user), name: userName },
    action: activity.action,
    description: activity.description,
    createdAt: activity.createdAt,
  }
}

export async function createWorkspaceActivity({
  workspaceId,
  userId,
  action,
  description,
  io,
}) {
  const [activity, user] = await Promise.all([
    WorkspaceActivity.create({
      workspace: workspaceId,
      user: userId,
      action,
      description,
    }),
    User.findById(userId).select('name'),
  ])
  const payload = toActivityPayload(activity, user?.name || 'A member')
  io?.to(`workspace:${workspaceId}`).emit('activity:new', payload)
  logger.info({
    event: 'activity.created',
    action,
    workspaceId: String(workspaceId),
    userId: String(userId),
  })
  return payload
}

export async function recordActivityForUser({
  userId,
  action,
  description,
  io,
}) {
  if (!io || !mongoose.isValidObjectId(userId)) return

  const workspaces = await Workspace.find({ 'members.user': userId }).select('_id')
  await Promise.all(
    workspaces.map((workspace) =>
      createWorkspaceActivity({
        workspaceId: workspace._id,
        userId,
        action,
        description,
        io,
      }),
    ),
  )
}
