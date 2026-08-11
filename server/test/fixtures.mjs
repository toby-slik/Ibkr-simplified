// Synthetic IBKR-shaped fixtures.
//
// These are hand-written so the suite runs with no gateway and no credentials.
// `scripts/capture-fixtures.mjs` can later overwrite them with real (paper
// account) captures — the shapes here mirror what the gateway actually returns.
//
// Dates are generated relative to today rather than hard-coded, because
// normalizePerformance() derives the YTD cutoff from new Date().getFullYear()
// (server/src/routes/api.js:139). Fixed dates would make the suite pass now and
// fail after the year boundary.

const ACCOUNT_ID = "DU0000000";

function isoBasic(date) {
  return date.toISOString().slice(0, 10).replace(/-/g, "");
}

// A NAV/returns series running from 1 Jan of the current year to today, so the
// YTD branch always has data to find.
function buildPerformanceSeries() {
  const today = new Date();
  const start = new Date(Date.UTC(today.getUTCFullYear(), 0, 1));
  const dates = [];
  const navs = [];
  const returns = [];

  let nav = 100_000;
  let cumulative = 0;
  for (let d = new Date(start); d <= today; d.setUTCDate(d.getUTCDate() + 7)) {
    dates.push(isoBasic(d));
    // Deterministic, gently rising series — no randomness, so tests are stable.
    cumulative = Number((cumulative + 0.004).toFixed(6));
    nav = Number((100_000 * (1 + cumulative)).toFixed(2));
    navs.push(nav);
    returns.push(cumulative);
  }

  return { dates, navs, returns };
}

export const accounts = [
  { accountId: ACCOUNT_ID, currency: "AUD", type: "DEMO" },
];

export const positions = [
  {
    conid: 265598,
    contractDesc: "AAPL NASDAQ",
    position: 50,
    mktPrice: 220.5,
    mktValue: 11025,
    avgCost: 180.25,
    unrealizedPnl: 2012.5,
    assetClass: "STK",
    currency: "USD",
  },
  {
    conid: 272093,
    contractDesc: "MSFT NASDAQ",
    position: 20,
    mktPrice: 415.1,
    mktValue: 8302,
    avgCost: 390.0,
    unrealizedPnl: 502,
    assetClass: "STK",
    currency: "USD",
  },
];

export const allocation = {
  assetClass: { long: { STK: 19327 } },
  sector: { long: { Technology: 19327 } },
};

export function performance() {
  const { dates, navs, returns } = buildPerformanceSeries();
  return {
    nav: {
      dates,
      data: [
        {
          id: ACCOUNT_ID,
          baseCurrency: "AUD",
          navs,
          startNAV: { date: dates[0], val: navs[0] },
        },
      ],
    },
    cps: {
      dates,
      data: [{ id: ACCOUNT_ID, returns }],
    },
  };
}

export const transactions = {
  transactions: [
    { type: "Buy", rawDate: "20240115", pr: 180.25, qty: 30, amt: 5407.5, conid: 265598 },
    { type: "Buy", rawDate: "20240620", pr: 195.4, qty: 20, amt: 3908, conid: 265598 },
    { type: "Sell", rawDate: "20240801", pr: 210.0, qty: 5, amt: 1050, conid: 265598 },
  ],
};

// Snapshot rows carry IBKR's status-letter prefixes ("C" = previous close while
// the market is shut) so parseIbkrNumber (api.js:172) is genuinely exercised.
export const snapshotFull = {
  265598: {
    conid: 265598,
    31: "C220.50",
    82: "1.25",
    83: "0.57",
    7293: "260.10",
    7294: "164.08",
    7290: "34.2",
    7291: "6.45",
    7287: "0.44",
  },
  272093: {
    conid: 272093,
    31: "415.10",
    82: "-2.10",
    83: "-0.50",
    7293: "468.35",
    7294: "344.79",
    7290: "36.8",
    7291: "11.28",
    7287: "0.72",
  },
};

