import mongoose from 'mongoose'

const transactionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Transaction title is required'],
      trim: true,
      maxlength: [100, 'Transaction title cannot exceed 100 characters'],
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0.01, 'Amount must be greater than zero'],
    },
    type: {
      type: String,
      required: [true, 'Transaction type is required'],
      enum: ['Income', 'Expense'],
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: [
        'Food',
        'Transport',
        'Education',
        'Health',
        'Shopping',
        'Other',
        'Income',
        'Salary',
        'Freelance',
        'Business',
      ],
    },
    date: {
      type: String,
      required: [true, 'Date is required'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format'],
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(document, result) {
        result.id = result._id.toString()
        delete result._id
        delete result.__v
        return result
      },
    },
  },
)

export default mongoose.model('Transaction', transactionSchema)
