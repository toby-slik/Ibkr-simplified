# IBKR Simplified

A beginner-friendly view of your Interactive Brokers portfolio: holdings,
winners/losers, allocation pie charts, and per-stock detail with a price
chart and key stats (P/E, EPS, 52-week range, dividend yield).

This is a presentation layer — portfolio data comes live from your own IBKR
account via IBKR's official Client Portal Gateway. The app does not persist
portfolio data, and no IBKR credentials touch it (you log in directly on
IBKR's own page). If you enable the optional AI summary, recent news headlines
and their public metadata are sent to Gemini and the result is cached in server
memory for five minutes; account IDs, balances, and positions are not sent.

## 1. Run IBKR's Client Portal Gateway

The gateway is IBKR's own local program that this app talks to. You need it
running and you need to be logged in through it.

1. Download the Client Portal Gateway from IBKR:
   https://www.interactivebrokers.com/en/trading/ib-api.php#client-portal-api
   (look for "Client Portal API" / `clientportal.gw.zip`).
2. Unzip it somewhere, e.g. into `clientportal.gw/` in this repo (already
   git-ignored).
3. Start it:
   - Windows: `bin\run.bat root\conf.yaml`
   - Mac/Linux: `bin/run.sh root/conf.yaml`
     cd clientportal.gw
     bin\run.bat root\conf.yaml
4. Open **https://localhost:5000** in your browser. You'll get a security
   warning because the gateway uses a self-signed certificate — this is
   expected for a local-only connection; accept it and continue.
5. Log in with your IBKR username/password and complete 2FA (IBKR Mobile
   push notification).
6. Leave that browser tab and the gateway process running. The session
   lasts about 24 hours; when it expires, just repeat steps 4–5.

## 2. Start the backend

To enable the AI news summary, copy `.env.example` to `.env` in the project
root and add your Gemini API key. The key is read only by the backend and is
never sent to the browser. Without it, the rest of the dashboard still works
and the AI section explains that it is not configured.

```bash
cd server
npm install
npm run dev
```

Runs on http://localhost:4000. It proxies the Client Portal Gateway
(https://localhost:5000) and keeps your session alive with a periodic
`/tickle` ping.

## 3. Start the frontend

```bash
cd web
npm install
npm run dev
```

Runs on http://localhost:5173 and opens the dashboard. If the gateway isn't
logged in, you'll see a banner linking back to https://localhost:5000.

## Project structure

- `server/` — Express backend, wraps IBKR's Client Portal Web API into a few
  simple REST routes (`/api/positions`, `/api/allocation`, `/api/performance`,
  `/api/quote/:conid`, `/api/history/:conid`).
- `web/` — React (Vite) frontend. Dashboard shows totals, winners/losers,
  allocation pie charts, and a holdings table. Clicking a holding opens a
  stock detail page with a price chart (switchable period) and key stats.
- The AI news summary sends only normalized news headlines and their public
  metadata to Gemini. It does not send account IDs, balances, or positions.

## Notes

- P/E ratio and EPS come directly from IBKR's own market data fields — no
  third-party API or key needed.
- Values reflect whatever account is first returned by
  `/portfolio/accounts`. If you have multiple IBKR accounts, that's the one
  currently shown.

## Development

You don't need the IBKR gateway running to lint or run the test suite —
both packages test against a mock gateway instead, so you can work on this
project without an IBKR account at hand.

Lint the whole repo from the root:

```bash
npm ci
npm run lint
```

Test and build the frontend:

```bash
cd web
npm ci
npm test
npm run build
```

Test the backend:

```bash
cd server
npm ci
npm test
```

The backend tests stand in `server/test/mock-gateway.mjs` for the real IBKR
Client Portal Gateway — it's a small Express server that answers the same
endpoints `server/src/ibkr.js` calls, using fixture data from
`server/test/fixtures.mjs`. This is what makes the suite runnable in CI,
where there's no gateway and no real IBKR session at all.
