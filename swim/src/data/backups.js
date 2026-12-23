// Automatic copies kept in IndexedDB, separately from the live data in localStorage.
// One copy a day, plus one before every operation that replaces or erases data.
import { toISODate } from '../lib/dates.js';

const DB = 'swimelite-backups';
const STORE = 'copies';
const KEEP = { daily: 7, before: 5 };

function open() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) return reject(new Error('Kopie automatyczne są niedostępne w tej przeglądarce.'));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const isEmptyState = (s) => !s.profile?.firstName && !['trainings', 'competitions', 'results', 'goals', 'events', 'timeline', 'wellness', 'schedules'].some((c) => s[c]?.length);

const summary = (s) => ({ trainings: s.trainings.length, results: s.results.length, competitions: s.competitions.length });

async function put(kind, id, label, state) {
  if (state.meta?.demo || isEmptyState(state)) return false;
  await run('readwrite', (st) => st.put({ id, kind, label, at: new Date().toISOString(), counts: summary(state), state }));
  const old = (await listBackups()).filter((b) => b.kind === kind).slice(KEEP[kind]);
  for (const b of old) await run('readwrite', (st) => st.delete(b.id));
  return true;
}

/** Newest first, without the (large) state itself. */
export async function listBackups() {
  const all = (await run('readonly', (st) => st.getAll())) ?? [];
  return all.map(({ state, ...meta }) => meta).sort((a, b) => b.at.localeCompare(a.at));
}

export const loadBackup = async (id) => (await run('readonly', (st) => st.get(id)))?.state ?? null;

/** Copy of the state as it was at the first launch of the day. */
export async function dailyBackup(state) {
  const id = `daily_${toISODate(new Date())}`;
  if (await run('readonly', (st) => st.get(id))) return false;
  return put('daily', id, 'Kopia dzienna', state);
}

/** Must succeed before data is replaced or erased; throws otherwise. */
export const backupBefore = (label, state) => put('before', `before_${Date.now()}`, label, state);
