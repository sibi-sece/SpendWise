import { useState } from 'react'

function TransactionList({ transactions, onUpdate, onDelete }) {
  const [editingId, setEditingId] = useState('')
  const [editError, setEditError] = useState('')

  async function saveTransaction(event, id) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const changes = {
      title: formData.get('title').trim(),
      amount: Number(formData.get('amount')),
      type: formData.get('type'),
      category: formData.get('category'),
      date: formData.get('date'),
    }

    setEditError('')
    try {
      await onUpdate(id, changes)
      setEditingId('')
    } catch (error) {
      setEditError(
        error.response?.data?.message || 'Could not update this transaction.',
      )
    }
  }

  async function removeTransaction(id) {
    setEditError('')
    try {
      await onDelete(id)
    } catch (error) {
      setEditError(
        error.response?.data?.message || 'Could not delete this transaction.',
      )
    }
  }

  return (
    <section className="transactions-section">
      <div className="section-heading">
        <h2>Transactions</h2>
      </div>
      {editError && (
        <p className="form-error" role="alert">
          {editError}
        </p>
      )}
      {transactions.length === 0 ? (
        <p>No transactions yet.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Title</th>
                <th>Amount</th>
                <th>Type</th>
                <th>Category</th>
                <th>Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((transaction) =>
                editingId === transaction.id ? (
                  <tr key={transaction.id}>
                    <td colSpan="6">
                      <form
                        className="transaction-edit-form"
                        onSubmit={(event) => saveTransaction(event, transaction.id)}
                      >
                        <label>
                          Title
                          <input
                            name="title"
                            type="text"
                            maxLength="100"
                            defaultValue={transaction.title}
                            required
                          />
                        </label>
                        <label>
                          Amount
                          <input
                            name="amount"
                            type="number"
                            min="0.01"
                            step="any"
                            defaultValue={transaction.amount}
                            required
                          />
                        </label>
                        <label>
                          Type
                          <select name="type" defaultValue={transaction.type}>
                            <option>Income</option>
                            <option>Expense</option>
                          </select>
                        </label>
                        <label>
                          Category
                          <select
                            name="category"
                            defaultValue={transaction.category}
                          >
                            {[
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
                            ].map((category) => (
                              <option key={category}>{category}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Date
                          <input
                            name="date"
                            type="date"
                            defaultValue={transaction.date}
                            required
                          />
                        </label>
                        <button type="submit">Save</button>
                        <button
                          type="button"
                          onClick={() => setEditingId('')}
                        >
                          Cancel
                        </button>
                      </form>
                    </td>
                  </tr>
                ) : (
                  <tr key={transaction.id}>
                    <td>{transaction.title}</td>
                    <td>₹{transaction.amount}</td>
                    <td>{transaction.type}</td>
                    <td>{transaction.category}</td>
                    <td>{transaction.date}</td>
                    <td>
                      <div className="transaction-actions">
                        <button
                          type="button"
                          onClick={() => {
                            setEditError('')
                            setEditingId(transaction.id)
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => removeTransaction(transaction.id)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export default TransactionList
