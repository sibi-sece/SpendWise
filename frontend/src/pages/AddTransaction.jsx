import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'

const transactionSchema = z.object({
  title: z.string().trim().min(1, 'Transaction title is required'),
  amount: z
    .string()
    .min(1, 'Please enter a valid amount')
    .refine(
      (value) => !Number.isNaN(Number(value)) && Number(value) > 0,
      'Please enter a valid amount',
    )
    .transform((value) => Number(value)),
  type: z
    .string()
    .min(1, 'Please select a transaction type')
    .refine(
      (value) => value === 'Income' || value === 'Expense',
      'Please select a transaction type',
    ),
  category: z.string().min(1, 'Please select a category'),
  date: z.string().min(1, 'Please select a date'),
})

function AddTransaction({ onAddTransaction }) {
  const [message, setMessage] = useState('')
  const [messageIsError, setMessageIsError] = useState(false)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(transactionSchema),
    defaultValues: {
      title: '',
      amount: '',
      type: '',
      category: '',
      date: '',
    },
  })

  async function saveTransaction(transaction) {
    setMessage('')
    setMessageIsError(false)
    try {
      await onAddTransaction(transaction)
      setMessage('Transaction added successfully!')
      reset()
    } catch (error) {
      setMessageIsError(true)
      setMessage(
        error.response?.data?.message || 'Could not save this transaction.',
      )
    }
  }

  return (
    <>
      <h1>Add Transaction</h1>
      <form
        className="transaction-form"
        onSubmit={handleSubmit(saveTransaction)}
        noValidate
      >
        <label htmlFor="title">Transaction Title</label>
        <input id="title" type="text" {...register('title')} />
        {errors.title && <p className="form-error">{errors.title.message}</p>}

        <label htmlFor="amount">Amount</label>
        <input id="amount" type="number" step="any" {...register('amount')} />
        {errors.amount && <p className="form-error">{errors.amount.message}</p>}

        <label htmlFor="type">Transaction Type</label>
        <select id="type" {...register('type')}>
          <option value="">Select type</option>
          <option value="Income">Income</option>
          <option value="Expense">Expense</option>
        </select>
        {errors.type && <p className="form-error">{errors.type.message}</p>}

        <label htmlFor="category">Category</label>
        <select id="category" {...register('category')}>
          <option value="">Select category</option>
          <option value="Food">Food</option>
          <option value="Transport">Transport</option>
          <option value="Education">Education</option>
          <option value="Health">Health</option>
          <option value="Shopping">Shopping</option>
          <option value="Other">Other</option>
          <option value="Income">Income</option>
          <option value="Salary">Salary</option>
          <option value="Freelance">Freelance</option>
          <option value="Business">Business</option>
        </select>
        {errors.category && (
          <p className="form-error">{errors.category.message}</p>
        )}

        <label htmlFor="date">Date</label>
        <input id="date" type="date" {...register('date')} />
        {errors.date && <p className="form-error">{errors.date.message}</p>}

        <button type="submit">Add Transaction</button>
      </form>
      {message && (
        <p className={messageIsError ? 'form-error' : 'success-message'} role="status">
          {message}
        </p>
      )}
    </>
  )
}

export default AddTransaction
