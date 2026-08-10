import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { getQuote, getPositions, getNews } from "../api.js";
import { formatMoney, formatPercent, formatNumber, signClass, formatNewsTime } from "../format.js";
import PriceChart from "../components/PriceChart.jsx";
import StatBox from "../components/StatBox.jsx";

const FIELD = {
  last: "31",
  change: "82",
  changePercent: "83",
  high52w: "7293",
  low52w: "7294",
  peRatio: "7290",
  eps: "7291",
  dividendYield: "7287",
};

export default function StockDetail() {
  const { conid } = useParams();
  const [quote, setQuote] = useState(null);
  const [position, setPosition] = useState(null);
  const [news, setNews] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    setQuote(null);
    setPosition(null);
    Promise.all([getQuote(conid), getPositions()])
      .then(([q, positions]) => {
        setQuote(q);
        setPosition(positions.find((p) => String(p.conid) === String(conid)) || null);
      })
      .catch((err) => setError(err.message));
  }, [conid]);

  useEffect(() => {
    setNews(null);
    // Fetched separately from the quote/position pair above so a news outage
    // doesn't block the rest of the page from rendering.
    getNews(conid)
      .then(setNews)
      .catch(() => setNews([]));
  }, [conid]);

  if (error) return <div className="error-msg">{error}</div>;

  const symbol = position?.symbol || quote?.["55"] || conid;
  const last = quote?.[FIELD.last];
  const change = quote?.[FIELD.change];
  const changePercent = quote?.[FIELD.changePercent];

  return (
    <div>
      <Link to="/" className="back-link">
        ← Back to portfolio
      </Link>

      <div className="card">
        <div className="stock-header">
          <h1>{symbol}</h1>
          <div className={`stat-value ${signClass(change)}`}>{last ? formatMoney(last) : "—"}</div>
        </div>
        <div className={signClass(change)}>
          {change != null ? `${formatMoney(change)} (${changePercent}%)` : "Price data loading…"}
        </div>

        <div style={{ marginTop: 20 }}>
          <PriceChart conid={conid} />
        </div>
      </div>

      <div className="card">
        <h2>Key Stats</h2>
        <div className="stats-grid">
          <StatBox
            label="P/E Ratio"
            help="Price-to-earnings ratio: how expensive the stock is relative to its profits. Lower can mean cheaper, but compare within the same industry."
            value={quote?.[FIELD.peRatio] ?? "—"}
          />
          <StatBox
            label="EPS"
            help="Earnings per share: the company's profit divided by its number of shares."
            value={quote?.[FIELD.eps] ?? "—"}
          />
          <StatBox
            label="Dividend Yield"
            help="Annual dividend payments as a percentage of the share price."
            value={quote?.[FIELD.dividendYield] ? `${quote[FIELD.dividendYield]}%` : "—"}
          />
          <StatBox
            label="52-Week High"
            help="The highest price this stock has traded at over the past year."
            value={quote?.[FIELD.high52w] ? formatMoney(quote[FIELD.high52w]) : "—"}
          />
          <StatBox
            label="52-Week Low"
            help="The lowest price this stock has traded at over the past year."
            value={quote?.[FIELD.low52w] ? formatMoney(quote[FIELD.low52w]) : "—"}
          />
        </div>
      </div>

      <div className="card">
        <h2>Recent News</h2>
        {news == null && <div>Loading…</div>}
        {news != null && news.length === 0 && <div>No recent news.</div>}
        {news != null && news.length > 0 && (
          <ul className="news-list">
            {news.map((article) => (
              <li key={article.id} className="news-item">
                <div className="news-headline">{article.headline}</div>
                <div className="news-meta">
                  {article.provider} · {formatNewsTime(article.time)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {position && (
        <div className="card">
          <h2>Your Position</h2>
          <div className="stats-grid">
            <StatBox label="Shares Held" value={formatNumber(position.position, 4)} />
            <StatBox label="Avg Cost" value={formatMoney(position.avgCost, position.currency)} />
            <StatBox label="Market Value" value={formatMoney(position.marketValue, position.currency)} />
            <StatBox
              label="Unrealized P&L"
              valueClass={signClass(position.unrealizedPnl)}
              value={`${formatMoney(position.unrealizedPnl, position.currency)} (${formatPercent(
                position.unrealizedPnlPercent,
                1
              )})`}
            />
          </div>
        </div>
      )}
    </div>
  );
}
