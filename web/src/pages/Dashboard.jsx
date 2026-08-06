import { useEffect, useState } from "react";
import { getPositions, getAllocation, getPerformance } from "../api.js";
import { formatMoney, formatPercent, signClass } from "../format.js";
import AllocationPie from "../components/AllocationPie.jsx";
import InvestedPie from "../components/InvestedPie.jsx";
import PerformanceChart from "../components/PerformanceChart.jsx";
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
  const totalInvested = positions.reduce((sum, p) => sum + p.avgCost * p.position, 0);

  const dayChangePercent = performance?.dayChangePercent;
  const ytdReturnPercent = performance?.ytdReturnPercent;
  const past12MonthsReturnPercent = performance?.past12MonthsReturnPercent;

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
          <div className="stat-label">This Year (YTD)</div>
          <div className={`stat-value ${signClass(ytdReturnPercent)}`}>
            {ytdReturnPercent != null ? formatPercent(ytdReturnPercent, 2) : "—"}
          </div>
        </div>
        <div>
          <div className="stat-label">Past 12 Months</div>
          <div className={`stat-value ${signClass(past12MonthsReturnPercent)}`}>
            {past12MonthsReturnPercent != null ? formatPercent(past12MonthsReturnPercent, 2) : "—"}
          </div>
        </div>
        <div>
          <div className="stat-label">Total Invested (Cost Basis)</div>
          <div className="stat-value">{formatMoney(totalInvested)}</div>
        </div>
        <div>
          <div className="stat-label">Total Unrealized P&amp;L</div>
          <div className={`stat-value ${signClass(totalPnl)}`}>{formatMoney(totalPnl)}</div>
        </div>
      </div>

      <div className="card">
        <h2>Portfolio Performance</h2>
        <PerformanceChart navSeries={performance?.navSeries} currency={performance?.baseCurrency} />
        <p className="stat-label" style={{ marginTop: 8 }}>
          IBKR's performance history only goes back up to 1 year, so this reflects that window
          (or since your account was funded, if more recent) rather than true since-inception
          performance.
        </p>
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
        <h2>Amount Invested by Stock</h2>
        <InvestedPie positions={positions} />
      </div>

      <div className="card">
        <h2>Holdings</h2>
        <HoldingsTable positions={positions} totalValue={totalValue} />
      </div>
    </div>
  );
}
