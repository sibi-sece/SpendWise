import { useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import Navbar from './components/Navbar.jsx'
import Sidebar from './components/Sidebar.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Transactions from './pages/Transactions.jsx'
import AddTransaction from './pages/AddTransaction.jsx'
import Budgets from './pages/Budgets.jsx'
import Analytics from './pages/Analytics.jsx'
import './App.css'

const startingTransactions = [
  {
    title: 'Grocery Shopping',
    amount: 1200,
    type: 'Expense',
    category: 'Food',
    date: '2026-11-28',
  },
  {
    title: 'Freelance Work',
    amount: 5000,
    type: 'Income',
    category: 'Income',
    date: '2026-11-28',
  },
  {
    title: 'Bus Ticket',
    amount: 100,
    type: 'Expense',
    category: 'Transport',
    date: '2026-11-28',
  },
  {
    title: 'College Fees',
    amount: 2000,
    type: 'Expense',
    category: 'Education',
    date: '2026-11-28',
  },
]

function App() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [incomeCount, setIncomeCount] = useState(0)
  const [transactions, setTransactions] = useState(startingTransactions)

  useEffect(() => {
    console.log('SpendWise Dashboard Loaded')
  }, [])

  function addIncome() {
    setIncomeCount(incomeCount + 1)
  }

  function addTransaction(transaction) {
    setTransactions([transaction, ...transactions])
  }

  return (
    <div className="app">
      <Navbar onMenuClick={() => setMenuOpen(!menuOpen)} />
      <div className="app-body">
        <Sidebar
          isOpen={menuOpen}
          onSelect={() => setMenuOpen(false)}
        />
        <main className="dashboard">
          <Routes>
            <Route
              path="/"
              element={
                <Dashboard
                  incomeCount={incomeCount}
                  onAddIncome={addIncome}
                />
              }
            />
            <Route
              path="/transactions"
              element={<Transactions transactions={transactions} />}
            />
            <Route
              path="/add-transaction"
              element={<AddTransaction onAddTransaction={addTransaction} />}
            />
            <Route path="/budgets" element={<Budgets />} />
            <Route
              path="/analytics"
              element={<Analytics transactions={transactions} />}
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
      <footer className="footer">
        SpendWise – Smart Expense Management - 2026
      </footer>
    </div>
  )
}

export default App
