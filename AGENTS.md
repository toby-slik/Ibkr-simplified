# Ibkr-simplified — working notes for agents

See [CLAUDE.md](./CLAUDE.md). Both files are kept identical in substance; this
one exists because Codex reads `AGENTS.md` and Claude Code reads `CLAUDE.md`.
**If you change one, change the other.**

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

## Hard rules

- **ESM only.** Both packages are `"type": "module"`. No `require`, no CommonJS.
- **No TypeScript.** Plain `.js` / `.jsx`.
- **Never commit `clientportal.gw/`.** IBKR's vendored gateway, gitignored.
- **This repository is public, and so are its Actions logs.** Never print account
  IDs, balances, positions, or anything from a real IBKR session. Fixtures use
  the scrubbed account `DU0000000`.
- **Never put IBKR credentials in the repo, in Actions secrets, or in a workflow.**
- Preserve the explanatory comments in `server/src/ibkr.js` and
  `server/src/routes/api.js` — they record IBKR quirks that cost real time to
  rediscover.

## Testing

- `server/` uses `node:test`. `web/` uses Vitest.
- **The IBKR gateway is never available in CI.** `server/src/ibkr.js` reads its
  base URL from `IBKR_GATEWAY_URL` (line 3); tests point it at
  `server/test/mock-gateway.mjs`.
- `ibkr.js` binds that URL **at module load** — start the mock and set the env
  var *before* importing anything that pulls in `ibkr.js`.
- Drive route handlers over HTTP; `normalizePerformance`, `normalizePosition`
  and `parseIbkrNumber` are deliberately module-private.
- Fixtures generate dates relative to today, because the YTD cutoff comes from
  `new Date().getFullYear()` (`api.js:139`). Never hard-code dates.
- `cachedAccount` (`api.js:17`) is process-lifetime state; tests must not assume
  a clean slate.

## Review guidance

When reviewing a PR here, weight these heavily:

1. Correctness of the IBKR data handling — currency conversion, TWR vs. raw NAV,
   the status-letter prefixes on price fields.
2. Anything that would leak account data into a public log.
3. New dependencies, CommonJS creeping in, or TypeScript.
4. Tests that hard-code dates or assume gateway availability.

Style nits are low value here; the lint config is the arbiter.

## Known issue — do not "fix" silently

`getSnapshot` (`server/src/ibkr.js:89-113`) exits its polling loop via
`data.every((row) => fields.some((f) => f in row))`. Because `some` matches on a
single field, and field 31 arrives first, the loop almost always exits after one
call — making the retry and "richest response" logic largely inert. Switching to
`every` would fix that but would cost ~2.1s of sleeps for instruments that
legitimately lack some fields. Current behaviour and the gap are both pinned by
tests. Raise it in the PR rather than changing it as a drive-by.

## Style

- Double quotes, 2-space indent, semicolons. Match surrounding code.
- Comments explain *why*, not *what*.
- No new dependencies without justifying them in the PR description.
