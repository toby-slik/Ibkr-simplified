import { useNavigate } from "react-router-dom";
import { formatMoney, formatPercent, signClass } from "../format.js";

export default function HoldingsTable({ positions, totalBaseValue }) {
  const navigate = useNavigate();
  const sorted = [...positions].sort((a, b) => b.baseMarketValue - a.baseMarketValue);

  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Symbol</th>
            <th>Shares</th>
            <th>Price</th>
            <th>Market Value</th>
            <th>Weight</th>
            <th>Unrealized P&amp;L</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((p) => (
            <tr key={p.conid} className="row-link" onClick={() => navigate(`/stock/${p.conid}`)}>
              <td>
                <strong>{p.symbol}</strong>
              </td>
              <td>{p.position}</td>
              <td>{formatMoney(p.marketPrice, p.currency)}</td>
              <td>{formatMoney(p.marketValue, p.currency)}</td>
              <td>{totalBaseValue ? formatPercent(p.baseMarketValue / totalBaseValue, 1) : "—"}</td>
              <td className={signClass(p.unrealizedPnl)}>
                {formatMoney(p.unrealizedPnl, p.currency)} ({formatPercent(p.unrealizedPnlPercent, 1)})
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
