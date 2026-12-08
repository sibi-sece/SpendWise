import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import api from '../api/axios.js'

function formatRegistrationDate(value) {
  return value ? new Date(value).toLocaleString() : 'Not available'
}

export default function AdminDashboard() {
  const { userId } = useParams()
  const [summary, setSummary] = useState(null)
  const [users, setUsers] = useState([])
  const [selectedUser, setSelectedUser] = useState(null)
  const [role, setRole] = useState('')
  const [loadedKey, setLoadedKey] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const isLoading = loadedKey !== (userId || 'list')

  useEffect(() => {
    let active = true
    const requests = userId
      ? [api.get(`/api/admin/users/${userId}`)]
      : [api.get('/api/admin/summary'), api.get('/api/admin/users')]

    Promise.all(requests)
      .then((responses) => {
        if (!active) return
        setError('')
        if (userId) {
          setSelectedUser(responses[0].data)
          setRole(responses[0].data.role)
        } else {
          setSummary(responses[0].data)
          setUsers(responses[1].data)
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.message || 'Could not load admin data.',
          )
        }
      })
      .finally(() => {
        if (active) setLoadedKey(userId || 'list')
      })

    return () => {
      active = false
    }
  }, [userId])

  async function saveRole(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    try {
      const { data } = await api.patch(`/api/admin/users/${userId}/role`, { role })
      setSelectedUser(data)
      setMessage('User role updated.')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update this role.')
    }
  }

  if (isLoading) return <p role="status">Loading admin data...</p>
  if (error && !selectedUser && userId) {
    return <p className="form-error" role="alert">{error}</p>
  }
  if (userId) {
    return (
      <section className="admin-section">
        <Link to="/admin">← Back to Admin Dashboard</Link>
        <h1>User details</h1>
        {error && <p className="form-error" role="alert">{error}</p>}
        {message && <p className="success-message" role="status">{message}</p>}
        {selectedUser && (
          <div className="admin-user-details">
            <p><strong>Name:</strong> {selectedUser.name}</p>
            <p><strong>Email:</strong> {selectedUser.email}</p>
            <p><strong>Role:</strong> {selectedUser.role}</p>
            <p><strong>Registered:</strong> {formatRegistrationDate(selectedUser.createdAt)}</p>
            <p><strong>Last updated:</strong> {formatRegistrationDate(selectedUser.updatedAt)}</p>
            <form className="admin-role-form" onSubmit={saveRole}>
              <label htmlFor="user-role">Change role</label>
              <select
                id="user-role"
                value={role}
                onChange={(event) => setRole(event.target.value)}
              >
                <option value="member">Member</option>
                <option value="admin">Administrator</option>
              </select>
              <button type="submit" disabled={role === selectedUser.role}>
                Save role
              </button>
            </form>
          </div>
        )}
      </section>
    )
  }

  return (
    <section className="admin-section">
      <h1>Admin Dashboard</h1>
      {error && <p className="form-error" role="alert">{error}</p>}
      {summary && (
        <div className="admin-stat-grid">
          <article><span>Total registered users</span><strong>{summary.totalUsers}</strong></article>
          <article><span>Members</span><strong>{summary.totalMembers}</strong></article>
          <article><span>Administrators</span><strong>{summary.totalAdministrators}</strong></article>
        </div>
      )}
      <h2>Registered users</h2>
      {users.length === 0 ? (
        <p>No registered users found.</p>
      ) : (
        <div className="admin-table-wrap">
          <table>
            <thead>
              <tr><th>Name</th><th>Email</th><th>Role</th><th>Registered</th><th>Details</th></tr>
            </thead>
            <tbody>
              {users.map((registeredUser) => (
                <tr key={registeredUser.id}>
                  <td>{registeredUser.name}</td>
                  <td>{registeredUser.email}</td>
                  <td>{registeredUser.role}</td>
                  <td>{formatRegistrationDate(registeredUser.createdAt)}</td>
                  <td><Link to={`/admin/users/${registeredUser.id}`}>View details</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
