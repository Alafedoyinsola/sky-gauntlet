# Sky Gauntlet: guidelines for Junie

Sky Gauntlet is a 60-second reflex game for esports event booths (Peek, Track, Last Hit).
It must run all day at a booth with no network and no staff babysitting it.
Read `README.md` first for what the game does.

## Stack: keep it this way

- Plain HTML, CSS and JavaScript ES modules. **No frameworks, no build step, no npm dependencies.**
- The game draws on one canvas with a fixed logical size of 1600×900 (`W`, `H` in `js/stages.js`). Use logical coordinates, never CSS pixels.
- `node serve.mjs` (or the **Play** run configuration) serves the game; `npm test` (the **Test** run configuration) runs the tests with Node's built-in runner.
- Node 18+ only: use `node:` imports (`import test from 'node:test'`).

## Where things live

| File | What it owns |
|---|---|
| `js/game.js` | Screens and state machine (attract → countdown → play → results → saved), input, drawing of screens |
| `js/stages.js` | The three stages: pure logic (`update`, `click`, `stats`) plus `draw(g)` |
| `js/score.js` | Scoring rules, tiers, skill profile: pure functions |
| `js/results-layout.js` | Where the results screen puts each line (pure, tested; Pro challenge has its own spacing) |
| `js/settings.js` | Operator settings, validated by `cleanSettings`; difficulty presets; CSV and backups |
| `js/store.js` | Offline leaderboard in localStorage |
| `js/operator.js` | Staff-only operator panel (Ctrl+Shift+O), built as DOM over the canvas |
| `js/card.js`, `js/qr.js`, `card.html` | Scorecard links and the offline QR encoder |
| `js/a11y.js` | Colour-blind palette (`P`) and reduced motion (`motion`) |
| `js/bot.js` | The demo and soak-test player |
| `board.html`, `js/board.js` | Second-screen booth leaderboard |

## Rules

1. **Keep logic pure and tested.** Scoring and stage rules go in plain functions that tests can call without a browser. Add or update tests in `test/` for every behaviour change, and finish with `npm test` passing.
2. **Validate everything stored or read from a link.** New settings go through `cleanSettings` with a safe default; anything decoded from a URL is re-checked. A bad value must never break the game.
3. **Booth-proof.** No `alert`/`confirm`/`prompt` (they freeze an unattended booth); use the two-click confirm pattern in `operator.js`. Every screen must still reset on idle.
4. **Accessibility.** Read colours for good/bad/best from `P` in `js/a11y.js` at draw time, never hard-coded. Colour is never the only signal: pair it with a shape or text. Gate shake, pulsing and bobbing on `motion.reduced`.
5. **Offline and private.** No network calls at runtime, no tracking, no accounts. Scores stay on the booth machine.
6. **Original content only.** No names, art or assets from existing games.
7. **Style.** Match the surrounding code: small functions, short comments that say *why*, British spelling in player-facing text ("colour").
8. **Keep WebStorm's inspection clean.** Don't add new Inspect Code warnings. If one is a false positive, suppress that single rule with a `noinspection` comment that says why.

## Finishing a task

- Run `npm test` and report the result.
- Summarise what changed, file by file, and anything you were unsure about.
- Don't commit or push; the developer reviews and commits.
