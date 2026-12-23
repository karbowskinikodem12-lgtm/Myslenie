// All statistics are derived from stored records – nothing here is hard-coded or estimated.
import { addDays, endOfMonth, isBetween, startOfMonth, startOfWeek, toDateTime, today, addMonths, plural } from './dates.js';
import { allEvents, currentSeason } from '../data/schema.js';
import { eventName, MISSED_REASONS } from '../data/constants.js';
import { formatSwimTime, formatDistance } from './time.js';

/* ------------------------------------------------------------------ trainings */

export const isDone = (t) => t.status === 'done';

export function trainingStart(t) {
  return toDateTime(t.date, t.time || '00:00');
}

export function trainingsInRange(trainings, from, to) {
  return trainings.filter((t) => isBetween(t.date, from, to));
}

export function seasonTrainings(state, season = currentSeason(state)) {
  return trainingsInRange(state.trainings, season?.startDate, season?.endDate);
}

/** Metres counted for a completed session: entered, else planned, else the sum of written sets. */
export function resolveDistance(swim) {
  for (const v of [swim?.actualDistance, swim?.plannedDistance, blocksDistance(swim?.blocks)]) {
    const n = Number(v);
    if (v !== '' && v != null && Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

/** Distance actually swum (only completed swim sessions count). */
export function swimDistance(t) {
  if (t.kind !== 'swim' || !isDone(t)) return 0;
  return Number(t.swim?.actualDistance) || 0;
}

export function blocksDistance(blocks = []) {
  return blocks.reduce(
    (sum, b) => sum + (b.sets || []).reduce((s, set) => s + setDistance(set), 0),
    0,
  );
}

const count = (v) => (v === '' || v == null ? 1 : Math.max(0, Number(String(v).replace(',', '.')) || 0));

/** rounds × reps × metres; an empty number of reps means one, exactly as it is displayed. */
export function setDistance(set) {
  return Math.round(count(set.rounds) * count(set.reps) * (Math.max(0, Number(String(set.distance ?? '').replace(',', '.'))) || 0));
}

/** Metres per stroke from the written sets: [[strokeId, metres]], largest first. */
export function strokeDistances(blocks = []) {
  const m = new Map();
  for (const b of blocks) for (const s of b.sets || []) if (setDistance(s)) m.set(s.stroke, (m.get(s.stroke) || 0) + setDistance(s));
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

export function totals(trainings) {
  const done = trainings.filter(isDone);
  const t = {
    sessions: done.length,
    distance: 0,
    duration: 0,
    calories: 0,
    byKind: { swim: 0, dry: 0, recovery: 0 },
    withCalories: 0,
    withoutDistance: 0,
    durationByKind: { swim: 0, dry: 0, recovery: 0 },
  };
  for (const x of done) {
    t.distance += swimDistance(x);
    t.duration += Number(x.durationMin) || 0;
    t.calories += Number(x.calories) || 0;
    if (Number(x.calories) > 0) t.withCalories += 1;
    if (x.kind === 'swim' && !swimDistance(x)) t.withoutDistance += 1;
    t.byKind[x.kind] = (t.byKind[x.kind] || 0) + 1;
    t.durationByKind[x.kind] = (t.durationByKind[x.kind] || 0) + (Number(x.durationMin) || 0);
  }
  return t;
}

/**
 * Attendance. A club cancellation or a postponement is not the athlete's absence,
 * so the rate is done / (done + missed). Past sessions still marked "planned" are
 * reported as awaiting a status, never silently counted as missed.
 */
export function attendance(trainings, asOf = today()) {
  const a = { scheduled: trainings.length, done: 0, missed: 0, cancelled: 0, postponed: 0, upcoming: 0, pending: 0, rate: null, reasons: {} };
  MISSED_REASONS.forEach((r) => (a.reasons[r.id] = 0));
  for (const t of trainings) {
    if (t.status === 'done') a.done += 1;
    else if (t.status === 'missed') {
      a.missed += 1;
      const r = t.missedReason || 'other';
      a.reasons[r] = (a.reasons[r] || 0) + 1;
    } else if (t.status === 'cancelled') a.cancelled += 1;
    else if (t.status === 'postponed') a.postponed += 1;
    else if (t.date < asOf) a.pending += 1;
    else a.upcoming += 1;
  }
  const counted = a.done + a.missed;
  a.rate = counted ? a.done / counted : null;
  return a;
}

export function pendingTrainings(trainings, asOf = today()) {
  return trainings.filter((t) => t.status === 'planned' && t.date < asOf).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

export function nextTraining(trainings, now = new Date()) {
  return (
    trainings
      .filter((t) => t.status === 'planned')
      .map((t) => ({ t, at: endOfTraining(t) }))
      .filter(({ at }) => at && at >= now)
      .sort((a, b) => trainingStart(a.t) - trainingStart(b.t))[0]?.t ?? null
  );
}

function endOfTraining(t) {
  const start = trainingStart(t);
  if (!start) return null;
  // Without a time the session stays "next" for the whole day.
  if (!t.time) return toDateTime(t.date, '23:59');
  return new Date(start.getTime() + (Number(t.durationMin) || 60) * 60000);
}

/** Last `weeks` Monday-based weeks ending with the week containing `endIso`. */
export function weeklySeries(trainings, weeks = 12, endIso = today()) {
  const last = startOfWeek(endIso);
  const out = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const from = addDays(last, -7 * i);
    const to = addDays(from, 6);
    const list = trainingsInRange(trainings, from, to);
    const tt = totals(list);
    out.push({ key: from, from, to, distance: tt.distance, sessions: tt.sessions, duration: tt.duration, calories: tt.calories });
  }
  return out;
}

/** Monthly series between two dates (inclusive). */
export function monthlySeries(trainings, fromIso, toIso) {
  const out = [];
  let m = startOfMonth(fromIso);
  let guard = 0;
  while (m <= toIso && guard++ < 120) {
    const end = endOfMonth(m);
    const tt = totals(trainingsInRange(trainings, m, end));
    const att = attendance(trainingsInRange(trainings, m, end));
    out.push({ key: m, from: m, to: end, distance: tt.distance, sessions: tt.sessions, duration: tt.duration, calories: tt.calories, rate: att.rate });
    m = addMonths(m, 1);
  }
  return out;
}

/* ------------------------------------------------------------------ results & PBs */

export const resultKey = (eventId, pool) => `${eventId}|${pool}`;

export function timedResults(results) {
  return results.filter((r) => Number(r.timeMs) > 0 && !r.dq);
}

const ROUND_ORDER = { heat: 0, timed: 0, relay: 0, semi: 1, final: 2 };
// On one day: heats before finals, then by start time, then in order of entry.
const chrono = (a, b) =>
  (a.date || '').localeCompare(b.date || '') ||
  (ROUND_ORDER[a.round] ?? 0) - (ROUND_ORDER[b.round] ?? 0) ||
  (a.startTime || '').localeCompare(b.startTime || '') ||
  (a.createdAt || '').localeCompare(b.createdAt || '');

/**
 * Walks every result in chronological order and marks those that beat the previous
 * best on the same event and pool length. Returns Map<id, {isPB, prevBestMs, improvementMs}>.
 */
export function annotatePB(results) {
  const best = new Map();
  const out = new Map();
  for (const r of [...timedResults(results)].sort(chrono)) {
    if (r.countsForPB === false) {
      out.set(r.id, { isPB: false, prevBestMs: best.get(resultKey(r.eventId, r.pool)) ?? null, improvementMs: null });
      continue;
    }
    const k = resultKey(r.eventId, r.pool);
    const prev = best.get(k);
    const isPB = prev == null || r.timeMs < prev;
    out.set(r.id, { isPB, prevBestMs: prev ?? null, improvementMs: isPB && prev != null ? prev - r.timeMs : null, first: prev == null });
    if (isPB) best.set(k, r.timeMs);
  }
  return out;
}

export function personalBests(results) {
  const map = new Map();
  for (const r of timedResults(results)) {
    if (r.countsForPB === false) continue;
    const k = resultKey(r.eventId, r.pool);
    const cur = map.get(k);
    if (!cur || r.timeMs < cur.timeMs || (r.timeMs === cur.timeMs && chrono(r, cur) < 0)) map.set(k, r);
  }
  return map;
}

/** Fastest result that counts for records; earlier one wins a tie. */
export function bestOf(list) {
  return list.filter((r) => r.countsForPB !== false).reduce((b, r) => (!b || r.timeMs < b.timeMs ? r : b), null);
}

export function resultsFor(results, eventId, pool) {
  return timedResults(results)
    .filter((r) => r.eventId === eventId && (pool == null || Number(r.pool) === Number(pool)))
    .sort(chrono);
}

export function pbHistory(results, eventId, pool) {
  const ann = annotatePB(results);
  return resultsFor(results, eventId, pool).filter((r) => ann.get(r.id)?.isPB);
}

export function lastResult(results, eventId, pool) {
  const list = resultsFor(results, eventId, pool);
  return list[list.length - 1] ?? null;
}

export const pbCountInRange = (results, from, to) => pbStats(results, from, to).total;

/** Records in a period. The first ever result in an event is reported apart: it beats nothing. */
export function pbStats(results, from, to) {
  const ann = annotatePB(results);
  const list = timedResults(results).filter((r) => isBetween(r.date, from, to) && ann.get(r.id)?.isPB);
  const first = list.filter((r) => ann.get(r.id).first).length;
  return { total: list.length, first, improved: list.length - first };
}

/** For each event/pool with results in the range: first, best, last and the change. */
export function resultChanges(state, from, to) {
  const events = allEvents(state);
  const pbs = personalBests(state.results);
  const groups = new Map();
  for (const r of timedResults(state.results)) {
    if (!isBetween(r.date, from, to) || r.countsForPB === false) continue;
    const k = resultKey(r.eventId, r.pool);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  return [...groups.entries()]
    .map(([k, list]) => {
      list.sort(chrono);
      const [eventId, pool] = k.split('|');
      const first = list[0];
      const last = list[list.length - 1];
      const best = list.reduce((b, r) => (r.timeMs < b.timeMs ? r : b), first);
      const ev = events.find((e) => e.id === eventId);
      return {
        key: k,
        eventId,
        pool: Number(pool),
        name: eventName(ev),
        count: list.length,
        first,
        last,
        best,
        pb: pbs.get(k) ?? null,
        changeMs: list.length > 1 ? best.timeMs - first.timeMs : null,
        changePct: list.length > 1 ? (best.timeMs - first.timeMs) / first.timeMs : null,
      };
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/* ------------------------------------------------------------------ competitions */

export function competitionEnd(c) {
  return c.endDate && c.endDate >= c.startDate ? c.endDate : c.startDate;
}

export function upcomingCompetitions(competitions, asOf = today()) {
  return competitions.filter((c) => competitionEnd(c) >= asOf).sort((a, b) => a.startDate.localeCompare(b.startDate));
}

export function pastCompetitions(competitions, asOf = today()) {
  return competitions.filter((c) => competitionEnd(c) < asOf).sort((a, b) => b.startDate.localeCompare(a.startDate));
}

/** True when the hour of the first start is known (otherwise only days can be counted down). */
export const hasStartTime = (c, results = []) => !!c.startTime || results.some((r) => r.competitionId === c.id && r.date === c.startDate && r.startTime);

export function competitionStartDateTime(c, results = []) {
  const starts = results
    .filter((r) => r.competitionId === c.id && r.date === c.startDate && r.startTime)
    .map((r) => r.startTime)
    .sort();
  return toDateTime(c.startDate, starts[0] || c.startTime || '00:00');
}

/** Countdown parts from now to target Date. */
export function countdown(target, now = new Date()) {
  const ms = Math.max(0, target - now);
  const s = Math.floor(ms / 1000);
  return { total: ms, days: Math.floor(s / 86400), hours: Math.floor((s % 86400) / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60 };
}

/* ------------------------------------------------------------------ goals */

const clamp01 = (x) => Math.max(0, Math.min(1, x));

/** Progress 0..1 plus readable current/target values. Auto metrics are computed from data. */
export function goalProgress(goal, state) {
  const metric = goal.metric || 'manual';
  if (goal.status === 'achieved') {
    const base = metricValues(goal, state, metric);
    return { ...base, pct: 1 };
  }
  return metricValues(goal, state, metric);
}

function metricValues(goal, state, metric) {
  if (metric === 'time' && goal.eventId && goal.targetMs) {
    const pb = personalBests(state.results).get(resultKey(goal.eventId, goal.pool || 50));
    const current = pb?.timeMs ?? null;
    const baseline = Number(goal.baselineMs) || current;
    let pct = 0;
    if (current != null && current <= goal.targetMs) pct = 1;
    else if (current != null && baseline && baseline > goal.targetMs) pct = clamp01((baseline - current) / (baseline - goal.targetMs));
    return {
      pct,
      auto: true,
      current: current != null ? formatSwimTime(current) : 'brak wyniku',
      target: formatSwimTime(goal.targetMs),
      remaining: current != null && current > goal.targetMs ? `${formatSwimTime(current - goal.targetMs)} s do celu` : current != null ? 'Cel osiągnięty' : '',
    };
  }
  if (metric === 'attendance' && goal.targetValue) {
    const season = state.seasons.find((s) => s.id === goal.seasonId) ?? currentSeason(state);
    const a = attendance(trainingsInRange(state.trainings, season.startDate, season.endDate));
    const target = Number(goal.targetValue) / 100;
    return {
      pct: a.rate == null ? 0 : clamp01(a.rate / target),
      auto: true,
      current: a.rate == null ? 'brak danych' : `${Math.round(a.rate * 100)}%`,
      target: `${goal.targetValue}%`,
      remaining: '',
    };
  }
  if ((metric === 'monthDistance' || metric === 'monthSessions') && goal.month && goal.targetValue) {
    const from = `${goal.month}-01`;
    const tt = totals(trainingsInRange(state.trainings, from, endOfMonth(from)));
    const target = Number(goal.targetValue);
    if (metric === 'monthDistance') {
      const targetM = target * 1000;
      return { pct: clamp01(tt.distance / targetM), auto: true, current: formatDistance(tt.distance, { forceKm: true }), target: `${target} km`, remaining: '' };
    }
    return { pct: clamp01(tt.sessions / target), auto: true, current: `${tt.sessions}`, target: `${target} treningów`, remaining: '' };
  }
  return { pct: clamp01((Number(goal.progress) || 0) / 100), auto: false, current: goal.currentState || '', target: '', remaining: '' };
}

export function mainGoal(state) {
  const active = state.goals.filter((g) => g.status !== 'missed');
  return active.find((g) => g.isMain && g.status === 'active') ?? active.find((g) => g.isMain) ?? active.find((g) => g.type === 'season' && g.status === 'active') ?? null;
}

/* ------------------------------------------------------------------ career timeline */

export function buildTimeline(state) {
  const events = allEvents(state);
  const items = [];
  for (const c of state.competitions) {
    if ((c.priority === 'main' || c.priority === 'important') && competitionEnd(c) <= today()) {
      const res = state.results.filter((r) => r.competitionId === c.id && r.timeMs && !r.dq);
      const medals = res.filter((r) => Number(r.place) >= 1 && Number(r.place) <= 3).length;
      items.push({
        id: `auto_c_${c.id}`,
        auto: true,
        type: 'competition',
        date: c.startDate,
        title: c.name,
        description: [c.city, res.length ? `${res.length} ${plural(res.length, ['start', 'starty', 'startów'])}` : '', medals ? `${medals}× podium` : ''].filter(Boolean).join(' · '),
        link: `#/zawody/${c.id}`,
      });
    }
  }
  const ann = annotatePB(state.results);
  for (const r of timedResults(state.results)) {
    const a = ann.get(r.id);
    if (!a?.isPB) continue;
    const ev = events.find((e) => e.id === r.eventId);
    items.push({
      id: `auto_pb_${r.id}`,
      auto: true,
      type: 'pb',
      date: r.date,
      title: `Rekord życiowy: ${eventName(ev)} (${r.pool} m)`,
      description: `${formatSwimTime(r.timeMs)}${a.improvementMs ? ` · poprawa o ${formatSwimTime(a.improvementMs)} s` : ' · pierwszy wynik'}`,
      link: `#/wyniki/${r.eventId}?pool=${r.pool}`,
    });
  }
  for (const g of state.goals) {
    if (g.status === 'achieved') {
      items.push({ id: `auto_g_${g.id}`, auto: true, type: 'goal', date: g.achievedAt || g.deadline || g.updatedAt?.slice(0, 10) || today(), title: `Cel osiągnięty: ${g.title}`, description: g.description || '', link: `#/cele` });
    }
  }
  for (const s of state.seasons) {
    if (s.status === 'completed') {
      const tt = totals(trainingsInRange(state.trainings, s.startDate, s.endDate));
      items.push({
        id: `auto_s_${s.id}`,
        auto: true,
        type: 'season',
        date: s.endDate,
        title: `Zakończony sezon: ${s.name}`,
        link: `#/sezon/${s.id}`,
        description: tt.sessions ? `${tt.sessions} ${plural(tt.sessions, ['trening', 'treningi', 'treningów'])} · ${formatDistance(tt.distance, { forceKm: true })}${s.notes ? ` · ${s.notes}` : ''}` : s.notes || '',
      });
    }
  }
  for (const t of state.trainings) {
    if (t.milestone) {
      items.push({
        id: `auto_t_${t.id}`,
        auto: true,
        type: t.kind === 'recovery' ? 'recovery' : 'training',
        date: t.date,
        title: t.milestoneTitle || t.title || 'Ważny trening',
        description: t.notes || '',
        link: `#/treningi/${t.id}`,
      });
    }
  }
  for (const m of state.timeline) items.push({ ...m, auto: false });
  return items.sort((a, b) => b.date.localeCompare(a.date));
}
