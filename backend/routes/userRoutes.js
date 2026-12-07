import { Router } from 'express'
import {
  deleteUser,
  getUserById,
  getUsers,
  updateUser,
} from '../controllers/userController.js'
import authenticate from '../middleware/authenticate.js'

const router = Router()

router.use(authenticate)
router.get('/', getUsers)
router
  .route('/:id')
  .get(getUserById)
  .put(updateUser)
  .patch(updateUser)
  .delete(deleteUser)

export default router
