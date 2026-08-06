import { useState } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ReferenceLine, ResponsiveContainer } from "recharts";
import { formatMoney, formatPercent } from "../format.js";

const VIEWS = [
  { key: "return", label: "Profit / Loss (%)" },
  { key: "value", label: "Account Value ($)" },
];

export default function PerformanceChart({ navSeries, currency }) {
  const [view, setView] = useState("return");

  if (!navSeries || navSeries.length === 0) {
    return <p className="stat-label">Performance history not available yet.</p>;
  }

  const points = navSeries.map((p) => ({
    date: `${p.date.slice(4, 6)}/${p.date.slice(6, 8)}/${p.date.slice(0, 4)}`,
    nav: p.nav,
    returnPercent: p.returnPercent != null ? p.returnPercent * 100 : null,
  }));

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
          <Tooltip
            formatter={(value) =>
              view === "return" ? `${value.toFixed(2)}%` : formatMoney(value, currency)
            }
          />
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
          you added.
        </p>
      )}
    </div>
  );
}
