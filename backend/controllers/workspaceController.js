import { createHash, randomBytes } from 'node:crypto'
import asyncHandler from '../middleware/asyncHandler.js'
import httpError from '../middleware/httpError.js'
import ChatMessage from '../models/ChatMessage.js'
import User from '../models/User.js'
import Workspace from '../models/Workspace.js'
import {
  createWorkspaceActivity,
} from '../services/workspaceActivity.js'
import { findWorkspaceMembership, userRoom, workspaceRoom } from '../services/workspaceAccess.js'
import logger from '../utils/logger.js'

const inviteCode = () => randomBytes(24).toString('base64url')
const hashInviteCode = (code) =>
  createHash('sha256').update(code).digest('hex')

function getIo(req) {
  return req.app.get('io')
}

function normalizeName(value) {
  if (typeof value !== 'string') {
    throw httpError(400, 'Workspace name must be a string.')
  }
  const name = value.trim().replace(/\s+/g, ' ')
  if (name.length < 2 || name.length > 80) {
    throw httpError(400, 'Workspace name must be between 2 and 80 characters.')
  }
  return name
}

async function ensurePersonalWorkspace(userId, userName) {
  const existing = await Workspace.findOne({ personalOwner: userId })
  if (existing) return { workspace: existing, created: false }

  try {
    const workspace = await Workspace.create({
      name: `${userName}'s Workspace`.slice(0, 80),
      personalOwner: userId,
      inviteCodeHash: hashInviteCode(inviteCode()),
      members: [{ user: userId, role: 'owner' }],
    })
    return { workspace, created: true }
  } catch (error) {
    if (error.code !== 11000) throw error
    return {
      workspace: await Workspace.findOne({ personalOwner: userId }),
      created: false,
    }
  }
}

async function serializeWorkspace(workspace, userId) {
  const membership = workspace.members.find(
    (member) => String(member.user) === String(userId),
  )
  const unreadCount = await ChatMessage.countDocuments({
    workspace: workspace._id,
    sender: { $ne: userId },
    createdAt: { $gt: membership?.lastReadAt || membership?.joinedAt || new Date(0) },
  })
  return {
    id: String(workspace._id),
    name: workspace.name,
    role: membership?.role,
    memberCount: workspace.members.length,
    unreadCount,
  }
}

export const getWorkspaces = asyncHandler(async (req, res) => {
  let workspaces = await Workspace.find({ 'members.user': req.user.id }).sort({
    createdAt: 1,
  })
  if (workspaces.length === 0) {
    const user = await User.findById(req.user.id).select('name')
    if (!user) throw httpError(401, 'Your account is no longer available.')
    const personal = await ensurePersonalWorkspace(req.user.id, user.name)
    if (personal.created) {
      await createWorkspaceActivity({
        workspaceId: personal.workspace._id,
        userId: req.user.id,
        action: 'workspace.created',
        description: 'Created a personal workspace.',
        io: req.app.get('io'),
      })
      await createWorkspaceActivity({
        workspaceId: personal.workspace._id,
        userId: req.user.id,
        action: 'auth.login',
        description: 'Signed in.',
        io: req.app.get('io'),
      })
    }
    workspaces = await Workspace.find({ 'members.user': req.user.id }).sort({
      createdAt: 1,
    })
  }

  const serialized = await Promise.all(
    workspaces.map((workspace) => serializeWorkspace(workspace, req.user.id)),
  )
  res.json({ workspaces: serialized })
})

export const createWorkspace = asyncHandler(async (req, res) => {
  const name = normalizeName(req.body?.name)
  const code = inviteCode()
  const workspace = await Workspace.create({
    name,
    inviteCodeHash: hashInviteCode(code),
    members: [{ user: req.user.id, role: 'owner' }],
  })
  await createWorkspaceActivity({
    workspaceId: workspace._id,
    userId: req.user.id,
    action: 'workspace.created',
    description: 'Created this workspace.',
    io: getIo(req),
  })
  logger.info({
    event: 'workspace.created',
    workspaceId: String(workspace._id),
    userId: req.user.id,
  })
  res.status(201).json({
    workspace: await serializeWorkspace(workspace, req.user.id),
    inviteCode: code,
  })
})

