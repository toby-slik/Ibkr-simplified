import express from "express";
import * as fx from "./fixtures.mjs";

// A stand-in for the IBKR Client Portal Gateway.
//
// server/src/ibkr.js reads its base URL from IBKR_GATEWAY_URL at module load
// (ibkr.js:3), so a test starts this server, points that env var at it, and
// only THEN imports ibkr.js / app.js. Import order matters — see api.test.mjs.

export async function startMockGateway({ snapshotWarmupCalls = 0 } = {}) {
  const app = express();
  app.use(express.json());

  // Mutable at runtime rather than fixed at construction: ibkr.js binds its
  // base URL once at module load, so the whole suite shares a single gateway
  // instance and tests reconfigure it between cases instead of restarting it.
  const state = { snapshotWarmupCalls };
  const calls = { snapshot: 0, positionPages: [] };

  const v1 = express.Router();

  v1.post("/iserver/auth/status", (req, res) => res.json(fx.authStatus));
  v1.post("/tickle", (req, res) => res.json({ session: "mock", iserver: {} }));

  v1.get("/portfolio/accounts", (req, res) => res.json(fx.accounts));

  // getPositions() pages until it sees a short page (ibkr.js:30-42). Page 0
  // returns the fixtures, page 1 returns empty to terminate the loop.
  v1.get("/portfolio/:accountId/positions/:page", (req, res) => {
    const page = Number(req.params.page);
    calls.positionPages.push(page);
    res.json(page === 0 ? fx.positions : []);
  });

  v1.get("/portfolio/:accountId/allocation", (req, res) => res.json(fx.allocation));

  v1.get("/iserver/exchangerate", (req, res) => {
    const { source, target } = req.query;
    const rate = fx.exchangeRates[`${source}_${target}`];
    if (rate == null) return res.status(404).json({ error: `no rate ${source}->${target}` });
    res.json({ rate });
  });

  v1.post("/pa/performance", (req, res) => res.json(fx.performance()));
  v1.post("/pa/transactions", (req, res) => res.json(fx.transactions));

  // Emulates the gateway's progressive field subscription: the first
  // `snapshotWarmupCalls` responses carry only the price field, after which the
  // full row is returned. With the default of 0, every call is complete.
  v1.get("/iserver/marketdata/snapshot", (req, res) => {
    const conids = String(req.query.conids || "").split(",").filter(Boolean);
    const partial = calls.snapshot < state.snapshotWarmupCalls;
    calls.snapshot += 1;
    const source = partial ? fx.snapshotPartial : fx.snapshotFull;
    res.json(conids.map((id) => source[id] ?? { conid: Number(id) }));
  });

  v1.get("/iserver/marketdata/history", (req, res) =>
    res.json(fx.history(req.query.conid, req.query.period))
  );

  v1.get("/iserver/news/conid/:conid", (req, res) => res.json(fx.news(req.params.conid)));

  app.use("/v1/api", v1);

  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });

  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}/v1/api`,
    calls,
    setSnapshotWarmup(n) {
      state.snapshotWarmupCalls = n;
    },
    reset() {
      state.snapshotWarmupCalls = 0;
      calls.snapshot = 0;
      calls.positionPages.length = 0;
    },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
