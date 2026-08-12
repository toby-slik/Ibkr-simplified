import { useEffect, useState } from "react";
import { getPositions, getAllocation, getPerformance } from "../api.js";
import { formatMoney, formatPercent, signClass } from "../format.js";
import AllocationPie from "../components/AllocationPie.jsx";
import InvestedPie from "../components/InvestedPie.jsx";
import PerformanceChart from "../components/PerformanceChart.jsx";
import HoldingsTable from "../components/HoldingsTable.jsx";
import MoversList from "../components/MoversList.jsx";
import NewsList from "../components/NewsList.jsx";
import AiNewsSummary from "../components/AiNewsSummary.jsx";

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

  const baseCurrency = positions[0]?.baseCurrency || performance?.baseCurrency || "USD";
  const cashBalance = allocation?.assetClass?.long?.CASH ?? allocation?.ASSET_CLASS?.long_positions?.items?.find((i) => i.id === "CA")?.nav ?? 0;

  // Positions carry their own currency (e.g. USD); baseMarketValue/baseUnrealizedPnl
  // are already FX-converted to the account's base currency so these sums are
  // apples-to-apples with NAV (which also includes cash, added separately).
  const totalStockValue = positions.reduce((sum, p) => sum + p.baseMarketValue, 0);
  const totalValue = totalStockValue + cashBalance;
  const totalPnl = positions.reduce((sum, p) => sum + p.baseUnrealizedPnl, 0);
  const totalInvested = positions.reduce((sum, p) => sum + p.avgCost * p.position * p.fxRate, 0);

  const dayChangePercent = performance?.dayChangePercent;
  const dayChangeAmount = performance?.dayChangeAmount;
  const ytdReturnPercent = performance?.ytdReturnPercent;
  const ytdChangeAmount = performance?.ytdChangeAmount;
  const past12MonthsReturnPercent = performance?.past12MonthsReturnPercent;
  const past12MonthsChangeAmount = performance?.past12MonthsChangeAmount;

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
          <div className="stat-label">Total Value ({baseCurrency})</div>
          <div className="stat-value">{formatMoney(totalValue, baseCurrency)}</div>
        </div>
        <div>
          <div className="stat-label">Today</div>
          <div className={`stat-value ${signClass(dayChangePercent)}`}>
            {dayChangePercent != null ? formatPercent(dayChangePercent, 2) : "—"}
          </div>
          <div className={`stat-label ${signClass(dayChangeAmount)}`}>
            {dayChangeAmount != null ? formatMoney(dayChangeAmount, baseCurrency) : ""}
          </div>
        </div>
        <div>
          <div className="stat-label">This Year (YTD)</div>
          <div className={`stat-value ${signClass(ytdReturnPercent)}`}>
            {ytdReturnPercent != null ? formatPercent(ytdReturnPercent, 2) : "—"}
          </div>
          <div className={`stat-label ${signClass(ytdChangeAmount)}`}>
            {ytdChangeAmount != null ? formatMoney(ytdChangeAmount, baseCurrency) : ""}
          </div>
        </div>
        <div>
          <div className="stat-label">Past 12 Months</div>
          <div className={`stat-value ${signClass(past12MonthsReturnPercent)}`}>
            {past12MonthsReturnPercent != null ? formatPercent(past12MonthsReturnPercent, 2) : "—"}
          </div>
          <div className={`stat-label ${signClass(past12MonthsChangeAmount)}`}>
            {past12MonthsChangeAmount != null
              ? formatMoney(past12MonthsChangeAmount, baseCurrency)
              : ""}
          </div>
        </div>
        <div>
          <div className="stat-label">Total Invested (Cost Basis)</div>
          <div className="stat-value">{formatMoney(totalInvested, baseCurrency)}</div>
        </div>
        <div>
          <div className="stat-label">Total Unrealized P&amp;L</div>
          <div className={`stat-value ${signClass(totalPnl)}`}>
            {formatMoney(totalPnl, baseCurrency)}
          </div>
        </div>
        <div>
          <div className="stat-label">Cash</div>
          <div className="stat-value">{formatMoney(cashBalance, baseCurrency)}</div>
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
        <InvestedPie positions={positions} currency={baseCurrency} />
      </div>

      <div className="card">
        <h2>Holdings</h2>
        <HoldingsTable positions={positions} totalBaseValue={totalStockValue} />
      </div>

      <AiNewsSummary />

      <div className="card">
        <h2>Portfolio News</h2>
        <NewsList />
      </div>
    </div>
  );
}
