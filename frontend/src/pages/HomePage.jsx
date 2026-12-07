import { Link } from 'react-router-dom'

function HomePage() {
  return (
    <section className="home-page">
      <div className="home-card">
        <p className="home-eyebrow">SpendWise</p>
        <h1>Make every expense count.</h1>
        <p>
          Track transactions, organize tasks, and keep your finances in view
          with one simple workspace.
        </p>
        <div className="home-actions">
          <Link className="home-primary" to="/register">Get started</Link>
          <Link className="home-secondary" to="/login">Login</Link>
        </div>
      </div>
    </section>
  )
}

export default HomePage
