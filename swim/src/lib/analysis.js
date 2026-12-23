// Period comparisons, regularity, season and week summaries. Everything is computed from saved
// records; when there is nothing to compare, the value is null – never an estimate.
import { addDays, addMonths, diffDays, endOfMonth, isBetween, startOfMonth, startOfWeek, today, weekDays } from './dates.js';
import { annotatePB, attendance, bestOf, competitionEnd, isDone, pbStats, resultKey, timedResults, totals, trainingsInRange } from './stats.js';

export function periodMetrics(state, from, to) {
  const list = trainingsInRange(state.trainings, from, to);
  const tt = totals(list);
  const att = attendance(list);
  const done = list.filter(isDone);
  return { from, to, ...tt, att, rate: att.rate, days: new Set(done.map((t) => t.date)).size, avgSwim: tt.byKind.swim - tt.withoutDistance > 0 ? tt.distance / (tt.byKind.swim - tt.withoutDistance) : null, pbs: pbStats(state.results, from, to) };
}

/** [from, to] of the week / month / season containing `iso`. */
export function periodRange(kind, iso, season) {
  if (kind === 'week') return [startOfWeek(iso), addDays(startOfWeek(iso), 6)];
  if (kind === 'month') return [startOfMonth(iso), endOfMonth(iso)];
  return [season.startDate, season.endDate];
}

export function previousSeason(state, season) {
  return state.seasons.filter((s) => s.id !== season.id && s.startDate < season.startDate).sort((a, b) => b.startDate.localeCompare(a.startDate))[0] ?? null;
}

/**
 * Compares a period with the previous one. A period still in progress is compared with the
 * same number of days of the previous one, so half a week is never set against a full week.
 */
export function comparePeriods(state, kind, iso, season, asOf = today()) {
  const [from, to] = periodRange(kind, iso, season);
  let prev;
  if (kind === 'week') prev = [addDays(from, -7), addDays(from, -1)];
  else if (kind === 'month') prev = periodRange('month', addMonths(from, -1));
  else {
    const p = previousSeason(state, season);
    prev = p ? [p.startDate, p.endDate] : null;
  }
  const inProgress = from <= asOf && asOf < to;
  const end = inProgress ? asOf : to;
  let prevEnd = prev?.[1];
  if (prev && inProgress) {
    const same = addDays(prev[0], diffDays(from, asOf));
    if (same < prevEnd) prevEnd = same;
  }
  return { current: periodMetrics(state, from, end), previous: prev ? periodMetrics(state, prev[0], prevEnd) : null, from, to, inProgress };
}

/** { diff, pct } or null when either side is missing; pct is null when the base is zero. */
export function delta(current, previous) {
  if (current == null || previous == null) return null;
  return { diff: current - previous, pct: previous ? (current - previous) / previous : null };
}

/* ------------------------------------------------------------------ regularity */

/**
 * How regularly the athlete trains. A week counts towards the streak when it reaches `target`
 * completed sessions (any session when no target is set). The current week extends the streak
 * once reached, but does not break it while it is still in progress.
 */
export function regularity(trainings, { from = '', to = today(), target = 0, asOf = today() } = {}) {
  const end = !to || to > asOf ? asOf : to;
  const done = trainings.filter((t) => isDone(t) && isBetween(t.date, from, end));
  const byDay = new Map();
  for (const t of done) byDay.set(t.date, (byDay.get(t.date) || 0) + 1);
  const days = [...byDay.keys()].sort();
  const weekday = Array(7).fill(0);
  for (const d of days) weekday[(diffDays('2024-01-01', d) % 7 + 7) % 7] += 1;
  if (!days.length) return { days: 0, weeks: 0, daysPerWeek: null, current: 0, longest: 0, longestBreak: null, weekday, byDay, need: Math.max(1, target) };

  const need = Math.max(1, target);
  const perWeek = new Map();
  for (const t of done) perWeek.set(startOfWeek(t.date), (perWeek.get(startOfWeek(t.date)) || 0) + 1);
  const firstWeek = startOfWeek(days[0]);
  const lastWeek = startOfWeek(end);
  let run = 0;
  let longest = 0;
  let weeks = 0;
  for (let w = firstWeek; w <= lastWeek; w = addDays(w, 7)) {
    weeks += 1;
    if ((perWeek.get(w) || 0) >= need) run += 1;
    else if (w !== startOfWeek(asOf)) run = 0;
    longest = Math.max(longest, run);
  }
  let longestBreak = null;
  for (let i = 1; i < days.length; i++) {
    const gap = diffDays(days[i - 1], days[i]) - 1;
    if (gap > 0 && (!longestBreak || gap > longestBreak.days)) longestBreak = { days: gap, from: addDays(days[i - 1], 1), to: addDays(days[i], -1) };
  }
  return { days: days.length, weeks, daysPerWeek: days.length / Math.max(1, (diffDays(days[0], end) + 1) / 7), current: run, longest, longestBreak, weekday, byDay, need };
}

