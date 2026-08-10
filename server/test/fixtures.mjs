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

// IBKR's news headlines carry a GMT timestamp string ("YYYYMMDD-HH:MM:SS"),
// not an epoch — normalizeNewsArticle (api.js) passes it through as-is and
// the frontend parses it for display.
export function news(conid) {
  return {
    articles: [
      {
        id: `N${conid}-1`,
        providerCode: "DJNL",
        headline: "Company reports stronger-than-expected quarterly earnings",
        time: "20260809-13:45:00",
      },
      {
        id: `N${conid}-2`,
        providerCode: "BRFG",
        headline: "Analysts raise price target after product launch",
        time: "20260808-09:12:00",
      },
    ],
  };
}

export const authStatus = {
  authenticated: true,
  competing: false,
  connected: true,
  MAC: "00:00:00:00:00:00",
};

export const exchangeRates = { USD_AUD: 1.52, AUD_USD: 0.658 };

export { ACCOUNT_ID };
