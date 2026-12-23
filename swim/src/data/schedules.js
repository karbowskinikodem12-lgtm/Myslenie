// Fixed weekly schedules. A schedule holds weekly slots; its sessions are ordinary training
// records, created a few weeks ahead, so the plan, calendar, journal and statistics need no
// special handling. Ids are built from the schedule, slot and date: the same session can never
// be created twice, also after merging data from two devices.
import { addDays, parseDate, startOfWeek, today } from '../lib/dates.js';

export const WEEKS_AHEAD = 12;

const max = (a, b) => (a > b ? a : b);
const weekday = (iso) => (parseDate(iso).getDay() + 6) % 7;

/** The planned session a slot gives on one date. */
export function occurrence(schedule, slot, date) {
  return {
    id: `${schedule.id}_${slot.id}_${date}`,
    scheduleId: schedule.id,
    slotId: slot.id,
    scheduleDate: date,
    kind: slot.kind,
    title: slot.title || '',
    date,
    time: slot.time,
    durationMin: slot.durationMin ?? null,
    status: 'planned',
    swim: slot.kind === 'swim' ? { pool: slot.place || '', poolLength: slot.poolLength || 25, plannedDistance: slot.plannedDistance ?? null, actualDistance: null, strokes: [], blocks: [] } : undefined,
    dry: slot.kind === 'dry' ? { category: slot.category || 'strength', exercises: [], place: slot.place || '' } : undefined,
    recovery: slot.kind === 'recovery' ? { category: slot.category || 'physio', place: slot.place || '' } : undefined,
  };
}

export function occurrences(schedule, from, to) {
  const out = [];
  for (let d = max(from, schedule.startDate); d <= to && !(schedule.endDate && d > schedule.endDate); d = addDays(d, 1)) {
    if ((schedule.breaks ?? []).some((b) => d >= b.from && d <= b.to)) continue;
    const wd = weekday(d);
    for (const slot of schedule.slots) if (slot.days.includes(wd)) out.push(occurrence(schedule, slot, d));
  }
  return out;
}

/** Last day for which sessions should already exist. */
export function horizon(schedule, asOf = today()) {
  const end = addDays(max(asOf, schedule.startDate), WEEKS_AHEAD * 7);
  return schedule.endDate && schedule.endDate < end ? schedule.endDate : end;
}

const plan = (t) =>
  JSON.stringify([t.kind, t.title || '', t.date, t.time || '', Number(t.durationMin) || 0, t.swim?.pool || t.dry?.place || t.recovery?.place || '', t.swim?.poolLength ?? 0, Number(t.swim?.plannedDistance) || 0, t.swim?.blocks?.length ?? 0, t.swim?.strokes?.length ?? 0, t.dry?.exercises?.length ?? 0, t.dry?.category || t.recovery?.category || '']);

/** A session changed or commented on by hand; a change of the schedule must leave it alone. */
function isCustom(schedule, t) {
  const slot = schedule.slots.find((s) => s.id === t.slotId);
  return !slot || !!t.notes || !!t.techniqueNotes || !!t.milestone || plan(t) !== plan(occurrence(schedule, slot, t.scheduleDate));
}

/** Another session (not from this schedule) already planned at the same day and hour. */
function occupied(trainings, scheduleId) {
  const taken = new Set(trainings.filter((t) => t.scheduleId !== scheduleId).map((t) => `${t.date}|${t.time || ''}|${t.kind}`));
  return (o) => taken.has(`${o.date}|${o.time}|${o.kind}`);
}

export const upcomingOf = (trainings, scheduleId, asOf = today()) => trainings.filter((t) => t.scheduleId === scheduleId && t.status === 'planned' && t.date >= asOf);

/** Sessions to add because time has passed; null when nothing is due. Sessions deleted by hand do not return. */
export function extendSchedule(schedule, trainings, asOf = today()) {
  if (!schedule.active) return null;
  const until = horizon(schedule, asOf);
  if (schedule.generatedUntil && until <= schedule.generatedUntil) return null;
  const from = schedule.generatedUntil ? max(asOf, addDays(schedule.generatedUntil, 1)) : asOf;
  const present = new Set(trainings.map((t) => t.id));
  const busy = occupied(trainings, schedule.id);
  return { until, items: occurrences(schedule, from, until).filter((o) => !present.has(o.id) && !busy(o)) };
}

/**
 * What has to change in the plan when a schedule is added or edited (`before` = null for a new
 * one). Only untouched future sessions are updated or removed; completed, missed, hand-edited
 * and individually deleted ones stay as they are.
 */
export function reconcileSchedule(trainings, before, next, asOf = today()) {
  const until = next.active ? horizon(next, asOf) : '';
  const upcoming = before ? upcomingOf(trainings, next.id, asOf) : [];
  const untouched = new Map(upcoming.filter((t) => !isCustom(before, t)).map((t) => [t.id, t]));
  const present = new Set(trainings.map((t) => t.id));
  const deleted = new Set(before?.active && before.generatedUntil ? occurrences(before, asOf, before.generatedUntil).map((o) => o.id).filter((id) => !present.has(id)) : []);
  const busy = occupied(trainings, next.id);

  const wanted = next.active ? occurrences(next, asOf, until) : [];
  const wantedIds = new Set(wanted.map((o) => o.id));
  const add = [];
  const update = [];
  let skipped = 0;
  for (const o of wanted) {
    const mine = untouched.get(o.id);
    if (mine) {
      if (plan(mine) !== plan(o)) update.push(o);
    } else if (!present.has(o.id) && !deleted.has(o.id)) {
      if (busy(o)) skipped += 1;
      else add.push(o);
    }
  }
  return { schedule: { ...next, generatedUntil: until }, add, update, remove: [...untouched.keys()].filter((id) => !wantedIds.has(id)), skipped, kept: upcoming.length - untouched.size };
}

export function weeklyTotals(schedule) {
  return schedule.slots.reduce(
    (a, s) => ({ sessions: a.sessions + s.days.length, minutes: a.minutes + s.days.length * (Number(s.durationMin) || 0), distance: a.distance + (s.kind === 'swim' ? s.days.length * (Number(s.plannedDistance) || 0) : 0) }),
    { sessions: 0, minutes: 0, distance: 0 },
  );
}

export function scheduleStatus(s, asOf = today()) {
  if (s.endDate && s.endDate < asOf) return 'ended';
  if (!s.active) return 'paused';
  return s.startDate > asOf ? 'upcoming' : 'active';
}

/** Slots describing the sessions already planned in the week of `iso`; same session on several days = one slot. */
export function slotsFromWeek(trainings, iso, newId) {
  const from = startOfWeek(iso);
  const to = addDays(from, 6);
  const groups = new Map();
  for (const t of trainings) {
    if (t.date < from || t.date > to || !t.time || t.status === 'cancelled' || t.status === 'postponed') continue;
    const slot = { kind: t.kind, title: t.title || '', time: t.time, durationMin: t.durationMin ?? null, place: t.swim?.pool || t.dry?.place || t.recovery?.place || '', poolLength: t.swim?.poolLength || 25, plannedDistance: t.swim?.plannedDistance ?? null, category: t.dry?.category || t.recovery?.category || '' };
    const key = JSON.stringify(slot);
    if (!groups.has(key)) groups.set(key, { id: newId(), ...slot, days: [] });
    const g = groups.get(key);
    if (!g.days.includes(weekday(t.date))) g.days.push(weekday(t.date));
  }
  return [...groups.values()].map((g) => ({ ...g, days: g.days.sort() })).sort((a, b) => a.days[0] - b.days[0] || a.time.localeCompare(b.time));
}
