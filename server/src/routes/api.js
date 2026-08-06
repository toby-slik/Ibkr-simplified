import { Router } from "express";
import {
  getAuthStatus,
  getAccounts,
  getPositions,
  getAllocation,
  getPerformance,
  getSnapshot,
  getHistory,
  getTransactions,
  SNAPSHOT_FIELDS,
} from "../ibkr.js";

export const api = Router();

let cachedAccountId = null;

async function resolveAccountId() {
  if (cachedAccountId) return cachedAccountId;
  const accounts = await getAccounts();
  cachedAccountId = accounts?.[0]?.accountId;
  return cachedAccountId;
}

api.get("/auth-status", async (req, res, next) => {
  try {
    const status = await getAuthStatus();
    res.json(status);
  } catch (err) {
    next(err);
  }
});

function normalizePosition(p) {
  const desc = p.contractDesc || p.name || String(p.conid);
  const symbol = desc.split(" ")[0];
  const marketValue = p.mktValue ?? 0;
  const avgCost = p.avgCost ?? p.avgPrice ?? 0;
  const position = p.position ?? 0;
  const costBasis = avgCost * position;
  const unrealizedPnl = p.unrealizedPnl ?? marketValue - costBasis;
  return {
    conid: p.conid,
    symbol,
    description: desc,
    position,
    marketPrice: p.mktPrice ?? 0,
    marketValue,
    avgCost,
    unrealizedPnl,
    unrealizedPnlPercent: costBasis ? unrealizedPnl / costBasis : 0,
    assetClass: p.assetClass || "STK",
    currency: p.currency || "USD",
  };
}

api.get("/positions", async (req, res, next) => {
  try {
    const accountId = await resolveAccountId();
    const positions = await getPositions(accountId);
    res.json(positions.map(normalizePosition));
  } catch (err) {
    next(err);
  }
});

api.get("/allocation", async (req, res, next) => {
  try {
    const accountId = await resolveAccountId();
    const allocation = await getAllocation(accountId);
    res.json(allocation);
  } catch (err) {
    next(err);
  }
});

function normalizePerformance(raw) {
  const navRow = raw?.nav?.data?.[0];
  const dates = raw?.nav?.dates || [];
  const navs = navRow?.navs || [];

  // cps.returns is IBKR's time-weighted return series (cumulative from the
  // period start), which correctly excludes the effect of deposits/
  // withdrawals. Raw NAV includes those cash flows, so percentage changes
  // must come from returns, not from diffing NAV directly — diffing NAV
  // would count a deposit as investment gain.
  const returnsRow = raw?.cps?.data?.[0];
  const returns = returnsRow?.returns || [];

  const navSeries = dates.map((date, i) => ({
    date,
    nav: navs[i],
    returnPercent: returns[i] ?? null,
  }));
  const last = navs.at(-1);
  const prev = navs.at(-2);
  const dayChangeAmount = last != null && prev != null ? last - prev : null;

  const rLast = returns.at(-1);
  const rPrev = returns.at(-2);
  const dayChangePercent =
    rLast != null && rPrev != null ? (1 + rLast) / (1 + rPrev) - 1 : null;

  // Cumulative from the requested period start (up to 1 year, IBKR's cap).
  const past12MonthsReturnPercent = rLast ?? null;

  const currentYear = String(new Date().getFullYear());
  const ytdIndex = dates.findIndex((d) => d >= `${currentYear}0101`);
  const rYtdStart = ytdIndex >= 0 ? returns[ytdIndex] : null;
  const ytdReturnPercent =
    rLast != null && rYtdStart != null ? (1 + rLast) / (1 + rYtdStart) - 1 : null;

  return {
    baseCurrency: navRow?.baseCurrency,
    inceptionDate: navRow?.startNAV?.date,
    dayChangeAmount,
    dayChangePercent,
    ytdReturnPercent,
    past12MonthsReturnPercent,
    navSeries,
  };
}

api.get("/performance", async (req, res, next) => {
  try {
    const accountId = await resolveAccountId();
    const performance = await getPerformance([accountId]);
    res.json(normalizePerformance(performance));
  } catch (err) {
    next(err);
  }
});

// IBKR prefixes price fields with a status letter (e.g. "C362.43" = previous
// close while market is shut, "H" = halted) — strip it before parsing.
function parseIbkrNumber(raw) {
  if (raw == null) return null;
  const cleaned = String(raw).replace(/^[A-Za-z]+/, "");
  const value = parseFloat(cleaned);
  return Number.isNaN(value) ? null : value;
}

function normalizeQuote(row) {
  if (!row) return {};
  return {
    ...row,
    [SNAPSHOT_FIELDS.lastPrice]: parseIbkrNumber(row[SNAPSHOT_FIELDS.lastPrice]),
    [SNAPSHOT_FIELDS.change]: parseIbkrNumber(row[SNAPSHOT_FIELDS.change]),
    [SNAPSHOT_FIELDS.changePercent]: parseIbkrNumber(row[SNAPSHOT_FIELDS.changePercent]),
    [SNAPSHOT_FIELDS.high52w]: parseIbkrNumber(row[SNAPSHOT_FIELDS.high52w]),
    [SNAPSHOT_FIELDS.low52w]: parseIbkrNumber(row[SNAPSHOT_FIELDS.low52w]),
    [SNAPSHOT_FIELDS.peRatio]: parseIbkrNumber(row[SNAPSHOT_FIELDS.peRatio]),
    [SNAPSHOT_FIELDS.eps]: parseIbkrNumber(row[SNAPSHOT_FIELDS.eps]),
    [SNAPSHOT_FIELDS.dividendYield]: parseIbkrNumber(row[SNAPSHOT_FIELDS.dividendYield]),
  };
}

api.get("/quote/:conid", async (req, res, next) => {
  try {
    const data = await getSnapshot([req.params.conid]);
    res.json(normalizeQuote(data?.[0]));
  } catch (err) {
    next(err);
  }
});

api.get("/quotes", async (req, res, next) => {
  try {
    const conids = String(req.query.conids || "").split(",").filter(Boolean);
    if (conids.length === 0) return res.json([]);
    const data = await getSnapshot(conids);
    res.json((data ?? []).map(normalizeQuote));
  } catch (err) {
    next(err);
  }
});

api.get("/history/:conid", async (req, res, next) => {
  try {
    const period = String(req.query.period || "1m");
    const data = await getHistory(req.params.conid, period);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

api.get("/fields", (req, res) => {
  res.json(SNAPSHOT_FIELDS);
});

api.get("/trades/:conid", async (req, res, next) => {
  try {
    const accountId = await resolveAccountId();
    const raw = await getTransactions(accountId, Number(req.params.conid));
    const buys = (raw?.transactions || [])
      .filter((t) => t.type === "Buy")
      .map((t) => ({ date: t.rawDate, price: t.pr, quantity: t.qty, amount: t.amt }));
    res.json(buys);
  } catch (err) {
    next(err);
  }
});
