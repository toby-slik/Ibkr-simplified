const BASE = "/api";

async function get(path) {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const error = new Error(body.error || `Request failed: ${path}`);
    error.code = body.code;
    throw error;
  }
  return res.json();
}

export const getAuthStatus = () => get("/auth-status");
export const getPositions = () => get("/positions");
export const getAllocation = () => get("/allocation");
export const getPerformance = () => get("/performance");
export const getQuote = (conid) => get(`/quote/${conid}`);
export const getQuotes = (conids) => get(`/quotes?conids=${conids.join(",")}`);
export const getHistory = (conid, period) => get(`/history/${conid}?period=${period}`);
export const getTrades = (conid) => get(`/trades/${conid}`);
// Portfolio-wide, not per-conid — IBKR exposes no working per-instrument
// news endpoint. See getPortfolioNews in server/src/ibkr.js.
export const getNews = () => get("/news");
export const getAiNewsSummary = (refresh = false) =>
  get(`/ai/news-summary${refresh ? "?refresh=1" : ""}`);
