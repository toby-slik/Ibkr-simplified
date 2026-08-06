import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { formatMoney, formatPercent } from "../format.js";

const COLORS = ["#2563eb", "#16a34a", "#f59e0b", "#dc2626", "#8b5cf6", "#0891b2", "#db2777", "#65a30d"];

export default function InvestedPie({ positions, currency = "USD" }) {
  const items = positions
    .map((p) => ({ name: p.symbol, value: p.avgCost * p.position * (p.fxRate ?? 1) }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value);

  const total = items.reduce((sum, item) => sum + item.value, 0);

  if (items.length === 0) {
    return <p className="stat-label">No cost-basis data available yet.</p>;
  }

  return (
    <ResponsiveContainer width="100%" height={280}>
      <PieChart>
        <Pie
          data={items}
          dataKey="value"
          nameKey="name"
          cx="50%"
          cy="50%"
          outerRadius={100}
          label={(entry) => `${entry.name} ${formatPercent(entry.value / total, 0)}`}
        >
          {items.map((entry, i) => (
            <Cell key={entry.name} fill={COLORS[i % COLORS.length]} />
          ))}
        </Pie>
        <Tooltip formatter={(value) => formatMoney(value, currency)} />
        <Legend />
      </PieChart>
    </ResponsiveContainer>
  );
}
