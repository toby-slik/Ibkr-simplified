import { useMemo, useState } from "react";
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { formatMoney, formatPercent } from "../format.js";

const COLORS = ["#2563eb", "#16a34a", "#f59e0b", "#dc2626", "#8b5cf6", "#0891b2", "#db2777", "#65a30d"];

const DIMENSIONS = [
  { key: "assetClass", label: "Asset Class" },
  { key: "sector", label: "Sector" },
  { key: "group", label: "Instrument" },
];

function extractItems(dimensionData) {
  if (!dimensionData) return [];
  const long = dimensionData.long || {};
  const total = Object.values(long).reduce((sum, v) => sum + v, 0);
  return Object.entries(long)
    .filter(([, value]) => value > 0)
    .map(([name, value]) => ({ name, value, weight: total ? value / total : 0 }))
    .sort((a, b) => b.value - a.value);
}

export default function AllocationPie({ allocation }) {
  const availableDimensions = DIMENSIONS.filter((d) => allocation?.[d.key]);
  const [activeKey, setActiveKey] = useState(availableDimensions[0]?.key);

  const items = useMemo(
    () => extractItems(allocation?.[activeKey]),
    [allocation, activeKey]
  );

  if (availableDimensions.length === 0) {
    return <p className="stat-label">Allocation data not available yet.</p>;
  }

  return (
    <div>
      <div className="allocation-tabs">
        {availableDimensions.map((d) => (
          <button
            key={d.key}
            className={`tab-btn ${activeKey === d.key ? "active" : ""}`}
            onClick={() => setActiveKey(d.key)}
          >
            {d.label}
          </button>
        ))}
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <PieChart>
          <Pie
            data={items}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            outerRadius={100}
            label={(entry) => `${entry.name} ${formatPercent(entry.weight, 0)}`}
          >
            {items.map((entry, i) => (
              <Cell key={entry.name} fill={COLORS[i % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip formatter={(value) => formatMoney(value)} />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
