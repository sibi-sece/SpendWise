import { useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/axios.js'

function Navbar({ onMenuClick, user, onSignOut, authLoading }) {
  const [logoutError, setLogoutError] = useState('')

  async function signOut() {
    setLogoutError('')
    try {
      await api.post('/api/auth/logout')
      onSignOut()
    } catch (error) {
      setLogoutError(
        error.response?.data?.message || 'Could not sign out. Please try again.',
      )
    }
  }

  return (
    <header className="navbar">
      <Link className="brand" to="/">SpendWise</Link>
      <div className="navbar-right">
        {authLoading ? (
          <span role="status">Checking session...</span>
        ) : user ? (
          <>
            <p className="welcome-message">Welcome back,</p>
            <span className="profile-name">{user.name}</span>
            <button className="auth-nav-button" type="button" onClick={signOut}>
              Logout
            </button>
          </>
        ) : (
          <>
            <Link className="auth-nav-button" to="/login">Login</Link>
            <Link className="auth-nav-button auth-nav-primary" to="/register">
              Register
            </Link>
          </>
        )}
        {user && (
          <button
            className="menu-toggle"
            type="button"
            onClick={onMenuClick}
            aria-label="Toggle navigation menu"
          >
            Menu
          </button>
        )}
      </div>
      {logoutError && <p className="navbar-error" role="alert">{logoutError}</p>}
    </header>
  )
}

export default Navbar
