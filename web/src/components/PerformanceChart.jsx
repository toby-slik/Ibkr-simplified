import { useState } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ReferenceLine, ResponsiveContainer } from "recharts";
import { formatMoney, formatPercent, signClass } from "../format.js";

const VIEWS = [
  { key: "return", label: "Profit / Loss (%)" },
  { key: "value", label: "Account Value ($)" },
];

function CustomTooltip({ active, payload, label, currency }) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div
      style={{
        background: "white",
        border: "1px solid #e5e7eb",
        borderRadius: 8,
        padding: "8px 12px",
        fontSize: 13,
      }}
    >
      <div>{label}</div>
      {point.returnFraction != null && (
        <div className={signClass(point.returnFraction)}>
          Return: {formatPercent(point.returnFraction, 2)} ({formatMoney(point.returnDollar, currency)})
        </div>
      )}
      {point.nav != null && <div>Account value: {formatMoney(point.nav, currency)}</div>}
    </div>
  );
}

export default function PerformanceChart({ navSeries, currency }) {
  const [view, setView] = useState("return");

  if (!navSeries || navSeries.length === 0) {
    return <p className="stat-label">Performance history not available yet.</p>;
  }

  const points = navSeries.map((p) => {
    const returnFraction = p.returnPercent ?? null;
    // Back out the dollar gain implied by the cumulative return, relative to
    // that day's NAV — consistent with how the summary stats above compute
    // Today/YTD/Past-12-Months $ amounts (see server normalizePerformance).
    const returnDollar =
      p.nav != null && returnFraction != null ? p.nav - p.nav / (1 + returnFraction) : null;
    return {
      date: `${p.date.slice(4, 6)}/${p.date.slice(6, 8)}/${p.date.slice(0, 4)}`,
      nav: p.nav,
      returnPercent: returnFraction != null ? returnFraction * 100 : null,
      returnFraction,
      returnDollar,
    };
  });

  return (
    <div>
      <div className="allocation-tabs">
        {VIEWS.map((v) => (
          <button
            key={v.key}
            className={`tab-btn ${view === v.key ? "active" : ""}`}
            onClick={() => setView(v.key)}
          >
            {v.label}
          </button>
        ))}
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={points}>
          <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={40} />
          <YAxis
            domain={["auto", "auto"]}
            tick={{ fontSize: 11 }}
            width={80}
            tickFormatter={(v) => (view === "return" ? `${v.toFixed(1)}%` : formatMoney(v, currency))}
          />
          <Tooltip content={<CustomTooltip currency={currency} />} />
          {view === "return" && <ReferenceLine y={0} stroke="#9ca3af" />}
          <Line
            type="monotone"
            dataKey={view === "return" ? "returnPercent" : "nav"}
            stroke={view === "return" ? "#16a34a" : "#2563eb"}
            dot={false}
            strokeWidth={2}
          />
        </LineChart>
      </ResponsiveContainer>
      {view === "return" && (
        <p className="stat-label" style={{ marginTop: 8 }}>
          This is your time-weighted investment return — it excludes the effect of deposits and
          withdrawals, so it reflects how your holdings actually performed, not how much money
          you added. Hover the chart to see both the % and $ gain at any point.
        </p>
      )}
    </div>
  );
}
