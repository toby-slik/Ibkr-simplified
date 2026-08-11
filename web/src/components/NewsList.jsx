import { useEffect, useState } from "react";
import { getNews } from "../api.js";
import { formatNewsTime } from "../format.js";

// IBKR only publishes news for the portfolio as a whole, so this always
// fetches the full feed. `symbol` filters it down to one instrument using the
// tickers the server parses out of each headline — see normalizeNewsArticle in
// server/src/routes/api.js. Omit it to show everything.
export default function NewsList({ symbol }) {
  const [news, setNews] = useState(null);

  useEffect(() => {
    // Fetched on its own rather than alongside the page's portfolio data so a
    // news outage doesn't block the rest of the page from rendering.
    getNews()
      .then(setNews)
      .catch(() => setNews([]));
  }, []);

  if (news == null) return <div>Loading…</div>;

  const visible = symbol ? news.filter((a) => a.tickers.includes(symbol)) : news;

  if (visible.length === 0) {
    return <div>{symbol ? `No recent news mentioning ${symbol}.` : "No recent news."}</div>;
  }

  return (
    <ul className="news-list">
      {visible.map((article) => (
        <li key={article.id} className="news-item">
          <div className="news-headline">{article.headline}</div>
          <div className="news-meta">
            {/* Redundant on a stock page, where every row matches that symbol. */}
            {!symbol && article.tickers.length > 0 && <>{article.tickers.join(", ")} · </>}
            {article.provider} · {formatNewsTime(article.time)}
          </div>
        </li>
      ))}
    </ul>
  );
}
