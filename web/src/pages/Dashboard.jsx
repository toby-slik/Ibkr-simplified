import { useEffect, useState } from "react";
import { getPositions, getAllocation, getPerformance } from "../api.js";
import { formatMoney, formatPercent, signClass } from "../format.js";
import AllocationPie from "../components/AllocationPie.jsx";
import HoldingsTable from "../components/HoldingsTable.jsx";
import MoversList from "../components/MoversList.jsx";

export default function Dashboard() {
  const [positions, setPositions] = useState(null);
  const [allocation, setAllocation] = useState(null);
  const [performance, setPerformance] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([getPositions(), getAllocation(), getPerformance()])
      .then(([pos, alloc, perf]) => {
        setPositions(pos);
        setAllocation(alloc);
        setPerformance(perf);
      })
      .catch((err) => setError(err.message));
  }, []);

  if (error) return <div className="error-msg">{error}</div>;
  if (!positions) return <div className="loading">Loading your portfolio…</div>;

  const totalValue = positions.reduce((sum, p) => sum + p.marketValue, 0);
  const totalPnl = positions.reduce((sum, p) => sum + p.unrealizedPnl, 0);

  const dayChangePercent = performance?.dayChangePercent;

  const sortedByPnlPercent = [...positions].sort(
    (a, b) => b.unrealizedPnlPercent - a.unrealizedPnlPercent
  );
  const winners = sortedByPnlPercent.slice(0, 5);
  const losers = sortedByPnlPercent
    .slice(-5)
    .reverse()
    .filter((p) => p.unrealizedPnlPercent < 0);

  return (
    <div>
      <div className="card summary-grid">
        <div>
          <div className="stat-label">Total Value</div>
          <div className="stat-value">{formatMoney(totalValue)}</div>
        </div>
        <div>
          <div className="stat-label">Today</div>
          <div className={`stat-value ${signClass(dayChangePercent)}`}>
            {dayChangePercent != null ? formatPercent(dayChangePercent, 2) : "—"}
          </div>
        </div>
        <div>
          <div className="stat-label">Total Unrealized P&amp;L</div>
          <div className={`stat-value ${signClass(totalPnl)}`}>{formatMoney(totalPnl)}</div>
        </div>
      </div>

      <div className="card movers-grid">
        <MoversList title="Top Winners" positions={winners} />
        <MoversList title="Top Losers" positions={losers} />
      </div>

      <div className="card">
        <h2>Allocation</h2>
        <AllocationPie allocation={allocation?.allocations || allocation} />
      </div>

      <div className="card">
        <h2>Holdings</h2>
        <HoldingsTable positions={positions} totalValue={totalValue} />
      </div>
    </div>
  );
}
