// Local leaderboard. Works offline: it lives in the browser's localStorage, and
// open windows of the same site (the game and the booth board) hear about new
// scores through a BroadcastChannel, with the storage event as a fallback.

const KEEP = 50;
const KEEP_DAYS = 7;

export function dayKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const byScore = (a, b) => b.score - a.score || a.at - b.at;

export function createStore(storage, { key = 'skyg:v1', now = () => new Date() } = {}) {
  function load() {
    try {
      const d = JSON.parse(storage.getItem(key) || 'null');
      if (d && d.days && Array.isArray(d.all)) return d;
    } catch { /* a corrupt entry starts a fresh board */ }
    return { days: {}, all: [] };
  }
  function save(d) { storage.setItem(key, JSON.stringify(d)); }

  return {
    key,
    add(entry) {
      const d = load();
      const today = dayKey(now());
      const e = { name: entry.name, score: Math.round(entry.score), parts: entry.parts || [], at: now().getTime(), id: `${now().getTime()}-${Math.random().toString(36).slice(2, 7)}` };
      const day = (d.days[today] || []).concat(e).sort(byScore).slice(0, KEEP);
      d.days[today] = day;
      d.all = d.all.concat(e).sort(byScore).slice(0, KEEP);
      // Drop days older than a week so storage stays small at a long event.
      const keys = Object.keys(d.days).sort();
      while (keys.length > KEEP_DAYS) delete d.days[keys.shift()];
      save(d);
      const rank = (list) => { const i = list.findIndex((x) => x.id === e.id); return i < 0 ? null : i + 1; };
      return { entry: e, dailyRank: rank(day), allRank: rank(d.all) };
    },
    today(n = 10) { return (load().days[dayKey(now())] || []).slice(0, n); },
    allTime(n = 10) { return load().all.slice(0, n); },
    // Where a score would land today, before it is saved.
    wouldRank(score) { return (load().days[dayKey(now())] || []).filter((x) => x.score > score).length + 1; },
    clearToday() { const d = load(); delete d.days[dayKey(now())]; save(d); },
    clearAll() { save({ days: {}, all: [] }); },
    size() { return (storage.getItem(key) || '').length; },
  };
}

export function channel(key) {
  try { return new BroadcastChannel(key); } catch { return null; }
}
