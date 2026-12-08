import { Link } from 'react-router-dom'

export default function AccessDenied() {
  return (
    <section className="access-denied">
      <h1>Access denied</h1>
      <p>Your account does not have permission to view this page.</p>
      <Link to="/dashboard">Return to your dashboard</Link>
    </section>
  )
}
