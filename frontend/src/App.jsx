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
import HomePage from './pages/HomePage.jsx'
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
  const [authLoading, setAuthLoading] = useState(true)
  const [authError, setAuthError] = useState('')
  const [transactions, setTransactions] = useState([])
  const [transactionsRequestLoading, setTransactionsRequestLoading] = useState(true)
  const [transactionsError, setTransactionsError] = useState('')
  const location = useLocation()

  useEffect(() => {
    let active = true
    api
      .get('/api/auth/me')
      .then(({ data }) => {
        if (active) {
          setTransactionsRequestLoading(true)
          setUser(data.user)
        }
      })
      .catch((error) => {
        if (active && error.response?.status !== 401) {
          setAuthError(
            error.response?.data?.message || 'Could not verify your session.',
          )
        }
      })
      .finally(() => {
        if (active) setAuthLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (authLoading || !user) return undefined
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
        if (active) setTransactionsRequestLoading(false)
      })

    return () => {
      active = false
    }
  }, [authLoading, user])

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

  function authenticate(authenticatedUser) {
    setAuthError('')
    setTransactions([])
    setTransactionsError('')
    setTransactionsRequestLoading(true)
    setUser(authenticatedUser)
  }

  function signOut() {
    setUser(null)
    setTransactions([])
    setTransactionsError('')
    setTransactionsRequestLoading(false)
  }

  const isAuthPage = ['/login', '/register'].includes(location.pathname)
  const showSidebar = Boolean(user) && !isAuthPage && !authLoading
  const incomeCount = transactions.filter(
    (transaction) => transaction.type === 'Income',
  ).length
  const transactionsLoading = Boolean(user) && transactionsRequestLoading

  return (
    <div className="app">
      <Navbar
        onMenuClick={() => setMenuOpen(!menuOpen)}
        onSignOut={signOut}
        user={user}
        authLoading={authLoading}
      />
      <div className="app-body">
        {showSidebar && (
          <Sidebar
            isOpen={menuOpen}
            onSelect={() => setMenuOpen(false)}
          />
        )}
        <main className={showSidebar ? 'dashboard' : 'public-main'}>
          {authError && <p className="form-error" role="alert">{authError}</p>}
          <Routes>
            <Route
              path="/"
              element={
                authLoading ? (
                  <p role="status">Checking your session...</p>
                ) : user ? (
                  <Navigate to="/dashboard" replace />
                ) : (
                  <HomePage />
                )
              }
            />
            <Route
              path="/login"
              element={
                authLoading ? (
                  <p role="status">Checking your session...</p>
                ) : user ? (
                  <Navigate to="/dashboard" replace />
                ) : (
                  <AuthPage isRegister={false} onAuthenticated={authenticate} />
                )
              }
            />
            <Route
              path="/register"
              element={
                authLoading ? (
                  <p role="status">Checking your session...</p>
                ) : user ? (
                  <Navigate to="/dashboard" replace />
                ) : (
                  <AuthPage isRegister onAuthenticated={authenticate} />
                )
              }
            />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute authLoading={authLoading} user={user}>
                  <Dashboard
                    incomeCount={incomeCount}
                    onAddIncome={addTransaction}
                  />
                </ProtectedRoute>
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
              path="/transactions"
              element={
                <ProtectedRoute authLoading={authLoading} user={user}>
                  <Transactions
                    transactions={transactions}
                    isLoading={transactionsLoading}
                    error={transactionsError}
                    onUpdateTransaction={updateTransaction}
                    onDeleteTransaction={deleteTransaction}
                  />
                </ProtectedRoute>
              }
            />
            <Route
              path="/add-transaction"
              element={
                <ProtectedRoute authLoading={authLoading} user={user}>
                  <AddTransaction onAddTransaction={addTransaction} />
                </ProtectedRoute>
              }
            />
            <Route
              path="/budgets"
              element={
                <ProtectedRoute authLoading={authLoading} user={user}>
                  <Budgets />
                </ProtectedRoute>
              }
            />
            <Route
              path="/analytics"
              element={
                <ProtectedRoute authLoading={authLoading} user={user}>
                  <Analytics transactions={transactions} />
                </ProtectedRoute>
              }
            />
            <Route
              path="*"
              element={<Navigate to={user ? '/dashboard' : '/'} replace />}
            />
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