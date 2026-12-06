import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import api from '../api/axios.js'

function AuthPage({ isRegister, onAuthenticated }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()

  async function submit(event) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      const { data } = await api.post(
        isRegister ? '/api/auth/register' : '/api/auth/login',
        isRegister ? { name, email, password } : { email, password },
      )
      onAuthenticated(data)
      navigate(location.state?.from?.pathname || '/tasks', { replace: true })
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
      <h1>{isRegister ? 'Create your account' : 'Sign in to manage tasks'}</h1>
      <form className="task-form" onSubmit={submit}>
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
        <input
          id="auth-password"
          type="password"
          autoComplete={isRegister ? 'new-password' : 'current-password'}
          minLength={8}
          maxLength={72}
          onChange={(event) => setPassword(event.target.value)}
          required
          value={password}
        />

        {error && <p className="form-error" role="alert">{error}</p>}
        <button disabled={isSubmitting} type="submit">
          {isSubmitting ? 'Please wait...' : isRegister ? 'Create account' : 'Sign in'}
        </button>
      </form>
      <p>
        {isRegister ? 'Already have an account? ' : 'New to task management? '}
        <Link to={isRegister ? '/login' : '/register'}>
          {isRegister ? 'Sign in' : 'Create an account'}
        </Link>
      </p>
    </section>
  )
}

export default AuthPage
