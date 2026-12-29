# Junie wrote it. WebStorm checked it. I decided what shipped.

**AI workflow story for the Cloud9 × JetBrains "Sky's The Limit" hackathon.**

Sky Gauntlet is a 60-second reflex game for esports event booths. I built it alone, directing AI coding agents, with WebStorm 2026.3.1 as the IDE.

[Play it](https://alafedoyinsola.github.io/sky-gauntlet/) · [Demo video](https://youtu.be/E9dNbb42G3Y) · [Full evidence log](docs/jetbrains-workflow.md)

| JetBrains tool | What it did | Result |
|---|---|---|
| **Junie**, in WebStorm's Air window | Built Pro challenge mode, then fixed its own crowded results screen | 2 tasks, about 9 and 7 minutes, 5 new tests |
| **WebStorm Inspect Code** | Reviewed code an AI had written | 26 warnings to 0 |
| **WebStorm run configurations** | Ran the game, tests, coverage and profiling | Line coverage of the tested modules from 81% to 100% |

Most of the game was written by Claude Code, another AI agent, which also has a plugin installed in WebStorm. This story is about what the JetBrains tools added.

## 1. Rules before code

A booth game has to run all day with no network and nobody watching it. An agent can't guess that, so before Junie's first task the rules went into [`.junie/guidelines.md`](.junie/guidelines.md):

- no frameworks and no network calls;
- no pop-up dialogs, because one can freeze an unattended screen;
- every setting is validated in one place;
- colour is never the only signal;
- `npm test` must pass, and Junie doesn't commit.

## 2. Junie builds a feature

**The idea:** a fan walks up and tries to beat a featured pro player's score.

**The prompt that worked** read like a ticket. Part of it:

> When it is on: the title screen shows "Beat &lt;name&gt;: &lt;total&gt; pts", and the results screen shows a "You vs &lt;name&gt;" row per stage plus the total, marking each one won or lost with text as well as colour. When it is off, nothing on screen changes. […] Do not commit.

About nine minutes later, Junie had changed 7 files and added 3 tests, and all 33 tests passed. It also made two good decisions the prompt didn't mention:

- a tie doesn't beat the pro, and is labelled "LOST (TIE)";
- the screen-reader message includes the result.

![Junie's session in WebStorm](docs/evidence/junie-1-session.jpg)

Commit: [`76caaae`](https://github.com/Alafedoyinsola/sky-gauntlet/commit/76caaae)

## 3. All tests passed, and it still looked wrong

The review didn't stop at green tests. The feature was played in a real browser, and the new "You vs" lines sat almost on top of the next stage's name.

So Junie got a second task, with measurements instead of "make it look better": at least 14 px between lines, nothing below y = 830, and no change at all when the mode is off.

Junie moved the screen positions into one small function and wrote a test that fails if the lines ever crowd together again. That took about seven minutes. Now 35 tests pass.

| Before | After |
|---|---|
| ![Crowded results](docs/evidence/junie-1-results-lost-colourblind.png) | ![Clear results](docs/evidence/junie-2-after-colourblind.png) |

*Both were played by the game's own test bot in colour-blind mode, with made-up pro scores.*

Commit: [`2e462ab`](https://github.com/Alafedoyinsola/sky-gauntlet/commit/2e462ab)

## 4. WebStorm reviews the AI's code

**Code → Inspect Code** ran on the whole project and found 26 warnings in code that already passed its tests. Two real problems it caught:

- fullscreen and audio calls that could fail with nothing handling the error;
- a scorecard image helper that could pass on an empty image.

Not every warning was right. 21 were about CSS classes that are used from JavaScript, which the inspection can't see. Those were silenced one rule at a time, each with a reason, instead of turning the check off.

## 5. Coverage and profiling, one click away

Coverage and Profile became shared run configurations, so anyone who opens the repo in WebStorm gets them.

- **Coverage** showed the drawing and controller code was untested. Six new tests took the tested modules from 81% to 100% of lines. Five bugs were then planted on purpose, and the tests caught all five. (Five browser-only files are checked by playing the game instead.)
- **Profiling** followed up a slow save: building the QR code took 92 ms, enough to make the screen stutter. One line was creating about 33,000 throwaway strings. The fix takes 4.9 ms, **19 times faster**, and gave identical codes for 400 test links.

![Coverage run in WebStorm](docs/evidence/webstorm-coverage-3-total.jpg)

## What didn't go perfectly

- WebStorm's own "Run with Coverage" and "Run with Profiler" were greyed out for npm scripts, so the run configurations use Node's built-in tools.
- Junie left an extra blank line in a test file. It reported that itself, and it was removed in review.
- None of Junie's work had to be rejected. That was two well-defined tasks, not proof it always goes that way.

## What I'd tell another builder

1. **Write your rules where the agent reads them.** `.junie/guidelines.md` did more than a longer prompt would have.
2. **Give measurements, not opinions.** "At least 14 px" can be tested. "Less crowded" can't.
3. **Play it after the tests pass.** Our tests were green while the screen was hard to read.
4. **Let the IDE review the AI.** Inspect Code found problems that the agent and its tests had missed.

## See for yourself

- [`docs/jetbrains-workflow.md`](docs/jetbrains-workflow.md): both full prompts, what changed and what was checked
- [`docs/evidence/`](docs/evidence): screenshots
- [`.junie/`](.junie) and [`.idea/`](.idea): the shared project setup
