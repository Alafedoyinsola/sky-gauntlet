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

**Where I stayed in charge:**
- I decided scope and priorities.
- I confirmed the real-device results.
- I handled anything involving my accounts, such as Devpost registration and redeeming the JetBrains licence.
- The agent asked before acting on anything outward-facing, like publishing the repo, and scanned for secrets before every push.

**What I'd tell another builder:** treat the AI like a fast, capable teammate whose work still gets reviewed. Give it tests, give it your IDE's inspections, and check the things only a human can on a real device. That combination is what let a solo builder ship a booth-ready game with an operator panel, controller support, offline scorecards and accessibility in a short time.
