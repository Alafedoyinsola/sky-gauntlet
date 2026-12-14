# How AI built Sky Gauntlet: an AI-powered workflow story

Case study for the Cloud9 × JetBrains "Sky's The Limit" hackathon (Best AI-Powered Workflow Story bonus).
Sky Gauntlet is a 60-second reflex game for esports event booths: [play it](https://alafedoyinsola.github.io/sky-gauntlet/) ·
[demo video](https://youtu.be/g3KgAbJl9ao) · [JetBrains evidence log](jetbrains-workflow.md).

**The setup:** I directed; the AI built and checked. I used **Claude Code** (Anthropic's coding agent) from the Claude desktop app, working in the same project folder as WebStorm, with the **Claude Code plugin for JetBrains** installed in WebStorm. The agent also drove WebStorm itself: it opened Code → Inspect Code, ran the whole-project inspection, and exported the results to work through them. I made the product decisions:
- which hackathon category to enter;
- which game concept, out of a shortlist;
- when to polish, what booth staff need, and that it had to work on phones.

The agent wrote the code, ran the tests, drove the game in a browser to check it, and reported back what worked and what didn't.

**The loop that made it trustworthy:** speed was never the hard part. Trust was. Every change went through the same loop:

1. **Build** the feature in small, readable modules (`settings.js`, `operator.js`, `gamepad.js`, `qr.js`, `a11y.js`…).
2. **Test it automatically.** The agent wrote tests alongside the code, and they caught real mistakes before I ever saw them. For example, a `~` in an event name silently broke scorecard links, because `encodeURIComponent` leaves `~` alone. Reading its own changes back also caught a load-order mistake that would have crashed the game on start.
3. **Check the parts tests can't reach.** The agent played the game itself in a browser: it simulated a controller, tapped through at phone sizes, and opened scorecards from valid and broken links. That caught a scorecard page that didn't redraw when only the `#` part of the link changed.
4. **Check against outside references, not just its own code.** For the QR encoder, the agent checked its maths against published reference values from the QR standard. The real proof came when I scanned it with my phone.
5. **Let the IDE review it.** WebStorm's Inspect Code then reviewed the agent's own output and found 26 warnings, including unhandled promises it had missed. The agent fixed the real issues, explained each false positive, and suppressed those individually instead of switching the checks off.
6. **Leave evidence.** Each step is a focused commit with a clear message, and `docs/jetbrains-workflow.md` was kept as a running log while the work happened, not written afterwards.

**A second agent: Junie builds, Claude reviews.** Once the JetBrains licence was active, I gave one feature to **Junie**, JetBrains' own coding agent. It ran inside WebStorm's Air window (Agent Sessions) with JetBrains AI as its provider. The point was to test whether the loop above still holds when the writer and the reviewer are different agents.

1. **Rules first.** Before Junie touched anything, Claude Code wrote [`.junie/guidelines.md`](../.junie/guidelines.md), which Junie reads on every task. It holds the house rules the rest of the project already followed:
   - no frameworks and no build step;
   - every setting is validated in one place;
   - no pop-up dialogs at a booth;
   - colour is never the only signal;
   - offline only;
   - `npm test` must pass.
2. **A task written like a ticket.** The prompt asked for a "Pro challenge" mode: staff enter a featured pro player's name and stage scores, the title screen says `Beat <name>`, and the results compare each stage, won or lost, in text as well as colour. It also said to add tests and not to commit. The full prompt is in [the evidence log](jetbrains-workflow.md#14-december-2026-pro-challenge-mode).
3. **What Junie delivered:** 7 files and about 100 lines, all within those rules:
   - the new settings went through the existing validation;
   - the comparison went into a small pure function;
   - it added 3 tests.

   It also made two sensible calls the prompt didn't spell out:
   - a tie doesn't count as beating the pro, but it is labelled "LOST (TIE)";
   - the screen-reader announcement includes the result.
4. **An independent review.** Claude Code didn't take Junie's summary on trust:
   - It read the whole diff against the guidelines and ran the tests: 33 pass, up from 30.
   - It played the feature in a real browser with the game's built-in bot, once where the player won every stage and once with a mix of wins and losses in colour-blind mode. There were no console errors.
   - Junie's own change count for one test file was far larger than git's. That suggested line-ending churn, which would make the history noisy, so it was checked: the file was clean.
   - It made one tiny fix, which Junie itself had suggested as the next step.
   - It noted a spacing nit and left it alone.
5. **Evidence again.** The prompt, Junie's changes, the review and five screenshots are in the log, and the feature is a single commit (`76caaae`) that says who wrote it.

The lesson: a second agent is only as safe as the rules and checks around it. The guidelines file did for Junie what tests did for Claude Code. It turned "the AI wrote it" into "the AI wrote it within limits we can check".

**Where I stayed in charge:**
- I decided scope and priorities.
- I confirmed the real-device results.
- I gave Junie its task and approved its request to trust the project folder.
- I handled anything involving my accounts, such as Devpost registration and redeeming the JetBrains licence.
- The agent asked before acting on anything outward-facing, like publishing the repo, and scanned for secrets before every push.

**What I'd tell another builder:** treat the AI like a fast, capable teammate whose work still gets reviewed. Give it tests, give it your IDE's inspections, write your house rules down where every agent will read them, and check the things only a human can on a real device. That combination is what let a solo builder ship a booth-ready game with an operator panel, controller support, offline scorecards and accessibility in a short time.