export const joinWorkspace = asyncHandler(async (req, res) => {
  const code = typeof req.body?.inviteCode === 'string'
    ? req.body.inviteCode.trim()
    : ''
  if (!/^[A-Za-z0-9_-]{32}$/.test(code)) {
    throw httpError(400, 'Enter a valid workspace invite code.')
  }

  const workspace = await Workspace.findOne({
    inviteCodeHash: hashInviteCode(code),
  }).select('+inviteCodeHash')
  if (!workspace) {
    logger.warn({ event: 'workspace.join.denied', userId: req.user.id })
    throw httpError(404, 'Workspace invite code is invalid or expired.')
  }
  if (workspace.members.some((member) => String(member.user) === req.user.id)) {
    return res.json({
      workspace: await serializeWorkspace(workspace, req.user.id),
      alreadyMember: true,
    })
  }

  const joinedAt = new Date()
  const result = await Workspace.updateOne(
    { _id: workspace._id, 'members.user': { $ne: req.user.id } },
    {
      $push: {
        members: {
          user: req.user.id,
          role: 'member',
          joinedAt,
          lastReadAt: joinedAt,
        },
      },
    },
  )
  const updatedWorkspace = await Workspace.findById(workspace._id)
  if (result.modifiedCount > 0) {
    await createWorkspaceActivity({
      workspaceId: workspace._id,
      userId: req.user.id,
      action: 'workspace.member_joined',
      description: 'Joined this workspace.',
      io: getIo(req),
    })
    logger.info({
      event: 'workspace.member.joined',
      workspaceId: String(workspace._id),
      userId: req.user.id,
    })
  }
  res.status(result.modifiedCount > 0 ? 200 : 409).json({
    workspace: await serializeWorkspace(updatedWorkspace, req.user.id),
    alreadyMember: result.modifiedCount === 0,
  })
})

export const regenerateInvite = asyncHandler(async (req, res) => {
  const access = await findWorkspaceMembership(req.params.workspaceId, req.user.id)
  if (!access || access.membership.role !== 'owner') {
    logger.warn({
      event: 'workspace.invite.denied',
      workspaceId: req.params.workspaceId,
      userId: req.user.id,
    })
    throw httpError(404, 'Workspace not found.')
  }

  const code = inviteCode()
  access.workspace.inviteCodeHash = hashInviteCode(code)
  await access.workspace.save()
  await createWorkspaceActivity({
    workspaceId: access.workspace._id,
    userId: req.user.id,
    action: 'workspace.invite_regenerated',
    description: 'Regenerated the workspace invite code.',
    io: getIo(req),
  })
  res.json({ inviteCode: code })
})

export const removeWorkspaceMember = asyncHandler(async (req, res) => {
  const access = await findWorkspaceMembership(req.params.workspaceId, req.user.id)
  if (!access || access.membership.role !== 'owner') {
    logger.warn({
      event: 'workspace.member.remove.denied',
      workspaceId: req.params.workspaceId,
      userId: req.user.id,
    })
    throw httpError(404, 'Workspace not found.')
  }
  if (req.params.memberId === req.user.id) {
    throw httpError(400, 'Workspace owners cannot remove themselves.')
  }
  const target = access.workspace.members.find(
    (member) => String(member.user) === req.params.memberId,
  )
  if (!target || target.role === 'owner') {
    throw httpError(404, 'Workspace member not found.')
  }

  await Workspace.updateOne(
    { _id: access.workspace._id },
    { $pull: { members: { user: target.user } } },
  )
  const io = getIo(req)
  io?.in(userRoom(target.user)).socketsLeave(workspaceRoom(access.workspace._id))
  io?.to(userRoom(target.user)).emit('workspace:membership_removed', {
    workspaceId: String(access.workspace._id),
  })
  await createWorkspaceActivity({
    workspaceId: access.workspace._id,
    userId: req.user.id,
    action: 'workspace.member_removed',
    description: 'Removed a member from this workspace.',
    io,
  })
  logger.info({
    event: 'workspace.member.removed',
    workspaceId: String(access.workspace._id),
    userId: req.user.id,
  })
  res.json({ success: true })
})

export const leaveWorkspace = asyncHandler(async (req, res) => {
  const access = await findWorkspaceMembership(req.params.workspaceId, req.user.id)
  if (!access) throw httpError(404, 'Workspace not found.')
  if (access.membership.role === 'owner') {
    throw httpError(400, 'Workspace owners must transfer ownership before leaving.')
  }

  await Workspace.updateOne(
    { _id: access.workspace._id },
    { $pull: { members: { user: req.user.id } } },
  )
  const io = getIo(req)
  io?.in(userRoom(req.user.id)).socketsLeave(workspaceRoom(access.workspace._id))
  await createWorkspaceActivity({
    workspaceId: access.workspace._id,
    userId: req.user.id,
    action: 'workspace.member_left',
    description: 'Left this workspace.',
    io,
  })
  res.json({ success: true })
})

export const getWorkspaceMembers = asyncHandler(async (req, res) => {
  const access = await findWorkspaceMembership(req.params.workspaceId, req.user.id)
  if (!access) throw httpError(404, 'Workspace not found.')
  const userIds = access.workspace.members.map((member) => member.user)
  const users = await User.find({ _id: { $in: userIds } }).select('_id name')
  const namesById = new Map(users.map((user) => [String(user._id), user.name]))
  res.json({
    members: access.workspace.members.map((member) => ({
      id: String(member.user),
      name: namesById.get(String(member.user)) || 'Former member',
      role: member.role,
    })),
  })
})
