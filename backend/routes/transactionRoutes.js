import { Router } from 'express'
import {
  createTransaction,
  deleteTransaction,
  getTransactionById,
  getTransactions,
  updateTransaction,
} from '../controllers/transactionController.js'
import authenticate from '../middleware/authenticate.js'

const router = Router()

router.use(authenticate)
router.route('/').post(createTransaction).get(getTransactions)
router
  .route('/:id')
  .get(getTransactionById)
  .put(updateTransaction)
  .patch(updateTransaction)
  .delete(deleteTransaction)

export default router
