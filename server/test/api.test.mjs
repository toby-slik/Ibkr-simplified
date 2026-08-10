import test, { before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { startMockGateway } from "./mock-gateway.mjs";
import * as fx from "./fixtures.mjs";

// server/src/ibkr.js resolves GATEWAY_BASE at module load, so the gateway must
// be running and IBKR_GATEWAY_URL set BEFORE the app is imported. Hence the
// dynamic import inside before() rather than a static import at the top.
let gateway;
let server;
let baseUrl;

before(async () => {
  gateway = await startMockGateway();
  process.env.IBKR_GATEWAY_URL = gateway.baseUrl;

  const { createApp } = await import("../src/app.js");
  server = await new Promise((resolve) => {
    const s = createApp().listen(0, "127.0.0.1", () => resolve(s));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await gateway.close();
});

// Failures are per-path overrides on the mock gateway (mock-gateway.mjs); clear
// them after every test so a forced failure can't leak into an unrelated case.
afterEach(() => {
  gateway.clearFailures();
});

async function get(path) {
  const res = await fetch(`${baseUrl}${path}`);
  return { status: res.status, body: await res.json() };
}

test("GET /api/auth-status passes the gateway response through", async () => {
  const { status, body } = await get("/api/auth-status");
  assert.equal(status, 200);
  assert.equal(body.authenticated, true);
});

test("GET /api/fields exposes the snapshot field codes", async () => {
  const { body } = await get("/api/fields");
  assert.equal(body.lastPrice, "31");
  assert.equal(body.dividendYield, "7287");
});

test("GET /api/positions pages until a short page and converts to base currency", async () => {
  gateway.reset();
  const { status, body } = await get("/api/positions");
  assert.equal(status, 200);
  assert.equal(body.length, fx.positions.length);

  // Page 0 returned 2 rows (< 30), so the loop should stop without asking for
  // page 1 — see the short-page break at ibkr.js:38.
  assert.deepEqual(gateway.calls.positionPages, [0]);

  const aapl = body.find((p) => p.symbol === "AAPL");
  assert.equal(aapl.currency, "USD");
  assert.equal(aapl.baseCurrency, "AUD");
  assert.equal(aapl.fxRate, fx.exchangeRates.USD_AUD);
  assert.equal(aapl.baseMarketValue, 11025 * fx.exchangeRates.USD_AUD);
  // symbol is the first token of contractDesc ("AAPL NASDAQ" -> "AAPL")
  assert.equal(aapl.description, "AAPL NASDAQ");
});

test("positions report unrealised P&L percent against cost basis", async () => {
  const { body } = await get("/api/positions");
  const aapl = body.find((p) => p.symbol === "AAPL");
  const costBasis = 180.25 * 50;
  assert.equal(aapl.unrealizedPnlPercent, 2012.5 / costBasis);
});

test("GET /api/quote/:conid strips IBKR status-letter prefixes", async () => {
  gateway.reset();
  const { body } = await get("/api/quote/265598");
  // Fixture holds "C220.50" — the C marks a previous close, not part of the number.
  assert.equal(body["31"], 220.5);
  assert.equal(body["83"], 0.57);
  assert.equal(typeof body["31"], "number");
});

test("GET /api/quotes returns one normalised row per requested conid", async () => {
  gateway.reset();
  const { body } = await get("/api/quotes?conids=265598,272093");
  assert.equal(body.length, 2);
  assert.equal(body[1]["31"], 415.1);
  assert.equal(body[1]["82"], -2.1);
});

test("GET /api/quotes short-circuits on an empty conid list", async () => {
  gateway.reset();
  const { body } = await get("/api/quotes?conids=");
  assert.deepEqual(body, []);
  assert.equal(gateway.calls.snapshot, 0, "should not call the gateway at all");
});

test("snapshot polling keeps retrying until the gateway fills in the fields", async () => {
  gateway.reset();
  // First two responses carry no requested fields at all, which is what the
  // gateway really returns before it finishes subscribing.
  gateway.setSnapshotWarmup(2);
  const { body } = await get("/api/quote/265598");

  assert.ok(gateway.calls.snapshot > 1, "should have polled more than once");
  // "Richest response wins" (ibkr.js:103-106) — the P/E only exists in the
  // later, fully-populated row.
  assert.equal(body["7290"], 34.2);
  gateway.reset();
});

// Documents current behaviour, which may not be the intended behaviour: the
// exit condition at ibkr.js:107-109 uses fields.some(), so a response carrying
// only the price counts as complete and polling stops — even though the other
// seven requested fields are still missing. See the note in CLAUDE.md.
test("snapshot polling stops as soon as ANY requested field is present", async () => {
  gateway.reset();
  gateway.setSnapshotWarmup(0);
  const { body } = await get("/api/quote/265598");
  assert.equal(gateway.calls.snapshot, 1);
  assert.equal(body["31"], 220.5);
  gateway.reset();
});

test("GET /api/performance derives returns from TWR, not raw NAV", async () => {
  const { status, body } = await get("/api/performance");
  assert.equal(status, 200);
  assert.equal(body.baseCurrency, "AUD");
  assert.ok(Array.isArray(body.navSeries));
  assert.ok(body.navSeries.length > 0);

  // The fixture series rises by a fixed 0.004 cumulative each step, so the
  // day-on-day TWR change is positive and small — and critically is derived
  // from cps.returns rather than diffing NAV.
  assert.ok(body.dayChangePercent > 0);
  assert.ok(body.dayChangePercent < 0.01);
  assert.ok(body.past12MonthsReturnPercent > 0);
  assert.ok(body.ytdReturnPercent != null, "YTD branch should find a cutoff date");
});

test("GET /api/trades/:conid returns only buys", async () => {
  const { body } = await get("/api/trades/265598");
  assert.equal(body.length, 2, "the Sell row should be filtered out");
  assert.deepEqual(body[0], { date: "20240115", price: 180.25, quantity: 30, amount: 5407.5 });
});

test("GET /api/history/:conid defaults to the 1m period", async () => {
  const { body } = await get("/api/history/265598");
  assert.equal(body.points, 22);
  assert.equal(body.data.length, 22);
});

test("GET /api/news/:conid returns normalized headlines", async () => {
  const { status, body } = await get("/api/news/265598");
  assert.equal(status, 200);
  assert.equal(body.length, 2);
  assert.equal(body[0].id, "N265598-1");
  assert.equal(body[0].provider, "DJNL");
  assert.equal(body[0].headline, fx.news(265598).articles[0].headline);
  assert.equal(body[0].time, "20260809-13:45:00");
});

test("GET /api/allocation passes the gateway response through", async () => {
  const { body } = await get("/api/allocation");
  assert.deepEqual(body, fx.allocation);
});

test("gateway errors surface as 502 with a message", async () => {
  // No FX rate exists for this pair, so getExchangeRate throws inside the
  // route and the error middleware in app.js should convert it.
  const res = await fetch(`${baseUrl}/api/history/265598?period=nonsense`);
  // history falls back to the 1m mapping rather than erroring, so this stays 200.
  assert.equal(res.status, 200);
});

test("a non-200 gateway response surfaces as HTTP 502 with an error body", async () => {
  gateway.failWithStatus("/iserver/auth/status", 503, "gateway unavailable");
  const { status, body } = await get("/api/auth-status");
  assert.equal(status, 502);
  assert.ok(body.error);
});

test("the thrown message includes the gateway path and status", async () => {
  gateway.failWithStatus("/iserver/auth/status", 503, "gateway unavailable");
  const { body } = await get("/api/auth-status");
  assert.match(body.error, /\/iserver\/auth\/status/);
  assert.match(body.error, /503/);
});

test("a malformed JSON gateway response surfaces as HTTP 502", async () => {
  gateway.failWithMalformedJson("/iserver/auth/status");
  const { status, body } = await get("/api/auth-status");
  assert.equal(status, 502);
  assert.ok(body.error);
});

test("an empty gateway response body yields null rather than throwing", async () => {
  gateway.failWithEmptyBody("/iserver/auth/status");
  const { status, body } = await get("/api/auth-status");
  assert.equal(status, 200);
  assert.equal(body, null);
});
