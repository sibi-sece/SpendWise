import mongoose from 'mongoose'
import Workspace from '../models/Workspace.js'

export async function findWorkspaceMembership(workspaceId, userId) {
  if (!mongoose.isValidObjectId(workspaceId)) return null

  const workspace = await Workspace.findOne({
    _id: workspaceId,
    'members.user': userId,
  })
  if (!workspace) return null

  const membership = workspace.members.find(
    (member) => String(member.user) === String(userId),
  )
  return membership ? { workspace, membership } : null
}

export function workspaceRoom(workspaceId) {
  return `workspace:${workspaceId}`
}

export function userRoom(userId) {
  return `user:${userId}`
}
