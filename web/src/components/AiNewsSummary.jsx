import { useEffect, useState } from "react";
import { getAiNewsSummary } from "../api.js";

export default function AiNewsSummary() {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshCount, setRefreshCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    getAiNewsSummary(refreshCount > 0)
      .then((value) => {
        if (!cancelled) setSummary(value);
      })
      .catch((err) => {
        if (!cancelled) setError(err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [refreshCount]);

  return (
    <div className="card ai-summary-card">
      <div className="ai-summary-heading">
        <h2>AI News Summary</h2>
        <span className="ai-badge">Gemini</span>
      </div>
      <p className="ai-summary-note">
        Generated from recent IBKR headlines only. It may miss context and is not financial advice.
      </p>

      {loading && <div className="ai-summary-state">Summarizing recent headlines…</div>}

      {!loading && error && (
        <div className="ai-summary-state">
          <p>{error.message}</p>
          {error.code !== "AI_NOT_CONFIGURED" && (
            <button className="secondary-btn" onClick={() => setRefreshCount((count) => count + 1)}>
              Try again
            </button>
          )}
        </div>
      )}

      {!loading && !error && summary && (
        <div>
          <p className="ai-overview">{summary.overview}</p>

          {summary.highlights.length > 0 && (
            <div className="ai-highlights">
              {summary.highlights.map((highlight, index) => (
                <div className="ai-highlight" key={`${highlight.title}-${index}`}>
                  <div className="ai-highlight-title">{highlight.title}</div>
                  <p>{highlight.detail}</p>
                  {highlight.tickers.length > 0 && (
                    <div className="ai-tickers">
                      {highlight.tickers.map((ticker) => (
                        <span key={ticker}>{ticker}</span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {summary.watchFor.length > 0 && (
            <div className="ai-watch-list">
              <div className="ai-highlight-title">What to watch</div>
              <ul>
                {summary.watchFor.map((item, index) => (
                  <li key={`${item}-${index}`}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="ai-summary-footer">
            <span>
              Based on {summary.articleCount} headline{summary.articleCount === 1 ? "" : "s"}
            </span>
            <button className="secondary-btn" onClick={() => setRefreshCount((count) => count + 1)}>
              Refresh summary
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