// What the gateway returns on the first call or two, before it has subscribed
// to any of the requested fields: bookkeeping keys only. Drives the retry loop
// at ibkr.js:96-111, whose exit condition needs at least one requested field
// present in every row.
export const snapshotPartial = {
  265598: { conid: 265598, _updated: 1_700_000_000_000, 6119: "q0" },
  272093: { conid: 272093, _updated: 1_700_000_000_000, 6119: "q1" },
};

export function history(conid, period) {
  const points = { "1d": 78, "1w": 130, "1m": 22, ytd: 150, "1y": 250, "5y": 260, "10y": 120 };
  const count = points[period] ?? 22;
  const now = Date.now();
  return {
    serverId: "12345",
    symbol: "AAPL",
    text: "Apple Inc",
    points: count,
    data: Array.from({ length: count }, (_, i) => ({
      t: now - (count - i) * 86_400_000,
      o: 200 + i * 0.1,
      c: 200 + i * 0.12,
      h: 200 + i * 0.2,
      l: 200 - i * 0.05,
      v: 1_000_000 + i * 1000,
    })),
  };
}

// Mirrors a real /iserver/news/portfolio response. The field names matter:
// an earlier fixture invented `articles`/`providerCode`/`time`, which made the
// suite pass against a gateway path that returns 404 in production.
//
// Timestamps are GMT strings ("YYYYMMDD-HH:MM:SS"), not epochs —
// normalizeNewsArticle (api.js) passes them through and the frontend parses
// them for display. `tickers` is null on every article the live gateway
// returns, so it is null here too; the symbols live in the headline prefix.
//
// The articles cover the shapes the live feed actually produces:
//   1. multi-ticker prefix, displayTime present
//   2. single ticker, hyphenated source code, no displayTime (receiptTime
//      fallback)
//   3. HTML-escaped but English — must survive the language filter
//   4. Korean, from a provider that also carries English — must be dropped
//   5. no prefix at all — must pass through unmangled
export const portfolioNews = {
  news: [
    {
      id: "DJ001$abc12345",
      provider: "Dow Jones Global News",
      source: "DJNL",
      headline: "AMZN,GOOGL - DJNL Company reports stronger-than-expected quarterly earnings",
      tickers: null,
      displayTime: "20260809-13:45:00",
      receiptTime: "20260809-13:46:00",
    },
    {
      id: "DJ002$def67890",
      provider: "Dow Jones Global Press Release",
      source: "DJ-PR",
      headline: "MSFT - DJ-PR Analysts raise price target after product launch",
      tickers: null,
      receiptTime: "20260808-09:12:00",
    },
    {
      id: "DJ003$ghi13579",
      provider: "Dow Jones Global Press Release",
      source: "DJ-PR",
      headline: "AAPL - DJ-PR Apple &amp; partners ship a &quot;major&quot; update",
      tickers: null,
      displayTime: "20260811-08:25:00",
    },
    // Korean, and from REUTERS rather than the obvious BZKR: the live feed
    // mixes Korean stories into an otherwise English provider, which is why
    // the filter reads the text instead of the provider name.
    {
      id: "RT004$jkl24680",
      provider: "Reuters News",
      source: "REUTERS",
      // "설명 & 시장" — hex references plus a named entity, exactly how the
      // Korean feeds escape their headlines.
      headline: "SPCX - REUTERS &#xC124;&#xBA85; &amp; &#xC2DC;&#xC7A5;",
      tickers: null,
      displayTime: "20260811-08:20:00",
    },
    {
      id: "RT005$mno24680",
      provider: "Reuters News",
      source: "REUTERS",
      headline: "Market wrap: indices close mixed",
      tickers: null,
      displayTime: "20260811-16:00:00",
    },
  ],
};

export const authStatus = {
  authenticated: true,
  competing: false,
  connected: true,
  MAC: "00:00:00:00:00:00",
};

export const exchangeRates = { USD_AUD: 1.52, AUD_USD: 0.658 };

export { ACCOUNT_ID };
