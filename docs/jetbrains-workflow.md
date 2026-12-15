# How Sky Gauntlet was built with JetBrains tools

A running log of where JetBrains tools did real work on this project, kept as
the work happens so the final write-up is based on evidence, not memory.
Screenshots referenced here live in `docs/evidence/`.

## Tools

- **WebStorm 2026.3.1**: the IDE for the whole project.
- **Claude Code plugin for JetBrains**: the AI coding agent working inside WebStorm's project.
- **Junie**: JetBrains' AI coding agent, set up with project rules in `.junie/guidelines.md`; tasks are logged below once the All Products Pack is active.

## Log

### 1. Project setup in WebStorm
- Opened the project in WebStorm and committed the shared project settings (`.idea/`), so anyone who clones the repo gets the same setup. Personal files (`workspace.xml`, shelf, usage statistics) are git-ignored.
- Added two shared **npm run configurations**: **Play** (`npm start`, the zero-dependency local server) and **Test** (`npm test`, Node's built-in test runner). Booth staff can start the game with one click, without a terminal.
- Commit: `815b742`.

### 2. Running and testing from the IDE
- Ran the game from the **Play** configuration and a single test from the editor's gutter run icon; it passed.
- Ran the full suite from the **Test** configuration: all tests passed.

### 3. Code inspection pass
Ran **Code → Inspect Code → Whole project** (Project Default profile), exported the results as XML from the Problems panel, then worked through every group.

| | Before | After |
|---|---|---|
| Warnings | 26 (21 CSS, 5 JavaScript) | 0 |
| Weak warnings | 15 | 2 |
| Grammar errors | 6 | 0 |
| Typos | 28 | 22, all words now in the shared project dictionary |

What the inspection caught, and what we did about it:

- **Unhandled promises** (`JSIgnoredPromiseFromCall`): `exitFullscreen()` in the game and the leaderboard, and `AudioContext.resume()`, could reject with nobody listening. Each now has a `.catch`.
- **Type mismatches** (`JSCheckFunctionSignatures`, 8): the scorecard page's image helper could hand `null` to `URL.createObjectURL`. It now has a JSDoc return type and rejects with a readable message, which the Save button shows. The bot's last-hit target list got a JSDoc type, so WebStorm stops guessing its units are `bigint`s.
- **Unresolved references**: Chrome's non-standard `performance.memory` is now read through one typed helper; `serve.mjs` imports `process` and `createServer` explicitly, and the project enables WebStorm's Node.js core library (`.idea/jsLibraryMappings.xml`).
- **Dead code** (`JSUnusedGlobalSymbols`): removed the unused `store.clearAll()` and the operator panel's unused `close` export. The `window.__game` debug hook is kept on purpose and marked as such.
- **Redundant local variable**: inlined.
- **Grammar** (Grazie): "score card" became "scorecard" throughout, and one README phrase was reworded.
- **Typos**: the favicon moved from an inline data URL (which produced nonsense words like `Csvg`) to `favicon.svg`; genuine words (`lerp`, `juke`, `skyg`, the author's name) went into a shared project dictionary, `.idea/dictionaries/project.xml`.
- **Kept, with a reason**: the 21 "CSS selector never used" warnings are false positives, because those classes are applied from JavaScript (`className: 'op-card'`), which the CSS inspection can't follow. Each rule carries a `noinspection` comment saying so, rather than switching the check off for the whole project. The QR encoder's bitwise maths is suppressed the same way, since Galois-field arithmetic is bitwise by definition.

The remaining 2 weak warnings and 22 typos were reported before WebStorm had reloaded the new dictionary and library files from disk.

### 4. Coverage and profiling pass (13 December 2026)

Two shared run configurations, **Coverage (npm run coverage)** and **Profile soak test (npm run profile)**, were added in `.idea/runConfigurations/` and run from WebStorm's Run menu (screenshots: `docs/evidence/webstorm-coverage-*.jpg`, `webstorm-profile-soak.jpg`). WebStorm's own "Run with Coverage" and "Run with Profiler" are greyed out for npm-script configurations, so both use Node's built-in tools through the scripts; WebStorm runs them and shows the output.

**Coverage.** Lines covered went from 81% to 100% across the modules the tests load:

| File | Lines before | Lines after |
|---|---|---|
| `stages.js` | 66.6% | 100% |
| `card.js` | 58.5% | 100% |
| `gamepad.js` | 45.7% | 100% |
| `qr.js` | 96.1% | 100% |
| all files | 81.1% | 100% (branches 94.6%, functions 98.7%) |

The gaps were the drawing code and controller polling. Six tests were added in `test/draw.test.js` (24 to 30 tests):
- Every stage is drawn every frame of full bot runs against a fake canvas that **throws on NaN or Infinity**, because a real canvas silently draws nothing for those.
- Colour-blind mode really changes the colours drawn, the strike zone always gets stripes, and reduced motion really stops the Track brackets spinning.
- Scorecards draw with and without today's field to compare against; QR codes draw one square per dark module.
- Controllers: a held button fires once, two pads add up, an analogue trigger past halfway counts, and unplugging stops input.

To check the tests are not just running lines, five bugs were planted one at a time (a NaN radius, missing stripes, a hard-coded red, spinning under reduced motion, repeating held buttons). Each one failed a test, and the code was restored.

Not covered: `game.js`, `operator.js`, `board.js`, `audio.js` and `cardpage.js` need a browser page, so they are checked in the browser instead (see the frame-rate check below and the earlier in-browser checks).

**Profiling: game logic.** A CPU profile of the 500-run soak simulates 1,875,000 frames in about 2.1 s: roughly 1 µs of game logic per frame, against a 16.7 ms budget at 60 fps. The biggest cost is the bot, which only drives the demo and tests.

**Profiling: the QR encoder (a real fix).** Timing the save step showed that building one scorecard QR code took **92 ms** (128 ms the first time) on this machine, enough to freeze the screen for several frames every time a player saved. The profile put 83% of that in one line of the mask-scoring code, which built an 11-character string for every grid position (about 33,000 throwaway strings per code). It now uses an 11-bit number sliding along each row. Before the change, the encoder's output for 400 different links was saved; afterwards all 400 were **identical**, and one code takes **4.9 ms** (23 ms the first time): 19 times faster.

**Profiling: real frame rate.** `media/perf.mjs` runs the game's soak mode in Edge for 90 seconds, once at normal speed and once with the CPU slowed 4x through DevTools, standing in for a cheap booth laptop. The test machine has an Intel HD 4000 (integrated graphics from 2012) and a 40 Hz display.

| CPU | Average fps | Frame time (median / 99th percentile) | Game code per frame (median / 99th percentile) | Frames over 50 ms |
|---|---|---|---|---|
| normal | 39.8 | 25.1 / 25.3 ms | 0.9 / 3.8 ms | 1 |
| 4x slower | 39.4 | 25.1 / 25.3 ms | 0.9 / 14.3 ms | 6 |

The game drew every frame the display could show, even with the CPU slowed 4x. The few long frames all fell on the first time a screen appeared (boot, first countdown, first results, first save), as the browser compiled code and loaded fonts and audio for it. Six more rounds at 4x game speed had no frame over 20 ms, so it needs no fix: attract mode warms everything up before the first player arrives. (A first attempt measured a flat 25 ms and exactly 1 s frames at 4x; that turned out to be Windows throttling a browser window it thought was covered, so those runs use flags that turn it off.)

**Balance check: a bot simulation, not player data (15 December 2026).** `media/balance.mjs` plays 200 seeded runs at each of seven bot skill levels on every difficulty (4,200 runs, about 18 seconds) and counts which tier each run lands in. The bot's skill sets its reaction time: at 0.4 it reacts in 0.5 to 1.1 s, at 1.0 in 0.19 to 0.43 s. Standard difficulty:

| Bot skill | Median score | Rookie | Contender | Pro | Elite | Legend |
|---|---|---|---|---|---|---|
| 0.40 | 6,179 | 0% | 100% | 0% | 0% | 0% |
| 0.55 | 7,820 | 0% | 68% | 32% | 0% | 0% |
| 0.70 | 9,343 | 0% | 0% | 99% | 2% | 0% |
| 0.85 | 10,739 | 0% | 0% | 36% | 65% | 0% |
| 1.00 | 11,827 | 0% | 0% | 1% | 94% | 6% |
| 1.15 | 12,837 | 0% | 0% | 0% | 28% | 72% |
| 1.30 | 13,632 | 0% | 0% | 0% | 0% | 100% |

Scores rise steadily with skill and each tier takes about one skill step, so no tier is out of reach or handed to everyone. Casual lifts every median by about 1,100 points and Pro lowers it by about 1,100 to 1,400, roughly one tier each way, as intended. The bot aims perfectly, so people score well below a bot with the same reaction time. A small real test bore that out: four first-time players on the same day scored 4,115, 3,253, 3,248 and 371, all Rookie, against 6,179 for the slowest bot. I kept the thresholds on purpose: Legend should be a real achievement at a pro-esports booth, and four runs are too few to re-tune on.

### 5. Junie

Setup:
- Junie reads the project rules in [`.junie/guidelines.md`](../.junie/guidelines.md): the stack (no frameworks, no build step), where each part of the game lives, and the booth rules every change must keep (tests pass, settings validated, no blocking dialogs, accessible colours, offline only). The file is committed so anyone using Junie on this repo gets the same rules.
- Licence activated 14 December 2026: the All Products Pack from the hackathon, in WebStorm 2026.3.1. Junie runs inside the bundled Air plugin (the **Agent Sessions** tool window, Alt+2) with JetBrains AI as its provider.

Tasks, one entry each, kept as the work happens. Screenshots go in `docs/evidence/`.

#### 14 December 2026: Pro challenge mode

- **Asked:**
  > Add a "Pro challenge" mode to Sky Gauntlet.
  > - Operator panel (js/operator.js): a new "Pro challenge" section where staff can switch it on and enter a featured player's name (max 16 chars) and their three stage scores (Peek, Track, Last Hit; whole numbers 0-9999).
  > - Store these in settings (js/settings.js) and validate them in cleanSettings with safe defaults (off, empty name, zeros), like the existing fields.
  > - When it is on: the title screen shows "Beat &lt;name&gt;: &lt;total&gt; pts", and the results screen shows a "You vs &lt;name&gt;" row per stage plus the total, marking each one won or lost with text as well as colour (use P from js/a11y.js).
  > - When it is off, nothing on screen changes.
  > - Add tests in test/ for the validation and for the won/lost comparison, and keep npm test passing.
  > - Do not commit.
- **Junie's session:** [junie-1-session.jpg](evidence/junie-1-session.jpg), the Agent Sessions window with the changed files listed.
- **What it changed** (7 files, +95 / -8 by git's count):
  - `js/settings.js`: five new fields with defaults; `cleanSettings` keeps the switch only when it is exactly `true`, strips control characters from the name and cuts it to 16, and clamps each score to a whole number from 0 to 9999.
  - `js/score.js`: `compareChallenge()`, a pure function returning won / tie / lost for each stage and the total. A tie does not beat the featured player.
  - `js/operator.js`: the "Pro challenge" section (switch, name, three scores), filled from and saved through `cleanSettings`.
  - `js/game.js`: the title line, the total and per-stage "You vs" rows on results labelled WON, LOST or LOST (TIE), drawn in `P.good` / `P.bad` so colour-blind mode applies; the screen-reader announcement includes the outcome. Rows only move when the mode is on.
  - `test/settings.test.js`, `test/logic.test.js`: 3 new tests (validation, stored values revalidated on load, the comparison), and the backup round-trip now carries the new fields.
  - `README.md`: one line under Operator settings.
- **What I checked:** read the whole diff against `.junie/guidelines.md` (no frameworks, no dialogs, validation through `cleanSettings`, text plus colour, British spelling). Played it in Edge with the bot in two set-ups:
  - featured scores below the bot's: all WON ([title](evidence/junie-1-title.png), [results](evidence/junie-1-results-won.png), [operator panel](evidence/junie-1-operator.png));
  - a mix, in colour-blind mode: LOST, WON, LOST and LOST overall, in orange and white ([results](evidence/junie-1-results-lost-colourblind.png)).
  No console errors in either.
- **What I changed or rejected:** nothing rejected. I removed a trailing blank line Junie left at the end of `test/settings.test.js`, which Junie itself suggested as the next step. The "You vs" rows sat close to the next stage heading; fixed in the next task.
- **Tests:** `npm test`: 33 pass, 0 fail (30 before).
- **Commit:** `76caaae`

#### 15 December 2026: Pro challenge results spacing

The follow-up to the first task: its "You vs" rows sat almost on top of the next stage heading.

- **Asked:**
  > Task: fix the crowded results screen when Pro challenge mode is on.
  >
  > Problem (see docs/evidence/junie-1-results-lost-colourblind.png): in drawResults() in js/game.js, when Pro challenge is on,
  > - each stage's "You vs &lt;name&gt;: ... · WON/LOST" line (drawn at y + 96) sits almost directly on top of the next stage's name (rows are 130 px apart), and
  > - the total "You vs &lt;name&gt;" line at y=360 is squeezed just under the "Skill comparison starts once 3 people have played today" note at y=336.
  >
  > What I want:
  > 1. With Pro challenge on, leave clear space between every line of text in the left column: at least 14 px between the bottom of one line and the top of the next, using the font sizes already in the code.
  > 2. Keep everything in the left column (x 120 to 760) and above y = 830, so nothing collides with the tag panel or the bottom of the 1600x900 canvas.
  > 3. With Pro challenge off, the results screen must look exactly as it does today (same y positions).
  > 4. Don't change font sizes, colours, wording or any other screen.
  > 5. If it is practical, add a small test in test/ that fails if the Pro challenge rows overlap (for example by checking the y positions the layout uses). If that would need a big refactor, skip it and say why.
  > 6. Run npm test and make sure every test passes. Follow .junie/guidelines.md.
  >
  > When you finish, list the new y positions you chose and why.
- **Junie's session:** [junie-2-session.jpg](evidence/junie-2-session.jpg), with its summary and the three changed files.
- **What it changed** (3 files):
  - `js/results-layout.js` (new): `resultsLayout(challenge)`, a pure function returning every y position the results screen uses. With the mode off it returns the old numbers exactly; with it on, the heading and big score move up, rows are 150 px apart (was 130) and start at 430, so the last line ends by y = 828.
  - `js/game.js`: `drawResults()` reads its positions from the layout. The "You vs" lines get a `maxWidth` of the column, so even a 16-character name can never spill into the tag panel; the tier badge moves 20 px left to stay clear of the score.
  - `test/results-layout.test.js` (new): 2 tests. One checks that every pair of neighbouring lines in Pro mode is at least 14 px apart, with and without the skill note, and that everything stays above y = 830; the other pins the non-Pro positions so the normal screen can't drift.
- **What I checked:** read the diff against `.junie/guidelines.md`: logic pulled into a pure, tested function, no colours or wording changed, `P` still used for WON / LOST. Played it in Edge:
  - the same set-up as the "before" shot, colour-blind mode, bot run: [before](evidence/junie-1-results-lost-colourblind.png), [after](evidence/junie-2-after-colourblind.png);
  - a real run nobody played, left to settle so the tier badge shows, with the longest allowed name ("Sixteen Char Pro"): [after](evidence/junie-2-after-long-name.png).
  No console errors.
- **What I changed or rejected:** nothing rejected. I added the one-line header comment every other module has to `js/results-layout.js`, and final newlines to both new files.
- **Tests:** `npm test`: 35 pass, 0 fail (33 before).
- **Commit:** `2e462ab`

<!-- Copy this block for each Junie task.
#### (date): (task in a few words)
- **Asked:** the prompt, word for word.
- **Junie's plan:** the steps it proposed (screenshot: `docs/evidence/junie-(n)-plan.png`).
- **What it changed:** files and a one-line summary each.
- **What I changed or rejected:** and why.
- **Tests:** `npm test` result after the task.
- **Commit:** (hash)
-->

## Features built so far (for context)

| Commit | What |
|---|---|
| `4e75030` | The game: Peek, Track, Last Hit, offline second-screen leaderboard |
| `fdcacc6` | Polish: particles, screen shake, tiers, results count-up |
| `1988411` | Operator settings panel, difficulty presets, score export and backups, controller support |
| `85aaae5` | Skill profile, scannable scorecards, built-in QR encoder |
