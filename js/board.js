// Booth leaderboard for a second monitor. Updates live when the game saves a
// score, with no network: same-machine BroadcastChannel plus the storage event.
// Staff controls: Ctrl+Shift+X clears today's board (asks first). F toggles fullscreen.

import { createStore, channel } from './store.js';

const SOAK = new URLSearchParams(location.search).has('soak');
const store = createStore(localStorage, { key: SOAK ? 'skyg-soak:v1' : 'skyg:v1' });
const bc = channel(store.key);
let lastIds = new Set();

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

bc && bc.addEventListener('message', render);
addEventListener('storage', (e) => { if (e.key === store.key) render(); });
addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.shiftKey && (e.key === 'X' || e.key === 'x')) {
    if (confirm("Clear today's leaderboard? This can't be undone.")) { store.clearToday(); render(); }
  }
  if (e.key === 'f' || e.key === 'F') {
    if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {});
  }
});
const clock = document.getElementById('clock');
setInterval(() => { clock.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }, 1000);
// A slow refresh also rolls the board over at midnight.
setInterval(render, 30000);
clock.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
render();
