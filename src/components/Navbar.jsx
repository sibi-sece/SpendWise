function Navbar({ onMenuClick }) {
  return (
    <header className="navbar">
      <div className="brand">
        <span>SpendWise</span>
      </div>
      <div className="navbar-right">
        <p className="welcome-message">Welcome back,</p>
        <span className="profile-name">Alex Johnson</span>
        <button
          className="menu-toggle"
          type="button"
          onClick={onMenuClick}
          aria-label="Toggle navigation menu"
        >
          Menu
        </button>
      </div>
    </header>
  )
}

export default Navbar
