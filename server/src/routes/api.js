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
  getExchangeRate,
  getPortfolioNews,
  SNAPSHOT_FIELDS,
} from "../ibkr.js";
import { getGeminiModel, isGeminiConfigured, summarizeNews } from "../gemini.js";

export const api = Router();

let cachedAccount = null;
let cachedAiNewsSummary = null;
const AI_NEWS_SUMMARY_TTL_MS = 5 * 60 * 1000;

async function resolveAccount() {
  if (cachedAccount) return cachedAccount;
  const accounts = await getAccounts();
  cachedAccount = accounts?.[0];
  return cachedAccount;
}

async function resolveAccountId() {
  const account = await resolveAccount();
  return account?.accountId;
}

api.get("/auth-status", async (req, res, next) => {
  try {
    const status = await getAuthStatus();
    res.json(status);
  } catch (err) {
    next(err);
  }
});

async function normalizePosition(p, baseCurrency) {
  const desc = p.contractDesc || p.name || String(p.conid);
  const symbol = desc.split(" ")[0];
  const marketValue = p.mktValue ?? 0;
  const avgCost = p.avgCost ?? p.avgPrice ?? 0;
  const position = p.position ?? 0;
  const costBasis = avgCost * position;
  const unrealizedPnl = p.unrealizedPnl ?? marketValue - costBasis;
  const currency = p.currency || "USD";

  // Position values are in the instrument's own currency (e.g. USD), but the
  // account's NAV/performance figures are in its base currency (e.g. AUD).
  // Convert here so dashboard totals are apples-to-apples with NAV.
  const fxRate = await getExchangeRate(currency, baseCurrency);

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
    currency,
    baseCurrency,
    fxRate,
    baseMarketValue: marketValue * fxRate,
    baseUnrealizedPnl: unrealizedPnl * fxRate,
  };
}

