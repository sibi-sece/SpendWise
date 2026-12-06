import { Router } from 'express'
import {
  createTask,
  deleteTaskAttachment,
  deleteTask,
  getTaskById,
  getTasks,
  updateTask,
  uploadTaskAttachments,
} from '../controllers/taskController.js'
import authenticate from '../middleware/authenticate.js'
import uploadTaskAttachmentsMiddleware from '../middleware/uploadTaskAttachments.js'

const router = Router()

router.use(authenticate)
router
  .route('/')
  .post(uploadTaskAttachmentsMiddleware, createTask)
  .get(getTasks)
router
  .route('/:id')
  .get(getTaskById)
  .put(uploadTaskAttachmentsMiddleware, updateTask)
  .patch(uploadTaskAttachmentsMiddleware, updateTask)
  .delete(deleteTask)
router
  .route('/:id/attachments')
  .post(uploadTaskAttachmentsMiddleware, uploadTaskAttachments)
router.delete('/:id/attachments/:attachmentId', deleteTaskAttachment)

export default router
