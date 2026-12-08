import { useCallback, useEffect, useRef, useState } from 'react'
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
import AdminDashboard from './pages/AdminDashboard.jsx'
import AccessDenied from './pages/AccessDenied.jsx'
import AiChat from './pages/AiChat.jsx'
import WorkspaceActivity from './pages/WorkspaceActivity.jsx'
import { getSocket } from './api/socket.js'
import {
  TaskDetailsPage,
  TaskEditorPage,
  TaskListPage,
} from './pages/Tasks.jsx'
import './App.css'

function ProtectedRoute({ authLoading, user, allowedRoles, children }) {
  const location = useLocation()
  if (authLoading) return <p role="status">Checking your session...</p>
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/access-denied" replace />
  }
  return children
}

function App() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authError, setAuthError] = useState('')
  const [transactions, setTransactions] = useState([])
  const [transactionsRequestLoading, setTransactionsRequestLoading] = useState(true)
  const [transactionsError, setTransactionsError] = useState('')
  const [workspaces, setWorkspaces] = useState([])
  const [unreadCounts, setUnreadCounts] = useState({})
  const [workspaceError, setWorkspaceError] = useState('')
  const workspacesRef = useRef([])
  const socketRef = useRef(null)
  const location = useLocation()

  const syncWorkspaces = useCallback((items) => {
    const previousIds = new Set(workspacesRef.current.map((item) => item.id))
    const nextIds = new Set(items.map((item) => item.id))
    const socket = socketRef.current
    if (socket?.connected) {
      workspacesRef.current
        .filter((item) => !nextIds.has(item.id))
        .forEach((item) => socket.emit('workspace:leave', { workspaceId: item.id }))
      items
        .filter((item) => !previousIds.has(item.id))
        .forEach((item) => socket.emit('workspace:join', { workspaceId: item.id }))
    }

    workspacesRef.current = items
    setWorkspaces(items)
    setUnreadCounts(Object.fromEntries(
      items.map((item) => [
        item.id,
        item.unreadCount,
      ]),
    ))
  }, [])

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

  useEffect(() => {
    if (authLoading || !user) {
      workspacesRef.current = []
      socketRef.current = null
      return undefined
    }

    let active = true
    const socket = getSocket()
    socketRef.current = socket
    const joinWorkspaces = () => {
      workspacesRef.current.forEach((workspace) => {
        socket.emit('workspace:join', { workspaceId: workspace.id })
      })
    }
    const updateUnreadCount = ({ workspaceId, unreadCount }) => {
      if (!workspacesRef.current.some((workspace) => workspace.id === workspaceId)) return
      setUnreadCounts((current) => ({ ...current, [workspaceId]: unreadCount }))
    }
    const onMembershipRemoved = ({ workspaceId }) => {
      if (!workspacesRef.current.some((workspace) => workspace.id === workspaceId)) return
      api.get('/api/workspaces')
        .then(({ data }) => syncWorkspaces(data.workspaces))
        .catch((error) => {
          setWorkspaceError(
            error.response?.data?.message || 'Could not refresh workspace membership.',
          )
        })
    }

    socket.on('connect', joinWorkspaces)
    socket.on('workspace:unread', updateUnreadCount)
    socket.on('workspace:membership_removed', onMembershipRemoved)
    api.get('/api/workspaces')
      .then(({ data }) => {
        if (!active) return
        setWorkspaceError('')
        syncWorkspaces(data.workspaces)
        socket.connect()
      })
      .catch((error) => {
        if (active) {
          setWorkspaceError(
            error.response?.data?.message || 'Could not load workspace notifications.',
          )
        }
      })

    return () => {
      active = false
      socket.off('connect', joinWorkspaces)
      socket.off('workspace:unread', updateUnreadCount)
      socket.off('workspace:membership_removed', onMembershipRemoved)
      socket.disconnect()
      socketRef.current = null
    }
  }, [authLoading, user, syncWorkspaces])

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
    syncWorkspaces([])
    setUnreadCounts({})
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
            user={user}
            unreadCount={Object.values(unreadCounts).reduce((total, count) => total + count, 0)}
          />
        )}
        <main className={showSidebar ? 'dashboard' : 'public-main'}>
          {authError && <p className="form-error" role="alert">{authError}</p>}
          {workspaceError && <p className="form-error" role="alert">{workspaceError}</p>}
          <Routes>
            <Route path="/access-denied" element={<AccessDenied />} />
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
              path="/admin"
              element={
                <ProtectedRoute
                  authLoading={authLoading}
                  user={user}
                  allowedRoles={['admin']}
                >
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/users/:userId"
              element={
                <ProtectedRoute
                  authLoading={authLoading}
                  user={user}
                  allowedRoles={['admin']}
                >
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ai-chat"
              element={
                <ProtectedRoute authLoading={authLoading} user={user}>
                  <AiChat />
                </ProtectedRoute>
              }
            />
            <Route
              path="/workspace"
              element={
                <ProtectedRoute authLoading={authLoading} user={user}>
                  <WorkspaceActivity
                    user={user}
                    workspaces={workspaces}
                    onWorkspacesChange={syncWorkspaces}
                    unreadCounts={unreadCounts}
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