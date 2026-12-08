import { Router } from 'express'
import {
  createWorkspace,
  getWorkspaceMembers,
  getWorkspaces,
  joinWorkspace,
  leaveWorkspace,
  regenerateInvite,
  removeWorkspaceMember,
} from '../controllers/workspaceController.js'
import {
  getWorkspaceActivities,
} from '../controllers/activityController.js'
import {
  getWorkspaceMessages,
  markWorkspaceMessagesRead,
  postWorkspaceMessage,
} from '../controllers/chatController.js'
import authenticate from '../middleware/authenticate.js'

const router = Router()

router.use(authenticate)
router.get('/', getWorkspaces)
router.post('/', createWorkspace)
router.post('/join', joinWorkspace)
router.get('/:workspaceId/members', getWorkspaceMembers)
router.post('/:workspaceId/invite', regenerateInvite)
router.delete('/:workspaceId/members/:memberId', removeWorkspaceMember)
router.delete('/:workspaceId/membership', leaveWorkspace)
router.get('/:workspaceId/activities', getWorkspaceActivities)
router.get('/:workspaceId/messages', getWorkspaceMessages)
router.post('/:workspaceId/messages', postWorkspaceMessage)
router.patch('/:workspaceId/messages/read', markWorkspaceMessagesRead)

export default router