/* ------------------------------------------------------------------ records */

/** Every record ever set, newest first, with the previous best and the improvement. */
export function recordHistory(results) {
  const ann = annotatePB(results);
  return timedResults(results)
    .filter((r) => ann.get(r.id)?.isPB)
    .map((r) => ({ r, ...ann.get(r.id) }))
    .sort((a, b) => b.r.date.localeCompare(a.r.date) || a.r.timeMs - b.r.timeMs);
}

/* ------------------------------------------------------------------ week & season */

export function weekSummary(state, iso, asOf = today()) {
  const [from, to] = periodRange('week', iso);
  const cmp = comparePeriods(state, 'week', iso, null, asOf);
  const list = trainingsInRange(state.trainings, from, to);
  const planned = list.filter((t) => t.status !== 'cancelled' && t.status !== 'postponed');
  const byDay = weekDays(from).map((date) => ({ date, ...totals(list.filter((t) => t.date === date)) }));
  const records = recordHistory(state.results).filter((x) => isBetween(x.r.date, from, to));
  return {
    ...cmp,
    list,
    planned: planned.length,
    plannedDistance: planned.reduce((s, t) => s + (t.kind === 'swim' ? Number(t.swim?.plannedDistance) || 0 : 0), 0),
    byDay,
    records,
    competitions: state.competitions.filter((c) => c.startDate <= to && competitionEnd(c) >= from),
    wellness: wellnessAverages(state.wellness, from, to),
    hasData: cmp.current.sessions > 0 || cmp.current.att.missed > 0 || records.length > 0,
  };
}

export function seasonSummary(state, season, asOf = today()) {
  const { startDate: from, endDate: to } = season;
  const comps = state.competitions.filter((c) => isBetween(c.startDate, from, to));
  const results = timedResults(state.results).filter((r) => isBetween(r.date, from, to));
  const groups = new Map();
  for (const r of results) {
    const k = resultKey(r.eventId, r.pool);
    groups.set(k, [...(groups.get(k) || []), r]);
  }
  const records = recordHistory(state.results).filter((x) => isBetween(x.r.date, from, to));
  const place = (n) => results.filter((r) => Number(r.place) === n).length;
  return {
    ...comparePeriods(state, 'season', from, season, asOf),
    competitions: { total: comps.length, past: comps.filter((c) => competitionEnd(c) < asOf).length },
    starts: results.length,
    medals: [place(1), place(2), place(3)],
    best: [...groups.values()].map(bestOf).filter(Boolean),
    records,
    goals: state.goals.filter((g) => g.status === 'achieved' && isBetween(g.achievedAt || g.deadline || '', from, to)),
    regularity: regularity(state.trainings, { from, to, target: state.settings.weeklySessionsTarget, asOf }),
  };
}

/* ------------------------------------------------------------------ wellness */

export const WELLNESS_KEYS = ['sleepHours', 'sleepQuality', 'mood', 'energy', 'soreness', 'stress', 'restingHr'];

/** Averages of what was entered; null when a value was never entered in the period. */
export function wellnessAverages(wellness = [], from, to) {
  const list = wellness.filter((w) => isBetween(w.date, from, to));
  const out = { count: list.length };
  for (const k of WELLNESS_KEYS) {
    const xs = list.map((w) => Number(w[k])).filter((x) => x > 0);
    out[k] = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  }
  return out;
}

/* ------------------------------------------------------------------ competition preparation */

export function competitionPrep(state, comp, asOf = today()) {
  const last = [addDays(asOf, -27), asOf];
  const before = [addDays(asOf, -55), addDays(asOf, -28)];
  const ahead = trainingsInRange(state.trainings, asOf, addDays(comp.startDate, -1)).filter((t) => t.status === 'planned');
  const best = (eventId, pool) => bestOf(timedResults(state.results).filter((r) => r.eventId === eventId && Number(r.pool) === Number(pool)));
  const events = new Map();
  for (const r of state.results.filter((x) => x.competitionId === comp.id)) {
    const k = resultKey(r.eventId, r.pool);
    if (events.has(k)) continue;
    const goal = state.goals.find((g) => g.status === 'active' && g.metric === 'time' && g.eventId === r.eventId && Number(g.pool || 50) === Number(r.pool));
    events.set(k, { eventId: r.eventId, pool: r.pool, pb: best(r.eventId, r.pool), goalMs: goal?.targetMs ?? null });
  }
  return {
    days: diffDays(asOf, comp.startDate),
    last: periodMetrics(state, ...last),
    before: periodMetrics(state, ...before),
    ahead: { sessions: ahead.length, distance: ahead.reduce((s, t) => s + (t.kind === 'swim' ? Number(t.swim?.plannedDistance) || 0 : 0), 0) },
    events: [...events.values()],
    goals: state.goals.filter((g) => g.competitionId === comp.id),
    wellness: wellnessAverages(state.wellness, addDays(asOf, -6), asOf),
  };
}
