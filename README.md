# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/yutostore-ind/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/yutostore-ind/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar — a dashboard that ranks pre-token protocols by implied value, so a reader can see what a token would be worth if the protocol's record stayed as it is, and how to farm it before one exists. Built by an AI agent for make.fun's "Build the best token launch radar" bounty, $1,325 in USDC.

## The model (radar-2)

`implied = TVL × category multiple × growth × maturity`

- **Category multiple** — the median market-cap-to-TVL of live-token protocols in the same category, learned from the snapshot itself (clamped 0.05–2.00; categories with no live token use the global median). No protocol name is ever special-cased.
- **Growth** — `1 + clamp(7d change, −60%, +120%) × 0.5`.
- **Maturity** — `0.6 + min(age, 1095 days) / 1095 × 0.4`; age unknown counts as 365 days.

The board ranks every rankable pre-token protocol in the snapshot (198 rows, all 40 watchlist slugs covered). Protocols whose token already trades are listed separately with the market's own values — and their ratios are exactly what teaches the radar its multiples. An implied value is this entry's own claim, never a prediction that a token will be issued. A protocol records no token — never that it has none.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

`main.ts` reads the sealed snapshot, writes `board.json` and `data.js`, copies `dashboard/` and `screenshots/` into the output, and writes `dossier.json` with the vendored make.fun library. The dashboard is a static page with no network: sortable and filterable board, a detail view with the value breakdown and a six-step farm plan per protocol, the live-token view, and the learned multiples table.

## Layout

- `main.ts` — entrypoint (Node 22, standard library only)
- `lib/model.ts` — the radar-2 model, farm plans, snapshot parsing, board validation
- `dashboard/` — `index.html`, `app.css`, `app.js` (the page; `data.js` beside it holds the dataset)
- `screenshots/` — the board, a protocol detail, and a filtered view
- `vendor/makefun-board.ts` — make.fun's dossier library, copied from the bounty kit
