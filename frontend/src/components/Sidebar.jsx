import { NavLink } from 'react-router-dom'

const menuItems = [
  { name: 'Dashboard', path: '/dashboard' },
  { name: 'Transactions', path: '/transactions' },
  { name: 'Add Transaction', path: '/add-transaction' },
  { name: 'Tasks', path: '/tasks' },
  { name: 'Budgets', path: '/budgets' },
  { name: 'Analytics', path: '/analytics' },
]

function Sidebar({ isOpen, onSelect }) {
  return (
    <aside className={`sidebar ${isOpen ? 'sidebar-open' : ''}`}>
      <p className="sidebar-title">Menu</p>
      <nav aria-label="Main navigation">
        {menuItems.map((item) => (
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
          </NavLink>
        ))}
      </nav>
    </aside>
  )
}

export default Sidebar
