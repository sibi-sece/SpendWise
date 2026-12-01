import { Router } from 'express'
import {
  createTask,
  deleteTask,
  getTaskById,
  getTasks,
  updateTask,
} from '../controllers/taskController.js'

const router = Router()

router.route('/').post(createTask).get(getTasks)
router
  .route('/:id')
  .get(getTaskById)
  .put(updateTask)
  .patch(updateTask)
  .delete(deleteTask)

export default router
