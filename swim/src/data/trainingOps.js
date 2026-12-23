// Operations on training records shared by the editors, the plan and the calendar.
import { addDays, diffDays, parseDate, startOfWeek } from '../lib/dates.js';
import { resolveDistance } from '../lib/stats.js';
import { uid } from '../lib/id.js';

/** A new planned session with the same plan and none of the things recorded during the original. */
export function freshCopy(t, patch = {}) {
  const { createdAt, updatedAt, ...plan } = t;
  return {
    ...plan,
    id: uid('tra'),
    status: 'planned',
    missedReason: '',
    statusNote: '',
    postponedTo: '',
    postponedTime: '',
    postponedFrom: '',
    calories: null,
    hrAvg: null,
    hrMax: null,
    mood: null,
    fatigue: null,
    quality: null,
    notes: '',
    techniqueNotes: '',
    milestone: false,
    milestoneTitle: '',
    seriesId: '',
    scheduleId: '',
    slotId: '',
    scheduleDate: '',
    ...(t.swim ? { swim: { ...t.swim, actualDistance: null } } : {}),
    ...patch,
  };
}

/** Swim data for a session being marked as done: an empty distance falls back to the plan. */
export const completedSwim = (swim, actualDistance) => ({ ...swim, actualDistance: resolveDistance({ ...swim, actualDistance }) });

export const MAX_REPEATS = 200;

/**
 * Dates of a repeating session after `date` (the first one is not included).
 * days: weekday indexes, 0 = Monday. everyWeeks: 1 or 2. until: inclusive ISO date.
 */
export function repeatDates({ date, days, everyWeeks = 1, until }) {
  if (!parseDate(date) || !parseDate(until) || !days.length) return [];
  const out = [];
  for (let wk = startOfWeek(date); wk <= until && out.length < MAX_REPEATS; wk = addDays(wk, 7 * everyWeeks)) {
    for (const d of [...days].sort((a, b) => a - b)) {
      const iso = addDays(wk, d);
      if (iso > date && iso <= until && out.length < MAX_REPEATS) out.push(iso);
    }
  }
  return out;
}

const seriesKey = (t) => t.seriesId || t.id;

/** Later members of the series that are still only planned – the ones an edit may touch. */
export function followingInSeries(list, t) {
  const key = seriesKey(t);
  return list.filter((x) => x.id !== t.id && seriesKey(x) === key && x.date > t.date && (x.status ?? 'planned') === 'planned');
}

const PLAN_FIELDS = ['title', 'time', 'durationMin'];

/** Copies the plan of `edited` to other sessions of the series, moving them by the same number of days. */
export function applyToSeries(before, edited, others) {
  const shift = diffDays(before.date, edited.date);
  return others.map((x) => {
    const next = { ...x, date: addDays(x.date, shift) };
    for (const k of PLAN_FIELDS) next[k] = edited[k];
    if (edited.swim) next.swim = { ...edited.swim, actualDistance: x.swim?.actualDistance ?? null };
    if (edited.dry) next.dry = edited.dry;
    if (edited.recovery) next.recovery = edited.recovery;
    return next;
  });
}

/**
 * Keeps a postponed session and its replacement consistent, so that one session is never
 * counted twice. Returns what to save and remove besides the edited record itself.
 */
export function postponeEffects(trainings, before, next, createReplacement) {
  const linked = before ? trainings.find((t) => t.postponedFrom === before.id) : null;
  if (next.status === 'postponed') {
    if (linked) return linked.status === 'planned' ? { save: [{ ...linked, date: next.postponedTo, time: next.postponedTime || linked.time }], remove: [] } : { save: [], remove: [] };
    if (!createReplacement) return { save: [], remove: [] };
    return { save: [freshCopy(next, { date: next.postponedTo, time: next.postponedTime || next.time, postponedFrom: next.id })], remove: [] };
  }
  // No longer postponed: the untouched replacement would be the same session a second time.
  return { save: [], remove: linked?.status === 'planned' ? [linked.id] : [] };
}
