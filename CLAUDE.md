# Ibkr-simplified — working notes for agents

A beginner-friendly IBKR portfolio dashboard. Two independent packages, no
workspace tooling:

- `server/` — Node ESM + Express 4, proxies IBKR's Client Portal Gateway. Port 4000.
- `web/` — React 18 + Vite 5 + react-router + recharts. Port 5173, proxies `/api` to 4000.

A root `package.json` exists **only** to hold shared lint tooling. Do not add
runtime dependencies to it.

## Before you open a PR

Run all four. CI runs exactly these:

```
npm ci && npm run lint          # from the repo root
cd web    && npm ci && npm test && npm run build
cd server && npm ci && npm test
```

## Branching

- Base every PR on **`agent-branch`**, never `main`. `main` is the stable branch
  and is only updated by a periodic promotion PR.
- Branch naming: `agent/claude/<task-id>`.

## Hard rules

- **ESM only.** Both packages are `"type": "module"`. No `require`, no CommonJS.
- **No TypeScript.** Plain `.js` / `.jsx`. Do not introduce a build step for the
  server or a type checker for either package.
- **Never commit `clientportal.gw/`.** It is IBKR's vendored gateway, gitignored,
  and must stay that way.
- **This repository is public, and so are its Actions logs.** Never print account
  IDs, balances, positions, or anything from a real IBKR session. Test fixtures
  use the scrubbed account `DU0000000`.
- **Never put IBKR credentials in the repo, in Actions secrets, or in a workflow.**
- Preserve the explanatory comments in `server/src/ibkr.js` and
  `server/src/routes/api.js`. They record IBKR quirks that are expensive to
  rediscover — field codes, the pagination cutoff, why returns come from
  `cps.returns` rather than diffed NAV.

## Testing

- `server/` uses `node:test`. `web/` uses Vitest.
- **The IBKR gateway is never available in CI.** `server/src/ibkr.js` reads its
  base URL from `IBKR_GATEWAY_URL` (line 3), so tests point it at
  `server/test/mock-gateway.mjs` instead.
- `ibkr.js` binds that URL **at module load**, so a test must start the mock and
  set the env var *before* importing anything that pulls in `ibkr.js`. See the
  dynamic import in `server/test/api.test.mjs`.
- Test the route handlers through HTTP rather than exporting internals.
  `normalizePerformance`, `normalizePosition` and `parseIbkrNumber` are
  deliberately module-private.
- Fixtures in `server/test/fixtures.mjs` generate dates relative to today,
  because `normalizePerformance` derives its YTD cutoff from
  `new Date().getFullYear()` (`api.js:139`). Do not hard-code dates — the suite
  would pass now and fail in January.
- `cachedAccount` (`api.js:17`) is module-level state that persists for the life
  of the process. Tests must not assume a clean slate between cases.

## Known issue — do not "fix" silently

`getSnapshot` (`server/src/ibkr.js:89-113`) polls up to 4 times to let the
gateway finish subscribing to fields. Its exit condition is:

```js
data.every((row) => fields.some((f) => f in row))
```

`fields.some(...)` means polling stops as soon as **any one** requested field is
present. Field 31 (last price) almost always arrives first, so in practice the
loop exits after a single call and the "keep the richest response" tracking above
it rarely does anything. Changing `some` to `every` would make it poll until all
eight fields arrive — but instruments that legitimately lack a P/E or dividend
yield would then always burn the full 4 attempts plus ~2.1s of sleeps.

Both current behaviour and the gap are pinned by tests in
`server/test/api.test.mjs`. If you have a view on the right fix, raise it in the
PR rather than changing it as a drive-by.

## Style

- Double quotes, 2-space indent, semicolons. Match surrounding code.
- Comments explain *why*, not *what*. The existing ones are a good model.
- No new dependencies without saying why in the PR description.
