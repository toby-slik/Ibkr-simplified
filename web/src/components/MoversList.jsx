import { Link } from "react-router-dom";
import { formatPercent } from "../format.js";

export default function MoversList({ title, positions }) {
  return (
    <div>
      <h2>{title}</h2>
      <ul className="mover-list">
        {positions.length === 0 && <li className="stat-label">No data</li>}
        {positions.map((p) => (
          <li key={p.conid}>
            <Link to={`/stock/${p.conid}`} className="mover-row">
              <span>{p.symbol}</span>
              <span className={`pill ${p.unrealizedPnlPercent >= 0 ? "positive" : "negative"}`}>
                {formatPercent(p.unrealizedPnlPercent, 1)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
