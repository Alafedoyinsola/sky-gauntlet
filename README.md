# Sky Gauntlet

**Play it:** <https://alafedoyinsola.github.io/sky-gauntlet/> · booth leaderboard: <https://alafedoyinsola.github.io/sky-gauntlet/board.html> · demo video (2:53): <https://youtu.be/E9dNbb42G3Y>

A 60-second reflex gauntlet built for esports event booths. One run is three 20-second stages, each training a skill competitive players actually use:

| Stage | What you do | Skill |
|---|---|---|
| **1. Peek** | Click targets the moment they lean out of cover. Faster hits score more; stray clicks cost points. | Reacting to an enemy peek |
| **2. Track** | Keep your crosshair on a drone that jukes and speeds up. Staying on builds a streak multiplier (up to 1.75x). | Tracking aim |
| **3. Last Hit** | Click each crystal when its health bar turns striped (the strike zone). Too early is penalised; closer to zero is "perfect". | Last-hit timing |

Mouse, touch or controller, no tutorial needed: each stage shows a one-line instruction and a 3-2-1 countdown.

## Booth-ready

- **Attract mode**: when nobody is playing, a bot plays the stages behind the title screen.
- **Clean reset**: if a player walks away mid-run (10 s without input by default) or on the score screen (25 s), the game returns to the attract screen by itself. `Esc` also resets.
- **Local live leaderboard on a second monitor**: open `board.html` in a second window. It updates the instant a score is saved, with no network: scores live in the browser's local storage on that machine and the two windows talk over a `BroadcastChannel`. Today's top 10 plus all-time top 5; it rolls over at midnight.
- **Kiosk touches**: custom crosshair, no right-click menu or text selection, `F` for fullscreen, `M` to mute.
- **Operator settings** (`Ctrl+Shift+O` on the game screen, staff only):
  - an event name shown on the title screen and the leaderboard ("LIVE AT CLOUD9 FAN FEST");
  - difficulty: **Casual** (longer peeks, slower drone and drain, for kids and first-timers), **Standard**, or **Pro** (for a pro-player showcase). Each keeps its own leaderboard so scores never mix;
  - **Pro challenge**: feature a player's name and Peek, Track and Last Hit scores on the title screen, then compare each stage and the total on results;
  - idle-reset timers and sound;
  - score export: today's scores or the all-time list as CSV, and a full JSON backup of every board plus the settings that can be restored on another machine. Clearing and restoring need a second click, never a browser pop-up, so the booth can't get stuck behind a dialog.
  The leaderboard window follows these settings live.
- **Skill profile**: the results screen compares each stage with everyone who played today on that machine ("Better than 82% today" for reaction, tracking and timing), once at least 3 people have played.
- **Scorecards to take home**: after saving, a QR code appears. Players scan it with their phone and get an image card (tag, score, tier, skill profile, event name) to save or share. There's no server: the run is packed into the link's `#fragment`, which phones never send to a web server, and `card.html` on the public site draws the card on the phone. The QR code is made by a small built-in encoder (`js/qr.js`), so this works on an offline booth machine. Operators can turn it off, or point it at their own copy of the site.
- **Accessibility**: two switches on the title screen (and defaults in the operator panel).
  - *Colour-blind mode* swaps red-pink and mint for orange and white, which differ in brightness as well as hue (a test checks the contrast). Colour is never the only signal anyway: the Last Hit bar shows stripes in the strike zone, Track's brackets thicken when you're on target, and every hit shows its result as text.
  - *Reduce motion* turns off screen shake, bobbing, spinning and pulsing, and cuts particles by two-thirds. It follows the device's own reduce-motion setting until a player changes it.
  - Screen readers hear each stage's instructions, the final score and tier, and where the score placed, through a live region.
- **Phones and tablets**: the game fills the screen around notches and rounded corners. Held upright, a phone shows "Turn your phone sideways to play" and pauses the run. The first tap goes fullscreen and asks to stay in landscape where the browser allows it (Android Chrome); iPhone Safari keeps the browser bar, and the game still fits. Touch screens get "TAP" wording, bigger tag arrows (or tap a letter to step it forward), and no crosshair on menus. The leaderboard and operator panel stack on narrow screens.
- **Controllers**: plug in an Xbox, PlayStation or other standard USB/Bluetooth pad. Left stick aims, A / Cross or RT / R2 shoots, Start begins a run and saves a tag, the d-pad picks tag letters, B skips. Touchscreens work too (tap to shoot).
- **Staff control**: pressing `Ctrl+Shift+X` twice within 4 seconds on the leaderboard clears today's board (the first press shows a warning; no pop-up that could freeze the screen).
- **Tags**: 3 characters, set with on-screen arrows, the keyboard or a controller's d-pad, with a small profanity filter.
- **Soak test**: `/?soak&speed=8` has the bot run complete games back to back, saving to a separate test board, with an overlay of rounds, FPS, worst frame time, board size and heap size.

## Run it

Needs [Node.js](https://nodejs.org) 18 or newer. No dependencies to install.

```
npm start
```

Then open <http://localhost:5173/> for the game and <http://localhost:5173/board.html> for the leaderboard (drag it to the second monitor and press `F`). Everything runs offline.

It is a plain static site, so any static host works too.

## Tests

```
npm test
```

Covers scoring, tag cleaning, the leaderboard store (ranking, daily rollover, size limits, corrupt data) and the stages, plus a headless soak that plays 500 full bot runs and checks that effects and storage stay bounded. The drawing code runs against a fake canvas that rejects bad numbers (a real canvas silently draws nothing), and controller input against a fake Gamepad API.

```
npm run coverage   # tests plus a line/branch/function coverage table
npm run profile    # CPU profile of the 500-run soak, saved in profiles/ (open it in Edge or Chrome DevTools > Performance)
```

Both also exist as shared WebStorm run configurations. `media/perf.mjs` measures the real frame rate in a browser window, at normal speed and with the CPU slowed 4x. `node media/balance.mjs` plays 4,200 seeded bot runs across skill levels and difficulties and prints the tier spread (a simulation, not player data).

## How it's built

Plain HTML, CSS and JavaScript modules with a single `<canvas>`: no engine, no build step, no assets to download. All art is drawn in code and all sounds are synthesized with the Web Audio API, so everything is original.

- `js/score.js`: scoring rules
- `js/stages.js`: the three stages (logic and drawing)
- `js/bot.js`: the AI player for attract mode and soak tests
- `js/store.js`: the offline leaderboard
- `js/settings.js`: operator settings, difficulty presets, CSV export and backups
- `js/operator.js`: the staff settings panel
- `js/gamepad.js`: controller input
- `js/a11y.js`: colour-blind palette and reduced motion
- `js/card.js`, `js/cardpage.js`, `card.html`: scorecards
- `js/qr.js`: QR code encoder (byte mode, level M, versions 1-10), checked against published reference values in the tests
- `js/game.js`: the booth flow, screens and input
- `js/board.js`: the second-screen leaderboard

## License

MIT
