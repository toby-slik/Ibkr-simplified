const BASE = "/api";

async function get(path) {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed: ${path}`);
  }
  return res.json();
}

async function post(path, payload) {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed: ${path}`);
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
export const getNews = (conid) => get(`/news/${conid}`);
export const getChatStatus = () => get("/chat/status");
export const sendChatMessage = (messages, portfolioContext) =>
  post("/chat/", { messages, portfolioContext });
