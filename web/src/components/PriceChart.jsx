import { useEffect, useState } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { getHistory } from "../api.js";
import { formatMoney } from "../format.js";

const PERIODS = [
  { key: "1d", label: "1D" },
  { key: "1w", label: "1W" },
  { key: "1m", label: "1M" },
  { key: "ytd", label: "YTD" },
  { key: "1y", label: "1Y" },
  { key: "5y", label: "5Y" },
];

export default function PriceChart({ conid }) {
  const [period, setPeriod] = useState("1m");
  const [points, setPoints] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    setPoints(null);
    setError(null);
    getHistory(conid, period)
      .then((history) => {
        const rows = (history?.data || []).map((bar) => ({
          date: new Date(bar.t).toLocaleDateString(),
          close: bar.c,
        }));
        setPoints(rows);
      })
      .catch((err) => setError(err.message));
  }, [conid, period]);

  return (
    <div>
      <div className="period-tabs">
        {PERIODS.map((p) => (
          <button
            key={p.key}
            className={`tab-btn ${period === p.key ? "active" : ""}`}
            onClick={() => setPeriod(p.key)}
          >
            {p.label}
          </button>
        ))}
      </div>
      {error && <div className="error-msg">{error}</div>}
      {!error && !points && <div className="loading">Loading chart…</div>}
      {points && points.length > 0 && (
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={points}>
            <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={30} />
            <YAxis domain={["auto", "auto"]} tick={{ fontSize: 11 }} width={70} />
            <Tooltip formatter={(value) => formatMoney(value)} />
            <Line type="monotone" dataKey="close" stroke="#2563eb" dot={false} strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
