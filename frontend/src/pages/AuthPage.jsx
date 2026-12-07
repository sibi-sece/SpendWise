import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import api from '../api/axios.js'

function AuthPage({ isRegister, onAuthenticated }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (isRegister && password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    setIsSubmitting(true)
    try {
      const { data } = await api.post(
        isRegister ? '/api/auth/register' : '/api/auth/login',
        isRegister ? { name, email, password } : { email, password },
      )
      onAuthenticated(data.user)
      navigate(location.state?.from?.pathname || '/dashboard', { replace: true })
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          `Could not ${isRegister ? 'create your account' : 'sign in'}.`,
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="auth-page">
      <div className="auth-card">
        <Link className="auth-brand" to="/">SpendWise</Link>
        <h1>{isRegister ? 'Create your account' : 'Welcome back'}</h1>
        <p className="auth-intro">
          {isRegister
            ? 'Create an account to manage your spending and tasks.'
            : 'Sign in to continue to your SpendWise account.'}
        </p>
        <form className="auth-form" onSubmit={submit}>
        {isRegister && (
          <>
            <label htmlFor="auth-name">Name</label>
            <input
              id="auth-name"
              autoComplete="name"
              maxLength={100}
              onChange={(event) => setName(event.target.value)}
              required
              value={name}
            />
          </>
        )}

        <label htmlFor="auth-email">Email</label>
        <input
          id="auth-email"
          type="email"
          autoComplete="email"
          onChange={(event) => setEmail(event.target.value)}
          required
          value={email}
        />

        <label htmlFor="auth-password">Password</label>
        <div className="password-input-wrap">
          <input
            id="auth-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            minLength={8}
            maxLength={72}
            onChange={(event) => setPassword(event.target.value)}
            required
            value={password}
          />
          <button
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="password-toggle"
            onClick={() => setShowPassword((visible) => !visible)}
            type="button"
          >
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </div>

        {isRegister && (
          <>
            <label htmlFor="auth-confirm-password">Confirm password</label>
            <input
              id="auth-confirm-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
              value={confirmPassword}
            />
          </>
        )}

          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="auth-submit" disabled={isSubmitting} type="submit">
            {isSubmitting ? (
              <>
                <span className="auth-spinner" aria-hidden="true" />
                {isRegister ? 'Creating account...' : 'Signing in...'}
              </>
            ) : isRegister ? (
              'Create account'
            ) : (
              'Login'
            )}
          </button>
        </form>
        <p className="auth-switch">
          {isRegister ? 'Already have an account? ' : "Don't have an account? "}
          <Link to={isRegister ? '/login' : '/register'}>
            {isRegister ? 'Login' : 'Register'}
          </Link>
        </p>
        <Link className="auth-home-link" to="/">Return to home</Link>
      </div>
    </section>
  )
}

export default AuthPage
