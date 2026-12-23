import { describe, expect, it } from 'vitest';
import { applyToSeries, completedSwim, followingInSeries, freshCopy, postponeEffects, repeatDates } from '../src/data/trainingOps.js';
import { comparePeriods, competitionPrep, delta, periodRange, recordHistory, regularity, weekSummary, wellnessAverages } from '../src/lib/analysis.js';
import { attendance, pbStats, totals } from '../src/lib/stats.js';
import { changedRecords, reducer } from '../src/data/reducer.js';
import { createEmptyState, SCHEMA_VERSION, mergeStates, normalizeState } from '../src/data/schema.js';

const swim = (id, date, x = {}) => ({ id, kind: 'swim', title: id, date, time: '17:00', durationMin: 90, status: 'planned', swim: { plannedDistance: 5000, actualDistance: null, blocks: [], strokes: [] }, ...x });
const done = (id, date, m = 4000, x = {}) => swim(id, date, { status: 'done', swim: { plannedDistance: 5000, actualDistance: m, blocks: [], strokes: [] }, ...x });
const res = (id, date, timeMs, x = {}) => ({ id, eventId: '200fly', pool: 50, date, timeMs, ...x });
const withData = (x) => normalizeState({ ...createEmptyState(), ...x });

describe('repeating sessions', () => {
  it('lists the chosen weekdays up to the end date, across DST and year end', () => {
    expect(repeatDates({ date: '2026-12-21', days: [0, 2, 4], until: '2027-01-04' })).toEqual(['2026-12-23', '2026-12-25', '2026-12-28', '2026-12-30', '2027-01-01', '2027-01-04']);
    expect(repeatDates({ date: '2026-03-23', days: [0], until: '2026-04-06' })).toEqual(['2026-03-30', '2026-04-06']);
    expect(repeatDates({ date: '2026-12-01', days: [1], everyWeeks: 2, until: '2026-12-31' })).toEqual(['2026-12-15', '2026-12-29']);
    expect(repeatDates({ date: '2026-12-01', days: [1], until: '2026-11-01' })).toEqual([]);
    expect(repeatDates({ date: '2026-12-01', days: [], until: '2027-11-01' })).toEqual([]);
  });
  it('edits only later planned sessions of the series', () => {
    const list = [swim('a', '2026-12-01', { seriesId: 'a' }), done('b', '2026-12-08', 4000, { seriesId: 'a' }), swim('c', '2026-12-15', { seriesId: 'a' }), swim('z', '2026-12-15')];
    const later = followingInSeries(list, list[0]);
    expect(later.map((t) => t.id)).toEqual(['c']);
    const [c] = applyToSeries(list[0], { ...list[0], date: '2026-12-02', time: '06:00' }, later);
    expect([c.id, c.date, c.time]).toEqual(['c', '2026-12-16', '06:00']);
  });
});

describe('copies, completion and postponing', () => {
  it('a copy keeps the plan and drops what was recorded', () => {
    const c = freshCopy(done('a', '2026-12-01', 4800, { notes: 'x', calories: 700, hrAvg: 140, milestone: true }), { date: '2026-12-08' });
    expect(c).toMatchObject({ status: 'planned', notes: '', calories: null, hrAvg: null, milestone: false, date: '2026-12-08', swim: { plannedDistance: 5000, actualDistance: null } });
    expect(c.id).not.toBe('a');
  });
  it('an empty completed distance falls back to the plan, then to the sets', () => {
    expect(completedSwim({ plannedDistance: 5000, blocks: [] }, null).actualDistance).toBe(5000);
    expect(completedSwim({ plannedDistance: null, blocks: [{ sets: [{ reps: '', distance: '400' }, { reps: '4', distance: '100' }] }] }, null).actualDistance).toBe(800);
  });
  it('one postponed session is never counted twice', () => {
    const a = swim('a', '2026-12-01');
    const post = { ...a, status: 'postponed', postponedTo: '2026-12-03', postponedTime: '18:00' };
    const { save } = postponeEffects([a], a, post, true);
    expect(save[0]).toMatchObject({ date: '2026-12-03', time: '18:00', status: 'planned', postponedFrom: 'a' });
    expect(postponeEffects([post, save[0]], post, { ...post, status: 'done' }, true).remove).toEqual([save[0].id]);
    const finished = { ...save[0], status: 'done' };
    expect(postponeEffects([post, finished], post, { ...post, status: 'done' }, true).remove).toEqual([]);
    expect(attendance([post, finished]).rate).toBe(1);
  });
});