api.get("/positions", async (req, res, next) => {
  try {
    const account = await resolveAccount();
    const positions = await getPositions(account.accountId);
    const normalized = await Promise.all(
      positions.map((p) => normalizePosition(p, account.currency))
    );
    res.json(normalized);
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

  const rLast = returns.at(-1);
  const rPrev = returns.at(-2);
  const dayChangePercent =
    rLast != null && rPrev != null ? (1 + rLast) / (1 + rPrev) - 1 : null;
  // Same back-solve as YTD/12mo below: diffing raw NAV would count a same-day
  // deposit as a gain, so derive the dollar figure from the TWR percent
  // instead.
  const dayChangeAmount =
    last != null && dayChangePercent != null ? last - last / (1 + dayChangePercent) : null;

  // Cumulative from the requested period start (up to 1 year, IBKR's cap).
  const past12MonthsReturnPercent = rLast ?? null;
  // Back out the dollar gain implied by the TWR return, relative to current
  // NAV — i.e. "how much of what I have today came from performance" rather
  // than diffing NAV (which would also count deposits made during the
  // window). This is an approximation when there were mid-period cash flows,
  // but avoids miscounting contributions as gains.
  const past12MonthsChangeAmount =
    last != null && past12MonthsReturnPercent != null
      ? last - last / (1 + past12MonthsReturnPercent)
      : null;

  const currentYear = String(new Date().getFullYear());
  const ytdIndex = dates.findIndex((d) => d >= `${currentYear}0101`);
  const rYtdStart = ytdIndex >= 0 ? returns[ytdIndex] : null;
  const ytdReturnPercent =
    rLast != null && rYtdStart != null ? (1 + rLast) / (1 + rYtdStart) - 1 : null;
  const ytdChangeAmount =
    last != null && ytdReturnPercent != null ? last - last / (1 + ytdReturnPercent) : null;

  return {
    baseCurrency: navRow?.baseCurrency,
    inceptionDate: navRow?.startNAV?.date,
    dayChangeAmount,
    dayChangePercent,
    ytdReturnPercent,
    ytdChangeAmount,
    past12MonthsReturnPercent,
    past12MonthsChangeAmount,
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

// Headlines arrive prefixed with the instruments they cover and the source
// code, e.g. "AMZN,GOOGL - BZKR Amazon and Alphabet climb on...". The source
// code in the prefix always duplicates the article's own `source` field, so
// the whole prefix is stripped and the tickers exposed as a list instead.
//
// This prefix is the ONLY per-instrument attribution available: the API's own
// `tickers` field is null on every article the gateway returns. Some feeds may
// not follow the convention, so a non-matching headline is passed through
// whole with an empty ticker list rather than being mangled.
const HEADLINE_PREFIX = /^([A-Z0-9.]{1,6}(?:,[A-Z0-9.]{1,6})*) - ([A-Z0-9-]{2,10}) (.+)$/s;

// Some providers (notably the non-English RSS feeds) escape their headlines as
// HTML character references — "&#xB144;" — which the client would otherwise
// render literally, since React escapes the strings it interpolates. Decode
// here so headlines are plain text by the time they leave the API.
const NAMED_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntities(text) {
  return text.replace(/&(?:#[xX]([0-9a-fA-F]+)|#(\d+)|([a-zA-Z]+));/g, (match, hex, dec, name) => {
    if (name) return NAMED_ENTITIES[name.toLowerCase()] ?? match;
    const code = parseInt(hex ?? dec, hex ? 16 : 10);
    // Lone surrogates and out-of-range code points would throw; keep the raw
    // text in that case rather than failing the whole request.
    if (!Number.isFinite(code) || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) {
      return match;
    }
    return String.fromCodePoint(code);
  });
}

// The portfolio feed is multilingual, and the provider is NOT a reliable
// signal for which language you'll get: Benzinga's Korean RSS (BZKR) is
// entirely Korean, but Reuters mixes Korean stories in with its English ones —
// 3 of 5 Reuters headlines were Hangul in a sampled feed. So judge the text.
//
// Latin-script languages are treated as English, so a French or German
// headline would pass. That's deliberate: the feed carries none in practice,
// and separating them needs real language detection, i.e. a new dependency.
const NON_LATIN_SCRIPTS =
  /[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Thai}\p{Script=Devanagari}\p{Script=Greek}]/gu;

// A ratio rather than "contains any non-Latin character", so an English story
// quoting a single foreign name isn't dropped. Measured Korean headlines run
// 40-60% non-Latin by letter count; the English ones sit at 0%, so anything in
// between is comfortably separated.
function isEnglish(headline) {
  const letters = (headline.match(/\p{L}/gu) || []).length;
  if (letters === 0) return true;
  return (headline.match(NON_LATIN_SCRIPTS) || []).length / letters < 0.2;
}

function normalizeNewsArticle(article) {
  const raw = article.headline ?? "";
  const match = raw.match(HEADLINE_PREFIX);
  return {
    id: article.id,
    provider: article.provider,
    headline: decodeEntities(match ? match[3] : raw),
    tickers: match ? match[1].split(",") : [],
    // displayTime is when the story ran; receiptTime is when IBKR ingested it.
    // Prefer the former, fall back for providers that only send the latter.
    time: article.displayTime || article.receiptTime,
  };
}

async function getNormalizedNews() {
  const articles = await getPortfolioNews();
  // Filter after normalizing, not before: the language test has to run on
  // decoded text, since the non-English feeds are exactly the ones that
  // arrive HTML-escaped ("&#xB144;" reads as pure ASCII).
  return articles.map(normalizeNewsArticle).filter((article) => isEnglish(article.headline));
}

api.get("/news", async (req, res, next) => {
  try {
    res.json(await getNormalizedNews());
  } catch (err) {
    next(err);
  }
});

api.get("/ai/news-summary", async (req, res, next) => {
  try {
    if (!isGeminiConfigured()) {
      return res.status(503).json({
        code: "AI_NOT_CONFIGURED",
        error:
          "AI news summary is not configured. Add GEMINI_API_KEY to the root .env file " +
          "and restart the server.",
      });
    }

    const articles = await getNormalizedNews();
    const model = getGeminiModel();
    const signature = `${model}:${articles.map((article) => article.id).join(",")}`;
    const cacheIsFresh =
      cachedAiNewsSummary?.signature === signature &&
      Date.now() - cachedAiNewsSummary.createdAt < AI_NEWS_SUMMARY_TTL_MS;
    if (req.query.refresh !== "1" && cacheIsFresh) {
      return res.json(cachedAiNewsSummary.value);
    }

    const generatedAt = new Date().toISOString();
    const summary =
      articles.length > 0
        ? await summarizeNews(articles)
        : {
            overview: "There is no recent portfolio news to summarize.",
            highlights: [],
            watchFor: [],
          };
    const value = {
      ...summary,
      articleCount: articles.length,
      generatedAt,
      model,
    };
    cachedAiNewsSummary = { signature, createdAt: Date.now(), value };
    res.json(value);
  } catch (err) {
    next(err);
  }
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
