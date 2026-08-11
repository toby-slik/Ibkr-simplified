import { Agent } from "undici";

const GATEWAY_BASE = process.env.IBKR_GATEWAY_URL || "https://localhost:5000/v1/api";

// The CP Gateway serves a self-signed cert on localhost — safe to trust locally.
const dispatcher = new Agent({ connect: { rejectUnauthorized: false } });

async function gatewayFetch(path, options = {}) {
  const res = await fetch(`${GATEWAY_BASE}${path}`, { ...options, dispatcher });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`IBKR gateway ${path} -> ${res.status}: ${body}`);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

export async function getAuthStatus() {
  return gatewayFetch("/iserver/auth/status", { method: "POST" });
}

export async function tickle() {
  return gatewayFetch("/tickle", { method: "POST" });
}

export async function getAccounts() {
  return gatewayFetch("/portfolio/accounts");
}

export async function getPositions(accountId) {
  // Positions are paginated in pages of ~30; keep fetching until a short page.
  const all = [];
  let page = 0;
  while (true) {
    const batch = await gatewayFetch(`/portfolio/${accountId}/positions/${page}`);
    if (!Array.isArray(batch) || batch.length === 0) break;
    all.push(...batch);
    if (batch.length < 30) break;
    page += 1;
  }
  return all;
}

export async function getAllocation(accountId) {
  return gatewayFetch(`/portfolio/${accountId}/allocation`);
}

const rateCache = new Map(); // "USD_AUD" -> { rate, fetchedAt }
const RATE_TTL_MS = 5 * 60 * 1000;

export async function getExchangeRate(source, target) {
  if (source === target) return 1;
  const key = `${source}_${target}`;
  const cached = rateCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < RATE_TTL_MS) return cached.rate;
  const { rate } = await gatewayFetch(`/iserver/exchangerate?target=${target}&source=${source}`);
  rateCache.set(key, { rate, fetchedAt: Date.now() });
  return rate;
}

export async function getPerformance(accountIds) {
  return gatewayFetch("/pa/performance", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ acctIds: accountIds, freq: "D", period: "1Y" }),
  });
}

export async function getTransactions(accountId, conid, days = 730) {
  return gatewayFetch("/pa/transactions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ acctIds: [accountId], conids: [conid], currency: "USD", days }),
  });
}

// Field codes from IBKR's market data field list.
export const SNAPSHOT_FIELDS = {
  lastPrice: "31",
  change: "82",
  changePercent: "83",
  high52w: "7293",
  low52w: "7294",
  peRatio: "7290",
  eps: "7291",
  dividendYield: "7287",
};

export async function getSnapshot(conids, fields = Object.values(SNAPSHOT_FIELDS)) {
  const conidsParam = Array.isArray(conids) ? conids.join(",") : conids;
  const url = `/iserver/marketdata/snapshot?conids=${conidsParam}&fields=${fields.join(",")}`;

  // The gateway subscribes to fields progressively across repeated snapshot
  // calls — the first call or two often return only a subset. Poll a few
  // times, keeping the richest response seen (more populated fields wins).
  let best = null;
  let bestFieldCount = -1;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const data = await gatewayFetch(url);
    const fieldCount = Array.isArray(data)
      ? data.reduce((sum, row) => sum + Object.keys(row).length, 0)
      : 0;
    if (fieldCount > bestFieldCount) {
      best = data;
      bestFieldCount = fieldCount;
    }
    const hasRequestedFields =
      Array.isArray(data) && data.every((row) => fields.some((f) => f in row));
    if (hasRequestedFields) break;
    await new Promise((r) => setTimeout(r, 700));
  }
  return best;
}

// Finest bar size the gateway allows for each period without erroring —
// e.g. 1y accepts daily bars (250 points) rather than only weekly (53).
const PERIOD_MAP = {
  "1d": { period: "1d", bar: "5min" },
  "1w": { period: "1w", bar: "15min" },
  "1m": { period: "1m", bar: "1d" },
  ytd: { period: "ytd", bar: "1d" },
  "1y": { period: "1y", bar: "1d" },
  "5y": { period: "5y", bar: "1w" },
  "10y": { period: "10y", bar: "1m" },
};

