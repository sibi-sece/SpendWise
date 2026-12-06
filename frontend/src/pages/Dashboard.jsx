import { useEffect, useState } from 'react'
import api from '../api/axios.js'

function Dashboard({ incomeCount, onAddIncome }) {
  const [incomeSource, setIncomeSource] = useState('')
  const [incomeAmount, setIncomeAmount] = useState('')
  const [incomeCategory, setIncomeCategory] = useState('Salary')
  const [message, setMessage] = useState('')
  const [messageIsError, setMessageIsError] = useState(false)
  const [backendStatus, setBackendStatus] = useState('Checking backend...')

  useEffect(() => {
    async function checkBackend() {
      try {
        const response = await api.get('/api/status')
        setBackendStatus(
          response.data.success ? 'Backend Connected' : 'Backend Disconnected',
        )
      } catch {
        setBackendStatus('Backend Disconnected')
      }
    }

    checkBackend()
  }, [])

  async function addIncome(event) {
    event.preventDefault()
    setMessage('')
    setMessageIsError(false)
    const now = new Date()
    const date = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-')

    try {
      await onAddIncome({
        title: incomeSource.trim(),
        amount: Number(incomeAmount),
        type: 'Income',
        category: incomeCategory,
        date,
      })
      setIncomeSource('')
      setIncomeAmount('')
      setIncomeCategory('Salary')
      setMessage('Income added successfully.')
    } catch (error) {
      setMessageIsError(true)
      setMessage(
        error.response?.data?.message || 'Could not save this income.',
      )
    }
  }

  return (
    <>
      <h1>Dashboard</h1>
      <p>Income count: {incomeCount}</p>
      <p className="backend-status">{backendStatus}</p>

      <form className="income-form" onSubmit={addIncome}>
        <label htmlFor="income-source">Income source</label>
        <input
          id="income-source"
          type="text"
          placeholder="Enter income source"
          value={incomeSource}
          onChange={(event) => setIncomeSource(event.target.value)}
          required
        />

        <label htmlFor="income-amount">Amount</label>
        <input
          id="income-amount"
          type="number"
          min="1"
          placeholder="Enter amount"
          value={incomeAmount}
          onChange={(event) => setIncomeAmount(event.target.value)}
          required
        />

        <label htmlFor="income-category">Category</label>
        <select
          id="income-category"
          value={incomeCategory}
          onChange={(event) => setIncomeCategory(event.target.value)}
        >
          <option>Salary</option>
          <option>Freelance</option>
          <option>Business</option>
          <option>Other</option>
        </select>

        <button type="submit">Add Income</button>
      </form>

      {message && (
        <p className={messageIsError ? 'form-error' : 'success-message'} role="status">
          {message}
        </p>
      )}
    </>
  )
}

export default Dashboard
