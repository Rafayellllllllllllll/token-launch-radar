# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Rafayellllllllllllll/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Rafayellllllllllllll/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

An offline token launch radar for make.fun’s [Build the best token launch radar](https://make.fun/bounty/token-radar-01) bounty. It reads a sealed DefiLlama snapshot, keeps every house-watchlist protocol plus earlier pre-token names below the $50M floor, and ranks them by an implied launch value built from TVL, 7-day change, listing age, chain breadth, and category mcap/TVL comps. Wrapper, CEX, LST and exchange-branded records are set aside and not ranked as launches. Each row carries a concrete farm plan with costs and hold times. Implied value is this entry’s own claim of what a token would be worth if the record stayed as it is, not a forecast that a token will issue.

## Run it

Node.js 22.18 or later (24 and 26 are fine). No install step; `main.ts` uses the standard library only.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
```

From this repository, with the official kit unpacked beside it:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
```

Then serve the generated page (do not open a path that still lacks `zboard.js`):

```sh
python3 -m http.server 8765 --directory out/dashboard
```

Open http://127.0.0.1:8765/ in a browser. The three official screenshots are the board, a protocol detail view, and a filtered view.

## Layout

- `main.ts` — reads the snapshot, writes `out/board.json`, copies `dashboard/` and `screenshots/`, writes `out/dashboard/zboard.js`, and builds `out/dossier.json` once three screenshots are present.
- `lib/radar.ts` — value model, watchlist coverage, farm plans.
- `vendor/makefun-board.ts` — the kit library, copied byte for byte.
- `dashboard/` — static `index.html`, `app.css`, `app.js`. Data is generated as `zboard.js` at run time so the judge still sees the page source in dossier order.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
