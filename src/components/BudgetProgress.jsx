function BudgetProgress() {
  return (
    <section className="budget-section">
      <div className="section-heading">
        <h2>Budget Progress</h2>
        <span className="progress-label">83.3%</span>
      </div>

      <div
        className="progress-track"
        role="progressbar"
        aria-label="Monthly budget used"
        aria-valuenow="83.3"
        aria-valuemin="0"
        aria-valuemax="100"
      >
        <div className="progress-fill" />
      </div>

      <div className="budget-details">
        <p><span>Monthly Budget</span><strong>₹15,000</strong></p>
        <p><span>Amount Spent</span><strong>₹12,500</strong></p>
        <p><span>Remaining Budget</span><strong>₹2,500</strong></p>
      </div>
    </section>
  )
}

export default BudgetProgress
