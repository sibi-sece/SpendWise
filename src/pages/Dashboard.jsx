import { useEffect, useState } from 'react'
import api from '../api/axios.js'

function Dashboard({ incomeCount, onAddIncome }) {
  const [incomeSource, setIncomeSource] = useState('')
  const [incomeAmount, setIncomeAmount] = useState('')
  const [incomeCategory, setIncomeCategory] = useState('Salary')
  const [message, setMessage] = useState('')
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

  function addIncome(event) {
    event.preventDefault()
    onAddIncome()
    setIncomeSource('')
    setIncomeAmount('')
    setIncomeCategory('Salary')
    setMessage('Income added successfully.')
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

      {message && <p className="success-message">{message}</p>}
    </>
  )
}

export default Dashboard
