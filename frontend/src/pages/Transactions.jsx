import TransactionList from '../components/TransactionList.jsx'

function Transactions({
  transactions,
  isLoading,
  error,
  onUpdateTransaction,
  onDeleteTransaction,
}) {
  return (
    <>
      <h1>Transactions</h1>
      {isLoading ? (
        <p role="status">Loading transactions...</p>
      ) : error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : (
        <TransactionList
          transactions={transactions}
          onUpdate={onUpdateTransaction}
          onDelete={onDeleteTransaction}
        />
      )}
    </>
  )
}

export default Transactions
