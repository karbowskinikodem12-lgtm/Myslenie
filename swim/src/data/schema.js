import { DEFAULT_EVENTS, GOAL_STATUS, TRAINING_KINDS, TRAINING_STATUS } from './constants.js';
import { parseDate } from '../lib/dates.js';

// 3: `schedules` collection (fixed weekly schedules).
// 2: `wellness` collection, `quarantine` for unreadable records, `meta.demo`.
export const SCHEMA_VERSION = 3;

export const COLLECTIONS = ['seasons', 'trainings', 'competitions', 'results', 'goals', 'events', 'timeline', 'customEvents', 'wellness', 'schedules'];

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
    wellness: [],
    schedules: [],
    quarantine: [],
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
    quarantine: Array.isArray(s.quarantine) ? [...s.quarantine] : [],
  };
  for (const c of COLLECTIONS) {
    out[c] = Array.isArray(s[c]) ? [] : base[c];
    if (!Array.isArray(s[c])) continue;
    const seen = new Set();
    for (const item of s[c]) {
      const fixed = repairRecord(c, item);
      if (fixed && !seen.has(fixed.id)) {
        seen.add(fixed.id);
        out[c].push(fixed);
      } else if (item != null) out.quarantine.push({ collection: c, item });
    }
  }
  if (!out.seasons.length) out.seasons = base.seasons;
  if (!out.seasons.some((x) => x.id === out.profile.currentSeasonId)) out.profile.currentSeasonId = out.seasons[0].id;
  if (!Array.isArray(out.meta.deleted)) out.meta.deleted = [];
  return out;
}

const DATE_FIELD = { trainings: 'date', competitions: 'startDate', results: 'date', events: 'date', timeline: 'date', wellness: 'date', schedules: 'startDate' };

/**
 * One damaged record must never take the whole app down. Fields with a safe default are
 * repaired; a record without an id or a readable date returns null and is kept in
 * `quarantine` (still part of every backup) instead of being deleted.
 */
function repairRecord(collection, item) {
  if (!item || typeof item !== 'object' || !item.id) return null;
  const dateField = DATE_FIELD[collection];
  if (dateField && !parseDate(item[dateField])) return null;
  if (collection === 'seasons') return parseDate(item.startDate) && parseDate(item.endDate) ? { ...item, name: String(item.name || 'Sezon') } : null;
  if (collection === 'trainings') {
    const t = { ...item };
    if (!TRAINING_KINDS[t.kind]) t.kind = t.dry ? 'dry' : t.recovery ? 'recovery' : 'swim';
    if (!TRAINING_STATUS[t.status]) t.status = 'planned';
    if (t.swim && !Array.isArray(t.swim.blocks)) t.swim = { ...t.swim, blocks: [] };
    if (t.swim?.blocks?.some((b) => !Array.isArray(b?.sets))) t.swim = { ...t.swim, blocks: t.swim.blocks.filter(Boolean).map((b) => ({ ...b, sets: Array.isArray(b.sets) ? b.sets : [] })) };
    return t;
  }
  if (collection === 'schedules') {
    const list = (x) => (Array.isArray(x) ? x : []);
    return {
      ...item,
      name: String(item.name || 'Grafik'),
      active: item.active !== false,
      slots: list(item.slots).filter((s) => s?.id && s.time && Array.isArray(s.days)).map((s) => ({ ...s, kind: TRAINING_KINDS[s.kind] ? s.kind : 'swim' })),
      breaks: list(item.breaks).filter((b) => parseDate(b?.from) && parseDate(b?.to)),
    };
  }
  if (collection === 'competitions') return { ...item, name: String(item.name || 'Zawody'), priority: item.priority || 'normal' };
  if (collection === 'goals') return { ...item, title: String(item.title || 'Cel'), status: GOAL_STATUS[item.status] ? item.status : 'active' };
  return item;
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

/**
 * Joins two copies of the data (e.g. phone + computer). Per record the newer version wins and
 * nothing is removed, except records deleted here after the other copy last changed them.
 */
export function mergeStates(current, incoming) {
  const a = normalizeState(current);
  const b = normalizeState(incoming);
  const deleted = new Map(a.meta.deleted.map((d) => [`${d.collection}|${d.id}`, d.at]));
  const out = { ...a };
  for (const c of COLLECTIONS) {
    const byId = new Map(a[c].map((x) => [x.id, x]));
    for (const x of b[c]) {
      const mine = byId.get(x.id);
      const goneAt = deleted.get(`${c}|${x.id}`);
      if (!mine && goneAt && goneAt >= (x.updatedAt || '')) continue;
      if (!mine || (x.updatedAt || '') > (mine.updatedAt || '')) byId.set(x.id, x);
    }
    out[c] = [...byId.values()];
  }
  // A file without a profile (e.g. results only) must not blank out the one here.
  if (!a.profile.firstName && b.profile.firstName) out.profile = b.profile;
  out.meta = { ...a.meta, updatedAt: new Date().toISOString() };
  return normalizeState(out);
}
