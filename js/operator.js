// Staff-only operator panel, opened with Ctrl+Shift+O on the game screen.
// Built as plain DOM over the canvas so the text field and file picker behave
// like normal controls. Destructive actions need a second click, never a
// browser dialog, so the booth can't get stuck behind a modal.

import { PUBLIC_BASE } from './card.js';
import { DIFFICULTY, cleanSettings, saveSettings, loadSettings, toCSV, makeBackup, readBackup, applyBackup, localStamp } from './settings.js';

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = el('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);

// Two-click confirm: the first click arms the button for 4 seconds.
function armed(button, label, armedLabel, run) {
  let timer = null;
  button.textContent = label;
  button.addEventListener('click', () => {
    if (!timer) {
      button.textContent = armedLabel; button.classList.add('armed');
      timer = setTimeout(() => { timer = null; button.textContent = label; button.classList.remove('armed'); }, 4000);
      return;
    }
    clearTimeout(timer); timer = null; button.textContent = label; button.classList.remove('armed');
    run();
  });
}

export function createOperatorPanel({ storage, getSettings, getStore, onApply, onOpen, onClose }) {
  const status = el('p', { className: 'op-status', role: 'status' });
  const say = (msg, bad = false) => { status.textContent = msg; status.classList.toggle('bad', bad); };

  const eventName = el('input', { type: 'text', maxLength: 40, placeholder: 'e.g. Cloud9 Fan Fest', id: 'op-event' });
  const diffs = Object.entries(DIFFICULTY).map(([id, d]) => el('label', { className: 'op-choice' },
    el('input', { type: 'radio', name: 'op-diff', value: id }), el('b', {}, d.label), el('small', {}, d.note)));
  const proChallenge = el('input', { type: 'checkbox', id: 'op-pro-challenge' });
  const proName = el('input', { type: 'text', maxLength: 16, placeholder: 'Featured player', id: 'op-pro-name' });
  const proPeekScore = el('input', { type: 'number', min: 0, max: 9999, step: 1, id: 'op-pro-peek' });
  const proTrackScore = el('input', { type: 'number', min: 0, max: 9999, step: 1, id: 'op-pro-track' });
  const proLastHitScore = el('input', { type: 'number', min: 0, max: 9999, step: 1, id: 'op-pro-last-hit' });
  const sound = el('input', { type: 'checkbox', id: 'op-sound' });
  const idlePlay = el('input', { type: 'number', min: 5, max: 60, step: 1, id: 'op-idle-play' });
  const idleResults = el('input', { type: 'number', min: 10, max: 120, step: 1, id: 'op-idle-results' });
  const colorSafe = el('input', { type: 'checkbox', id: 'op-color-safe' });
  const motionSel = el('select', { id: 'op-motion' },
    el('option', { value: 'auto' }, "Follow the device's setting"), el('option', { value: 'full' }, 'Full motion'), el('option', { value: 'reduced' }, 'Reduced motion'));
  const cardQR = el('input', { type: 'checkbox', id: 'op-card-qr' });
  const cardBase = el('input', { type: 'url', maxLength: 120, placeholder: PUBLIC_BASE, id: 'op-card-base' });
  const counts = el('p', { className: 'op-counts' });

  function fill() {
    const s = getSettings();
    eventName.value = s.eventName;
    proChallenge.checked = s.proChallenge; proName.value = s.proName;
    proPeekScore.value = s.proPeekScore; proTrackScore.value = s.proTrackScore; proLastHitScore.value = s.proLastHitScore;
    for (const r of document.querySelectorAll('input[name=op-diff]')) r.checked = r.value === s.difficulty;
    sound.checked = s.sound; idlePlay.value = s.idlePlaySec; idleResults.value = s.idleResultsSec;
    cardQR.checked = s.cardQR; cardBase.value = s.cardBase;
    colorSafe.checked = s.colorSafe; motionSel.value = s.motion;
    const st = getStore();
    counts.textContent = `${DIFFICULTY[s.difficulty].label} board: ${st.today(1000).length} scores today, ${st.allTime(1000).length} on the all-time list.`;
  }
  function read() {
    return cleanSettings({
      eventName: eventName.value,
      difficulty: document.querySelector('input[name=op-diff]:checked')?.value,
      proChallenge: proChallenge.checked, proName: proName.value,
      proPeekScore: proPeekScore.value, proTrackScore: proTrackScore.value, proLastHitScore: proLastHitScore.value,
      sound: sound.checked, idlePlaySec: idlePlay.value, idleResultsSec: idleResults.value,
      cardQR: cardQR.checked, cardBase: cardBase.value,
      colorSafe: colorSafe.checked, motion: motionSel.value,
    });
  }

  const save = el('button', { className: 'primary', type: 'submit' }, 'Save and close');
  const cancel = el('button', { type: 'button' }, 'Close without saving');
  const csvToday = el('button', { type: 'button' }, "Today's scores (CSV)");
  const csvAll = el('button', { type: 'button' }, 'All-time list (CSV)');
  const backup = el('button', { type: 'button' }, 'Full backup (JSON)');
  const restoreBtn = el('button', { type: 'button' }, 'Restore a backup…');
  const restoreFile = el('input', { type: 'file', accept: '.json,application/json', hidden: true });
  const clearToday = el('button', { type: 'button', className: 'danger' });

  const stamp = () => localStamp(Date.now()).replace(/[: ]/g, '-');
  const base = () => ['sky-gauntlet', slug(getSettings().eventName), getSettings().difficulty].filter(Boolean).join('-');
  csvToday.addEventListener('click', () => {
    const list = getStore().today(1000);
    download(`${base()}-today-${stamp()}.csv`, toCSV(list, getSettings().difficulty), 'text/csv');
    say(`Saved ${list.length} of today's scores as a CSV file.`);
  });
  csvAll.addEventListener('click', () => {
    const list = getStore().allTime(1000);
    download(`${base()}-alltime-${stamp()}.csv`, toCSV(list, getSettings().difficulty), 'text/csv');
    say(`Saved the all-time list (${list.length} scores) as a CSV file.`);
  });
  backup.addEventListener('click', () => {
    download(`${base()}-backup-${stamp()}.json`, JSON.stringify(makeBackup(storage), null, 1), 'application/json');
    say('Saved a full backup: every leaderboard plus these settings.');
  });

  let pending = null;
  restoreBtn.addEventListener('click', () => {
    if (pending) { applyBackup(storage, pending); pending = null; restoreBtn.textContent = 'Restore a backup…'; restoreBtn.classList.remove('armed'); onApply(loadSettings(storage)); fill(); say('Backup restored.'); return; }
    restoreFile.value = ''; restoreFile.click();
  });
  restoreFile.addEventListener('change', async () => {
    const f = restoreFile.files[0];
    if (!f) return;
    try {
      pending = readBackup(await f.text());
      const n = Object.values(pending.boards).reduce((a, b) => a + b.all.length, 0);
      restoreBtn.textContent = 'Click again to replace all scores'; restoreBtn.classList.add('armed');
      say(`"${f.name}" from ${pending.exportedAt ? localStamp(Date.parse(pending.exportedAt)) : 'an unknown date'} holds ${n} all-time scores. Restoring replaces every current leaderboard.`);
    } catch (err) { pending = null; say(err.message, true); }
  });
  armed(clearToday, "Clear today's board", 'Click again to clear', () => {
    getStore().clearToday(); fill(); onApply(getSettings()); say("Today's board is cleared.");
  });

  const form = el('form', { className: 'op-card', noValidate: true },
    el('h2', {}, 'Operator settings'),
    el('p', { className: 'op-hint' }, 'Staff only. Ctrl+Shift+O opens this panel; Esc closes it. Settings are kept on this machine.'),
    el('label', { className: 'op-row', htmlFor: 'op-event' }, el('span', {}, 'Event name on screen'), eventName),
    el('fieldset', {}, el('legend', {}, 'Difficulty (each keeps its own leaderboard)'), ...diffs),
    el('h3', {}, 'Pro challenge'),
    el('p', { className: 'op-hint' }, 'Feature a player on the title screen and compare stage scores on results.'),
    el('label', { className: 'op-check', htmlFor: 'op-pro-challenge' }, proChallenge, el('span', {}, 'Show Pro challenge')),
    el('label', { className: 'op-row', htmlFor: 'op-pro-name' }, el('span', {}, 'Featured player name (16 characters max)'), proName),
    el('div', { className: 'op-grid' },
      el('label', { className: 'op-row', htmlFor: 'op-pro-peek' }, el('span', {}, 'Peek score (0–9999)'), proPeekScore),
      el('label', { className: 'op-row', htmlFor: 'op-pro-track' }, el('span', {}, 'Track score (0–9999)'), proTrackScore),
      el('label', { className: 'op-row', htmlFor: 'op-pro-last-hit' }, el('span', {}, 'Last Hit score (0–9999)'), proLastHitScore)),
    el('div', { className: 'op-grid' },
      el('label', { className: 'op-row', htmlFor: 'op-idle-play' }, el('span', {}, 'Reset if idle during play (s)'), idlePlay),
      el('label', { className: 'op-row', htmlFor: 'op-idle-results' }, el('span', {}, 'Reset if idle on results (s)'), idleResults),
      el('label', { className: 'op-check', htmlFor: 'op-sound' }, sound, el('span', {}, 'Sound on'))),
    el('h3', {}, 'Accessibility'),
    el('p', { className: 'op-hint' }, 'Players can also switch these on the title screen.'),
    el('label', { className: 'op-check', htmlFor: 'op-color-safe' }, colorSafe, el('span', {}, 'Colour-blind mode (orange and white instead of red and green)')),
    el('label', { className: 'op-row', htmlFor: 'op-motion' }, el('span', {}, 'Motion: screen shake, particles, pulsing'), motionSel),
    el('h3', {}, 'Scorecards'),
    el('label', { className: 'op-check', htmlFor: 'op-card-qr' }, cardQR, el('span', {}, 'Show a QR code after each run so players can save a scorecard on their phone')),
    el('label', { className: 'op-row', htmlFor: 'op-card-base' }, el('span', {}, 'Scorecard site (leave empty for the public Sky Gauntlet site)'), cardBase),
    el('h3', {}, 'Scores'), counts,
    el('div', { className: 'op-buttons' }, csvToday, csvAll, backup, restoreBtn, clearToday, restoreFile),
    status,
    el('div', { className: 'op-actions' }, save, cancel));

  const root = el('div', { className: 'op-backdrop', hidden: true }, form);
  document.body.append(root);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    onApply(saveSettings(storage, read()));
    close();
  });
  cancel.addEventListener('click', close);
  root.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });

  function open() { pending = null; say(''); fill(); root.hidden = false; onOpen(); eventName.focus(); }
  function close() { root.hidden = true; onClose(); }
  return { open, get isOpen() { return !root.hidden; } };
}

