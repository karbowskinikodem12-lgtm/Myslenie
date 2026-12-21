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
      return touch({ ...state, [collection]: next });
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
      if (collection === 'seasons' && next.profile.currentSeasonId === id && next.seasons.length) {
        next.profile = { ...next.profile, currentSeasonId: next.seasons[0].id };
      }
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
