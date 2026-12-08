import { NavLink } from 'react-router-dom'

const menuItems = [
  { name: 'Transactions', path: '/transactions' },
  { name: 'Add Transaction', path: '/add-transaction' },
  { name: 'Tasks', path: '/tasks' },
  { name: 'AI Chat', path: '/ai-chat' },
  { name: 'Workspace Activity', path: '/workspace' },
  { name: 'Budgets', path: '/budgets' },
  { name: 'Analytics', path: '/analytics' },
]

function Sidebar({ isOpen, onSelect, user, unreadCount = 0 }) {
  const dashboardItem = user?.role === 'admin'
    ? { name: 'Admin Dashboard', path: '/admin' }
    : { name: 'Member Dashboard', path: '/dashboard' }
  const visibleItems = [dashboardItem, ...menuItems]

  return (
    <aside className={`sidebar ${isOpen ? 'sidebar-open' : ''}`}>
      <p className="sidebar-title">Menu</p>
      <nav aria-label="Main navigation">
        {visibleItems.map((item) => (
          <NavLink
            className={({ isActive }) =>
              isActive ? 'nav-item nav-item-active' : 'nav-item'
            }
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            onClick={onSelect}
          >
            {item.name}
            {item.path === '/workspace' && unreadCount > 0 && (
              <span className="sidebar-badge" aria-label={`${unreadCount} unread messages`}>
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </NavLink>
        ))}
      </nav>
    </aside>
  )
}

export default Sidebar
