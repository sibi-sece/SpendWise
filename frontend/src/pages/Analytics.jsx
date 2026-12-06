function Analytics({ transactions }) {
  const categories = ['Food', 'Transport', 'Education', 'Health', 'Shopping', 'Other']

  return (
    <>
      <h1>Analytics</h1>
      <h2>Expenses by Category</h2>
      <ul className="category-list">
        {categories.map((category) => {
          let total = 0

          transactions.forEach((transaction) => {
            if (
              transaction.type === 'Expense' &&
              transaction.category === category
            ) {
              total += Number(transaction.amount)
            }
          })

          return (
            <li key={category}>
              {category}: ₹{total}
            </li>
          )
        })}
      </ul>
    </>
  )
}

export default Analytics
