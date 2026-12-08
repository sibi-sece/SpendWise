import { Router } from 'express'
import {
  getAdminSummary,
  getAdminUser,
  getAdminUsers,
  updateUserRole,
} from '../controllers/adminController.js'
import authenticate from '../middleware/authenticate.js'
import authorizeRoles from '../middleware/authorizeRoles.js'

const router = Router()

router.use(authenticate, authorizeRoles('admin'))
router.get('/summary', getAdminSummary)
router.get('/users', getAdminUsers)
router.get('/users/:id', getAdminUser)
router.patch('/users/:id/role', updateUserRole)

export default router
