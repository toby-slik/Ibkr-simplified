import { useEffect, useState } from "react";
import {
  ComposedChart,
  Line,
  Scatter,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { getHistory, getTrades } from "../api.js";
import { formatMoney, formatNumber } from "../format.js";

const PERIODS = [
  { key: "1d", label: "1D" },
  { key: "1w", label: "1W" },
  { key: "1m", label: "1M" },
  { key: "ytd", label: "YTD" },
  { key: "1y", label: "1Y" },
  { key: "5y", label: "5Y" },
  { key: "10y", label: "10Y" },
];

function rawDateToLocale(rawDate) {
  // rawDate is "YYYYMMDD"
  const year = Number(rawDate.slice(0, 4));
  const month = Number(rawDate.slice(4, 6)) - 1;
  const day = Number(rawDate.slice(6, 8));
  return new Date(year, month, day).toLocaleDateString();
}

const INTRADAY_PERIODS = new Set(["1d", "1w"]);

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const closeEntry = payload.find((p) => p.dataKey === "close");
  const buyEntry = payload.find((p) => p.dataKey === "buyPrice" && p.value != null);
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
      {closeEntry && <div>Price: {formatMoney(closeEntry.value)}</div>}
      {buyEntry && (
        <div style={{ color: "#16a34a" }}>
          You bought {formatNumber(buyEntry.payload.buyQty, 4)} shares @{" "}
          {formatMoney(buyEntry.value)}
        </div>
      )}
    </div>
  );
}

export default function PriceChart({ conid }) {
  const [period, setPeriod] = useState("1m");
  const [points, setPoints] = useState(null);
  const [hasBuys, setHasBuys] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setPoints(null);
    setError(null);
    const isIntraday = INTRADAY_PERIODS.has(period);
    Promise.all([getHistory(conid, period), getTrades(conid).catch(() => [])])
      .then(([history, trades]) => {
        const rows = (history?.data || []).map((bar) => {
          const d = new Date(bar.t);
          return {
            // Intraday periods need a time component — otherwise every bar
            // in the day shares one label and the axis reads as flat/wrong.
            date: isIntraday
              ? d.toLocaleString(undefined, {
                  month: "numeric",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : d.toLocaleDateString(),
            dayKey: d.toLocaleDateString(),
            close: bar.c,
          };
        });

        let anyBuys = false;
        trades.forEach((trade) => {
          const tradeDateStr = rawDateToLocale(trade.date);
          const match = rows.find((r) => r.dayKey === tradeDateStr);
          if (match) {
            match.buyPrice = trade.price;
            match.buyQty = trade.quantity;
            anyBuys = true;
          }
        });

        setHasBuys(anyBuys);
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
          <ComposedChart data={points}>
            <XAxis
              dataKey="date"
              tick={{ fontSize: 11 }}
              minTickGap={30}
              interval={Math.max(0, Math.floor(points.length / 8) - 1)}
            />
            <YAxis domain={["auto", "auto"]} tick={{ fontSize: 11 }} width={70} />
            <Tooltip content={<CustomTooltip />} />
            {hasBuys && <Legend />}
            <Line
              type="monotone"
              dataKey="close"
              name="Price"
              stroke="#2563eb"
              dot={false}
              strokeWidth={2}
            />
            {hasBuys && (
              <Scatter dataKey="buyPrice" name="Your buys" fill="#16a34a" legendType="circle" />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      )}
      {hasBuys && (
        <p className="stat-label" style={{ marginTop: 8 }}>
          Green dots mark the prices you bought at (only shown when a buy date falls within the
          selected chart period).
        </p>
      )}
    </div>
  );
}
