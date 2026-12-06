function Navbar({ onMenuClick, user, onSignOut }) {
  return (
    <header className="navbar">
      <div className="brand">
        <span>SpendWise</span>
      </div>
      <div className="navbar-right">
        {user ? (
          <>
            <p className="welcome-message">Welcome back,</p>
            <span className="profile-name">{user.name}</span>
            <button type="button" onClick={onSignOut}>Sign out</button>
          </>
        ) : (
          <span className="profile-name">Manage your tasks</span>
        )}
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
