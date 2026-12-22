# sealed-hammer-arena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/sadiomonro-boop/sealed-hammer-arena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/sadiomonro-boop/sealed-hammer-arena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Sealed Hammer Arena is a replayable duel arena for autonomous bots. Two bots
fight a sealed-bid delivery duel: exactly 30 orders (size 1–5 capacity units,
price ceiling 8–28 points), each bot starts each playing with 24 capacity,
delivery costs 3 points per unit, a bid is valid only above cost and at or
below the ceiling with enough capacity, the lowest valid bid wins, equal bids
go to Seat A (fixed seat priority, shown on screen), and the winner spends
capacity and earns bid − cost. The same order sequence is played twice with
the seats swapped; the higher total wins, equal totals draw. Six deterministic
built-in bots (Sprint, Marge, Taktik, Dicefix, Sniper, Vault) battle across
five engine-driven screens: live arena, replay-from-seed with a why-panel,
round-robin leaderboard, version comparison, and a developer page with JSON
duel-log export/import. Same seed + same bots = identical duel log, proven by
the large seed and log hash on the arena and replay screens. Fully offline:
no network requests, no build step, no dependencies.

## Run it

```sh
python3 -m http.server 8000 --directory game
# then open http://localhost:8000 in desktop Chrome
```

To open the app: serve the `game/` folder with any static HTTP server (above)
and open it in desktop Chrome. Pick two bots and a seed on the Arena tab and
press Play, or step order by order (space = play/pause, ←/→ = step). The
Replay tab reopens any finished duel from its seed; the Leaderboard tab runs
the round-robin; Version compare pits two tunings of one bot against the same
three opponents on the same seeds; the Developer tab documents the bot
interface and exports/imports the full duel log as JSON.

## Bot interface

A bot is a JavaScript function wrapped by `defineBot(name, tagline, colour,
decide)`. On each order, `decide(state)` receives only what that bot may see
— `orderIndex`, `ordersLeft`, `size`, `ceiling`, `cost`, its own remaining
`capacity` and `score`, its `seat` (`'A'` wins ties), and a deterministic
`rng` stream seeded by the duel — never the opponent's sealed bid. It returns
one integer bid in points, or `null` to pass.

## How to add a bot

Write your strategy in `game/reference-bots.js` with `defineBot(...)` (see
Sprint, Marge, Taktik and Dicefix there), add it to the `REFERENCE_BOTS` list,
and reload: it appears in the arena and replay pickers and joins the
round-robin leaderboard. Keep it deterministic — use `state.rng`, never
`Math.random` or the clock — so duels replay exactly from their seed.

Screens: Arena (live duel, play/pause/step), Replay (from seed, why-panel,
large seed + log hash), Leaderboard (round-robin, both seat orders, 3/1/0
league points), Version compare (X vs Y, same opponents and seeds, changed
orders listed), Developer (interface + JSON log export/import).

Source layout: `game/bot-interface.js` (contract + bid validation),
`game/duel-engine.js` (seeded orders, settle, run duel), `game/duel-log.js`
(canonical log, hash, export/import), `game/reference-bots.js`,
`game/leaderboard.js` (round-robin), `game/version-compare.js`, and
`game/app.js` (the five screens). `main.ts` (Node 22) copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` via
`buildDossier` from `vendor/makefun-game.ts`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
