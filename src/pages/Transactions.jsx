import TransactionList from '../components/TransactionList.jsx'

function Transactions({ transactions }) {
  return (
    <>
      <h1>Transactions</h1>
      <TransactionList transactions={transactions} />
    </>
  )
}

export default Transactions