describe('comparisons and summaries', () => {
  const s = withData({
    trainings: [done('n1', '2026-11-03'), done('n2', '2026-11-20', 6000), done('d1', '2026-12-02', 5000), done('d2', '2026-12-09', 3000), swim('p', '2026-12-28')],
    results: [res('r1', '2026-10-10', 130000), res('r2', '2026-12-05', 129000), res('r3', '2026-12-06', 131000)],
  });
  it('a running month is compared with the same days of the previous one', () => {
    const c = comparePeriods(s, 'month', '2026-12-10', null, '2026-12-10');
    expect(c.inProgress).toBe(true);
    expect([c.current.distance, c.previous.distance]).toEqual([8000, 4000]);
    expect(c.previous.to).toBe('2026-11-10');
    expect(delta(c.current.distance, c.previous.distance)).toMatchObject({ diff: 4000, pct: 1 });
  });
  it('a finished month is compared with the whole previous month', () => {
    const c = comparePeriods(s, 'month', '2026-11-15', null, '2026-12-10');
    expect(c.inProgress).toBe(false);
    expect(c.current.distance).toBe(10000);
  });
  it('knows period limits', () => {
    expect(periodRange('month', '2028-02-10')).toEqual(['2028-02-01', '2028-02-29']);
    expect(periodRange('week', '2026-12-23')).toEqual(['2026-12-21', '2026-12-27']);
  });
  it('separates first results from improvements', () => {
    expect(pbStats(s.results, '2026-01-01', '2026-12-31')).toEqual({ total: 2, first: 1, improved: 1 });
    expect(recordHistory(s.results).map((x) => [x.r.id, x.improvementMs])).toEqual([['r2', 1000], ['r1', null]]);
  });
  it('summarises a week from its own records', () => {
    const w = weekSummary(s, '2026-12-02', '2026-12-10');
    expect(w.current.sessions).toBe(1);
    expect(w.records.map((x) => x.r.id)).toEqual(['r2']);
  });
  it('has no invented values when data is missing', () => {
    const e = withData({});
    expect(comparePeriods(e, 'month', '2026-12-10', null, '2026-12-10').current.rate).toBeNull();
    expect(wellnessAverages([], '2026-12-01', '2026-12-07').sleepHours).toBeNull();
    expect(delta(null, 5)).toBeNull();
    expect(delta(5, 0)?.pct ?? null).toBeNull();
  });
  it('reports calories coverage and sessions without distance', () => {
    const t = totals([done('a', '2026-12-01', 4000, { calories: 500 }), swim('b', '2026-12-02', { status: 'done', swim: { plannedDistance: null, actualDistance: null, blocks: [] } })]);
    expect(t).toMatchObject({ sessions: 2, distance: 4000, calories: 500, withCalories: 1, withoutDistance: 1 });
  });
  it('counts streaks and breaks', () => {
    const r = regularity([done('a', '2026-11-30'), done('b', '2026-12-07'), done('c', '2026-12-21')], { from: '2026-11-30', to: '2026-12-27', target: 1, asOf: '2026-12-23' });
    expect([r.days, r.longest, r.current]).toEqual([3, 2, 1]);
    expect(r.longestBreak.days).toBe(13);
    expect(r.weekday).toEqual([3, 0, 0, 0, 0, 0, 0]);
  });
  it('prepares a competition from own data', () => {
    const c = { id: 'c', startDate: '2026-12-30', poolLength: 50 };
    const p = competitionPrep({ ...s, competitions: [c], results: [...s.results, res('st', '2026-12-30', null, { competitionId: 'c' })] }, c, '2026-12-23');
    expect(p.days).toBe(7);
    expect(p.events[0].pb.id).toBe('r2');
    expect(p.ahead.sessions).toBe(1);
  });
});

describe('data safety', () => {
  it('old saves are upgraded without losing records; unreadable ones are set aside', () => {
    const s = normalizeState({ schemaVersion: 1, profile: { firstName: 'A' }, trainings: [swim('a', '2026-12-01'), { id: 'x', kind: 'swim', status: 'done' }, null] });
    expect(s.schemaVersion).toBe(SCHEMA_VERSION);
    expect(s.schedules).toEqual([]);
    expect(s.wellness).toEqual([]);
    expect(s.trainings.map((t) => t.id)).toEqual(['a']);
    expect(s.quarantine.length).toBeGreaterThan(0);
    expect(normalizeState(s).quarantine.length).toBe(s.quarantine.length);
  });
  it('merging keeps local records and adds missing ones', () => {
    const m = mergeStates(withData({ profile: { firstName: 'Ja' }, trainings: [swim('a', '2026-12-01', { title: 'moje' })] }), withData({ profile: { firstName: 'Inny' }, trainings: [swim('b', '2026-12-02')] }));
    expect(m.trainings.map((t) => t.id).sort()).toEqual(['a', 'b']);
    expect(m.profile.firstName).toBe('Ja');
  });
  it('undo restores a competition together with its results', () => {
    const before = withData({ competitions: [{ id: 'c', name: 'Z', startDate: '2026-12-01' }], results: [res('r', '2026-12-01', 130000, { competitionId: 'c' })] });
    const after = reducer(before, { type: 'remove', collection: 'competitions', id: 'c' });
    expect([after.competitions.length, after.results.length]).toEqual([0, 0]);
    const back = reducer(after, { type: 'restore', records: changedRecords(before, after), profile: null });
    expect([back.competitions.length, back.results.length]).toEqual([1, 1]);
  });
});
