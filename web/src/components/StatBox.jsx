export default function StatBox({ label, value, help, valueClass = "" }) {
  return (
    <div className="stat-box">
      <div className="stat-label">
        {label}
        {help && (
          <span className="info-dot" title={help}>
            ?
          </span>
        )}
      </div>
      <div className={`stat-value ${valueClass}`} style={{ fontSize: 18 }}>
        {value}
      </div>
    </div>
  );
}