export async function getHistory(conid, periodKey) {
  const { period, bar } = PERIOD_MAP[periodKey] || PERIOD_MAP["1m"];
  return gatewayFetch(
    `/iserver/marketdata/history?conid=${conid}&period=${period}&bar=${bar}&outsideRth=false`
  );
}

// News is portfolio-wide, not per-instrument, and that is a gateway
// limitation rather than a choice:
//
//   /iserver/news/conid/{conid}  -> 404, the path does not exist
//   /iserver/news/top?conids=... -> 503, persistently (needs a news feed
//                                   subscription this account doesn't carry)
//   /iserver/news/portfolio      -> 200, the only one that works
//
// /iserver/news/portfolio returns { news: [...] } covering all holdings at
// once. Each article has a `tickers` field, but it is null on every article in
// practice — the symbols are instead embedded in the headline as a
// "AMZN,GOOGL - BZKR " prefix, which normalizeNewsArticle (api.js) parses out.
// That prefix is what makes per-stock filtering possible at all.
//
// Articles carry `displayTime` as a GMT string ("YYYYMMDD-HH:MM:SS"), not an
// epoch.
export async function getPortfolioNews() {
  const data = await gatewayFetch("/iserver/news/portfolio");
  return data?.news || [];
}

export async function reauthenticate() {
  return gatewayFetch("/iserver/reauthenticate", { method: "POST" });
}

// One pass of session upkeep. Returns what it did, which is what makes this
// testable — the interval below is just a timer around it.
//
// Two different things expire, and only one of them needs help:
//
//   - The SSO token (`ssoExpires` in the tickle response) counts down from 10
//     minutes and renews ITSELF. Neither /tickle nor /sso/validate resets it,
//     and it is not a problem: it drops to ~0 and jumps back to 600000 with
//     the session still authenticated. Don't chase it.
//   - The brokerage session times out after roughly 6 minutes idle. That is
//     what /tickle holds open, hence the 55s interval.
//
// If the brokerage session drops anyway, /iserver/reauthenticate revives it
// without a password, as long as the SSO session is still good. It cannot help
// when another login (mobile, TWS, Client Portal web) has taken the session
// over — `competing` — because that session now owns the connection, nor when
// IBKR force-expires the login after ~24h. Both need a human at
// https://localhost:5000.
export async function maintainSession() {
  let status;
  try {
    const body = await tickle();
    status = body?.iserver?.authStatus;
  } catch {
    // The gateway itself is unreachable (not running, or restarting). There is
    // nothing to re-authenticate against, so wait for the next tick.
    return "gateway-unreachable";
  }

  // A tickle that comes back authenticated is the healthy path.
  if (status?.authenticated) return "ok";

  // Some gateway builds answer /tickle with a bare body and no authStatus.
  // Treat that as "no news is good news" rather than reauthenticating blindly.
  if (!status) return "unknown";

  if (status.competing) return "competing";

  try {
    await reauthenticate();
    return "reauthenticated";
  } catch {
    return "reauth-failed";
  }
}

let tickleInterval = null;
let lastOutcome = null;

export function startTickleLoop() {
  if (tickleInterval) return;
  tickleInterval = setInterval(() => {
    maintainSession().then((outcome) => {
      // Only log transitions. At 55s a tick, logging every pass would bury the
      // one line that matters under ~1500 "ok"s a day.
      if (outcome === lastOutcome) return;
      lastOutcome = outcome;
      if (outcome === "reauthenticated") {
        console.log("IBKR session had dropped; re-authenticated it.");
      } else if (outcome === "competing") {
        console.error(
          "IBKR session taken over by another login (mobile app, TWS, or Client Portal). " +
            "Log in again at https://localhost:5000 to reclaim it."
        );
      } else if (outcome === "reauth-failed") {
        console.error(
          "IBKR session dropped and could not be revived — log in at https://localhost:5000."
        );
      }
    });
  }, 55_000);
}
