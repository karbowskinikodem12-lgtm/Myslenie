import { DEFAULT_EVENTS } from './constants.js';
import { today } from '../lib/dates.js';

export const SCHEMA_VERSION = 1;

export const COLLECTIONS = ['seasons', 'trainings', 'competitions', 'results', 'goals', 'events', 'timeline', 'customEvents'];

function defaultSeason() {
  const now = new Date();
  // Swimming seasons usually run September -> August.
  const startYear = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
  return {
    id: 'season_default',
    name: `Sezon ${startYear}/${String(startYear + 1).slice(2)}`,
    startDate: `${startYear}-09-01`,
    endDate: `${startYear + 1}-08-31`,
    status: 'active',
    notes: '',
  };
}

export function createEmptyState() {
  const season = defaultSeason();
  return {
    schemaVersion: SCHEMA_VERSION,
    profile: {
      firstName: '',
      lastName: '',
      photo: '',
      birthDate: '',
      club: '',
      coach: '',
      mainEventId: '200fly',
      mainPool: 50,
      mainStroke: 'fly',
      currentSeasonId: season.id,
    },
    settings: {
      theme: 'system',
      weeklyDistanceTarget: 30000,
      weeklySessionsTarget: 8,
      onboarded: false,
    },
    seasons: [season],
    trainings: [],
    competitions: [],
    results: [],
    goals: [],
    events: [],
    timeline: [],
    customEvents: [],
    meta: { createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), deleted: [] },
  };
}

/** Accepts anything loaded from storage or an import file and returns a valid state. */
export function normalizeState(raw) {
  const base = createEmptyState();
  if (!raw || typeof raw !== 'object') return base;
  const s = migrate(raw);
  const out = {
    ...base,
    schemaVersion: SCHEMA_VERSION,
    profile: { ...base.profile, ...(s.profile || {}) },
    settings: { ...base.settings, ...(s.settings || {}) },
    meta: { ...base.meta, ...(s.meta || {}) },
  };
  for (const c of COLLECTIONS) {
    out[c] = Array.isArray(s[c]) ? s[c].filter((x) => x && typeof x === 'object' && x.id) : base[c];
  }
  if (!out.seasons.length) out.seasons = base.seasons;
  if (!out.seasons.some((x) => x.id === out.profile.currentSeasonId)) out.profile.currentSeasonId = out.seasons[0].id;
  if (!Array.isArray(out.meta.deleted)) out.meta.deleted = [];
  return out;
}

// Versioned migrations: add a step here whenever the stored shape changes.
function migrate(raw) {
  let s = { ...raw };
  const v = Number(s.schemaVersion) || 1;
  if (v > SCHEMA_VERSION) console.warn('Dane zapisane nowszą wersją aplikacji.');
  return s;
}

export function allEvents(state) {
  return [...DEFAULT_EVENTS, ...(state.customEvents || [])];
}

export function currentSeason(state) {
  return state.seasons.find((s) => s.id === state.profile.currentSeasonId) ?? state.seasons[0];
}

export function stamp(item, isNew) {
  const now = new Date().toISOString();
  return isNew ? { ...item, createdAt: item.createdAt || now, updatedAt: now } : { ...item, updatedAt: now };
}

export const isPast = (iso) => iso < today();
