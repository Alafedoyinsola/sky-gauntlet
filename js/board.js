// Booth leaderboard for a second monitor. Updates live when the game saves a
// score, with no network: same-machine BroadcastChannel plus the storage event.
// Staff controls: Ctrl+Shift+X clears today's board (asks first). F toggles fullscreen.

import { createStore } from './store.js';
import { loadSettings, boardKey, DIFFICULTY, SETTINGS_KEY, BUS } from './settings.js';

const SOAK = new URLSearchParams(location.search).has('soak');
let settings, store;
let lastIds = new Set();
// Follows the operator panel: event name, and which difficulty's board to show.
function loadAll() {
  settings = loadSettings(localStorage);
  store = createStore(localStorage, { key: boardKey(settings.difficulty, SOAK) });
  document.getElementById('event').textContent = settings.eventName ? `LIVE AT ${settings.eventName.toUpperCase()}` : '';
  const mode = settings.difficulty === 'standard' ? '' : ` · ${DIFFICULTY[settings.difficulty].label.toUpperCase()}`;
  document.getElementById('today-title').textContent = `TODAY'S TOP 10${mode}`;
  document.getElementById('all-title').textContent = `ALL-TIME TOP 5${mode}`;
  lastIds = new Set();
}
let bc = null;
try { bc = new BroadcastChannel(BUS); } catch { /* fall back to the storage event */ }

function row(e, i, fresh) {
  const li = document.createElement('li');
  if (fresh) li.className = 'new';
  for (const [cls, val] of [['rank', `${i + 1}.`], ['name', e.name], ['score', e.score]]) {
    const span = document.createElement('span'); span.className = cls; span.textContent = val; li.append(span);
  }
  return li;
}
function fill(el, list, fresh) {
  el.replaceChildren(...(list.length ? list.map((e, i) => row(e, i, fresh.has(e.id))) : [Object.assign(document.createElement('p'), { className: 'empty', textContent: 'No scores yet. Be the first!' })]));
}
function render() {
  const today = store.today(10), all = store.allTime(5);
  const ids = new Set([...today, ...all].map((e) => e.id));
  const fresh = new Set([...ids].filter((id) => lastIds.size && !lastIds.has(id)));
  lastIds = ids.size ? ids : new Set(['-']);
  fill(document.getElementById('today'), today, fresh);
  fill(document.getElementById('all'), all, fresh);
}

bc && bc.addEventListener('message', (e) => { if (e.data?.type === 'settings') loadAll(); render(); });
addEventListener('storage', (e) => { if (e.key === SETTINGS_KEY) { loadAll(); render(); } else if (e.key === store.key) render(); });
// Staff clear today's board with Ctrl+Shift+X pressed twice within 4 seconds.
// No browser confirm(): a dialog left open would freeze an unattended booth screen.
const foot = document.querySelector('footer');
let clearTimer = null, footSaved = '';
function armClear() {
  if (clearTimer) {
    clearTimeout(clearTimer); clearTimer = null; foot.innerHTML = footSaved;
    store.clearToday(); render();
    return;
  }
  footSaved = foot.innerHTML;
  foot.textContent = "Press Ctrl+Shift+X again within 4 seconds to clear today's leaderboard. This can't be undone.";
  clearTimer = setTimeout(() => { clearTimer = null; foot.innerHTML = footSaved; }, 4000);
}
addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.shiftKey && (e.key === 'X' || e.key === 'x')) armClear();
  if (e.key === 'f' || e.key === 'F') {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else document.documentElement.requestFullscreen?.().catch(() => {});
  }
});
const clock = document.getElementById('clock');
setInterval(() => { clock.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }, 1000);
// A slow refresh also rolls the board over at midnight.
setInterval(render, 30000);
clock.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
loadAll();
render();
