function SummaryCard({ title, amount, color }) {
  return (
    <div className="summary-item">
      <p className="summary-title">{title}</p>
      <p className="summary-amount" style={{ color }}>{amount}</p>
    </div>
  )
}

export default SummaryCard
