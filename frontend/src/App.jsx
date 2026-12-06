import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import api from './api/axios.js'
import Navbar from './components/Navbar.jsx'
import Sidebar from './components/Sidebar.jsx'
import AuthPage from './pages/AuthPage.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Transactions from './pages/Transactions.jsx'
import AddTransaction from './pages/AddTransaction.jsx'
import Budgets from './pages/Budgets.jsx'
import Analytics from './pages/Analytics.jsx'
import {
  TaskDetailsPage,
  TaskEditorPage,
  TaskListPage,
} from './pages/Tasks.jsx'
import './App.css'

function ProtectedRoute({ authLoading, user, children }) {
  const location = useLocation()
  if (authLoading) return <p role="status">Checking your session...</p>
  return user ? children : <Navigate to="/login" state={{ from: location }} replace />
}

function App() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(() =>
    Boolean(window.localStorage.getItem('spendwiseToken')),
  )
  const [transactions, setTransactions] = useState([])
  const [transactionsLoading, setTransactionsLoading] = useState(true)
  const [transactionsError, setTransactionsError] = useState('')

  useEffect(() => {
    const token = window.localStorage.getItem('spendwiseToken')
    if (!token) {
      return undefined
    }

    let active = true
    api
      .get('/api/auth/me')
      .then(({ data }) => {
        if (active) setUser(data.user)
      })
      .catch(() => {
        window.localStorage.removeItem('spendwiseToken')
      })
      .finally(() => {
        if (active) setAuthLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true

    api
      .get('/api/transactions')
      .then(({ data }) => {
        if (active) setTransactions(data)
      })
      .catch((error) => {
        if (active) {
          setTransactionsError(
            error.response?.data?.message || 'Could not load transactions.',
          )
        }
      })
      .finally(() => {
        if (active) setTransactionsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  async function addTransaction(transaction) {
    const { data } = await api.post('/api/transactions', transaction)
    setTransactions((current) => [data, ...current])
    setTransactionsError('')
    return data
  }

  async function updateTransaction(id, changes) {
    const { data } = await api.put(`/api/transactions/${id}`, changes)
    setTransactions((current) =>
      current.map((transaction) => (transaction.id === id ? data : transaction)),
    )
    setTransactionsError('')
    return data
  }

  async function deleteTransaction(id) {
    await api.delete(`/api/transactions/${id}`)
    setTransactions((current) =>
      current.filter((transaction) => transaction.id !== id),
    )
    setTransactionsError('')
  }

  function authenticate(data) {
    window.localStorage.setItem('spendwiseToken', data.token)
    setUser(data.user)
  }

  function signOut() {
    window.localStorage.removeItem('spendwiseToken')
    setUser(null)
  }

  const incomeCount = transactions.filter(
    (transaction) => transaction.type === 'Income',
  ).length

  return (
    <div className="app">
      <Navbar
        onMenuClick={() => setMenuOpen(!menuOpen)}
        onSignOut={signOut}
        user={user}
      />
      <div className="app-body">
        <Sidebar
          isOpen={menuOpen}
          onSelect={() => setMenuOpen(false)}
        />
        <main className="dashboard">
          <Routes>
            <Route
              path="/login"
              element={
                user ? (
                  <Navigate to="/tasks" replace />
                ) : (
                  <AuthPage isRegister={false} onAuthenticated={authenticate} />
                )
              }
            />
            <Route
              path="/register"
              element={
                user ? (
                  <Navigate to="/tasks" replace />
                ) : (
                  <AuthPage isRegister onAuthenticated={authenticate} />
                )
              }
            />
            <Route
              path="/tasks"
              element={
                <ProtectedRoute authLoading={authLoading} user={user}>
                  <TaskListPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/tasks/new"
              element={
                <ProtectedRoute authLoading={authLoading} user={user}>
                  <TaskEditorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/tasks/:taskId/edit"
              element={
                <ProtectedRoute authLoading={authLoading} user={user}>
                  <TaskEditorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/tasks/:taskId"
              element={
                <ProtectedRoute authLoading={authLoading} user={user}>
                  <TaskDetailsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/"
              element={
                <Dashboard
                  incomeCount={incomeCount}
                  onAddIncome={addTransaction}
                />
              }
            />
            <Route
              path="/transactions"
              element={
                <Transactions
                  transactions={transactions}
                  isLoading={transactionsLoading}
                  error={transactionsError}
                  onUpdateTransaction={updateTransaction}
                  onDeleteTransaction={deleteTransaction}
                />
              }
            />
            <Route
              path="/add-transaction"
              element={
                <AddTransaction onAddTransaction={addTransaction} />
              }
            />
            <Route path="/budgets" element={<Budgets />} />
            <Route
              path="/analytics"
              element={<Analytics transactions={transactions} />}
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
      <footer className="footer">
        SpendWise – Smart Expense Management - 2026
      </footer>
    </div>
  )
}

export default App