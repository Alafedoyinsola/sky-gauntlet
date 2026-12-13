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

### 4. Junie

Setup:
- Junie reads the project rules in [`.junie/guidelines.md`](../.junie/guidelines.md): the stack (no frameworks, no build step), where each part of the game lives, and the booth rules every change must keep (tests pass, settings validated, no blocking dialogs, accessible colours, offline only). The file is committed so anyone using Junie on this repo gets the same rules.
- _Licence activated: (date)._

Tasks, one entry each, kept as the work happens. Screenshots go in `docs/evidence/`.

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
