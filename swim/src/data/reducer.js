import { COLLECTIONS, normalizeState, stamp } from './schema.js';

// Pure state transitions. Every mutation of the app's data goes through here.
export function reducer(state, action) {
  switch (action.type) {
    case 'hydrate':
    case 'replace':
      return normalizeState(action.state);

    case 'upsert': {
      const { collection, item } = action;
      assertCollection(collection);
      const list = state[collection];
      const exists = list.some((x) => x.id === item.id);
      const next = exists
        ? list.map((x) => (x.id === item.id ? stamp({ ...x, ...item }, false) : x))
        : [...list, stamp(item, true)];
      let out = { ...state, [collection]: next };
      if (collection === 'trainings') out = syncPostponed(out, item.id);
      return touch(out);
    }

    case 'upsertMany': {
      const { collection, items } = action;
      assertCollection(collection);
      let next = state;
      for (const item of items) next = reducer(next, { type: 'upsert', collection, item });
      return next;
    }

    case 'remove': {
      const { collection, id } = action;
      assertCollection(collection);
      let next = { ...state, [collection]: state[collection].filter((x) => x.id !== id) };
      next = tombstone(next, collection, id);
      // Cascades keep references consistent.
      if (collection === 'competitions') {
        const gone = next.results.filter((r) => r.competitionId === id);
        next.results = next.results.filter((r) => r.competitionId !== id);
        gone.forEach((r) => (next = tombstone(next, 'results', r.id)));
        next.goals = next.goals.map((g) => (g.competitionId === id ? { ...g, competitionId: '' } : g));
      }
      if (collection === 'trainings')
        next.trainings = next.trainings.map((t) => {
          if (t.postponedFrom === id) return { ...t, postponedFrom: '' };
          const gone = state.trainings.find((x) => x.id === id);
          return gone?.postponedFrom === t.id && t.status === 'postponed' ? { ...t, postponedTo: '', postponedTime: '' } : t;
        });
      if (collection === 'seasons') next.goals = next.goals.map((g) => (g.seasonId === id ? { ...g, seasonId: '' } : g));
      if (collection === 'seasons' && next.profile.currentSeasonId === id && next.seasons.length) {
        next.profile = { ...next.profile, currentSeasonId: next.seasons[0].id };
      }
      return touch(next);
    }

    // Next weeks of a fixed schedule. Not an edit by the athlete, so `updatedAt` of the schedule stays.
    case 'extendSchedule': {
      const next = reducer(state, { type: 'upsertMany', collection: 'trainings', items: action.items });
      return touch({ ...next, schedules: next.schedules.map((s) => (s.id === action.id ? { ...s, generatedUntil: action.until } : s)) });
    }

    // Undo: puts back records exactly as they were and drops their tombstones.
    case 'restore': {
      let next = { ...state };
      for (const { collection, item } of action.records) {
        assertCollection(collection);
        const list = next[collection];
        next[collection] = list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];
      }
      const back = new Set(action.records.map((r) => `${r.collection}|${r.item.id}`));
      next.meta = { ...next.meta, deleted: next.meta.deleted.filter((d) => !back.has(`${d.collection}|${d.id}`)) };
      if (action.profile) next.profile = action.profile;
      return touch(next);
    }

    case 'profile':
      return touch({ ...state, profile: { ...state.profile, ...action.patch } });

    case 'settings':
      return touch({ ...state, settings: { ...state.settings, ...action.patch } });

    default:
      throw new Error(`Nieznana akcja: ${action.type}`);
  }
}

function assertCollection(c) {
  if (!COLLECTIONS.includes(c)) throw new Error(`Nieznana kolekcja: ${c}`);
}

function touch(state) {
  return { ...state, meta: { ...state.meta, updatedAt: new Date().toISOString() } };
}

function tombstone(state, collection, id) {
  const deleted = [...(state.meta.deleted || []), { collection, id, at: new Date().toISOString() }].slice(-500);
  return { ...state, meta: { ...state.meta, deleted } };
}

/** Moving the replacement session also moves the "new date" shown on the postponed original. */
function syncPostponed(state, id) {
  const t = state.trainings.find((x) => x.id === id);
  if (!t?.postponedFrom) return state;
  const original = state.trainings.find((x) => x.id === t.postponedFrom);
  if (!original || original.status !== 'postponed') return state;
  if (original.postponedTo === t.date && (original.postponedTime || '') === (t.time || '')) return state;
  return { ...state, trainings: state.trainings.map((x) => (x.id === original.id ? { ...x, postponedTo: t.date, postponedTime: t.time || '' } : x)) };
}

/** Records changed or removed between two states – everything needed to undo the step. */
export function changedRecords(before, after) {
  const out = [];
  for (const c of COLLECTIONS) {
    if (before[c] === after[c]) continue;
    const now = new Map(after[c].map((x) => [x.id, x]));
    for (const item of before[c]) if (now.get(item.id) !== item) out.push({ collection: c, item });
  }
  return out;
}
