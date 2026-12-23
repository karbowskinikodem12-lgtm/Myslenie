import { describe, expect, it } from 'vitest';
import { formatSwimTime, maskSwimTime, parseSwimTime, parseClock } from '../src/lib/time.js';
import { ageFrom, addMonths, startOfWeek, plural } from '../src/lib/dates.js';
import { annotatePB, attendance, blocksDistance, goalProgress, personalBests, resultChanges, totals, weeklySeries, nextTraining } from '../src/lib/stats.js';
import { reducer } from '../src/data/reducer.js';
import { createEmptyState, normalizeState } from '../src/data/schema.js';
import { validate, rules } from '../src/lib/validation.js';

describe('swim times', () => {
  it('parses and formats', () => {
    expect(parseSwimTime('2:05.34')).toBe(125340);
    expect(parseSwimTime('2:05,3')).toBe(125300);
    expect(parseSwimTime('58.12')).toBe(58120);
    expect(parseSwimTime('1:60.00')).toBeNull();
    expect(parseSwimTime('abc')).toBeNull();
    expect(formatSwimTime(125340)).toBe('2:05.34');
    expect(formatSwimTime(58120)).toBe('58.12');
    expect(formatSwimTime(605000)).toBe('10:05.00');
    expect(parseClock('1:30')).toBe(90);
    expect(parseClock('20s')).toBe(20);
  });
});

describe('digit-only time entry', () => {
  it('inserts separators from the right', () => {
    expect(['2', '20', '205', '2053', '20534', '100534'].map(maskSwimTime)).toEqual(['2', '20', '2.05', '20.53', '2:05.34', '10:05.34']);
    expect(maskSwimTime('5812')).toBe('58.12');
    expect(maskSwimTime('2:05.3')).toBe('20.53'); // backspace
    expect(parseSwimTime(maskSwimTime('20534'))).toBe(125340);
  });
});

describe('dates', () => {
  it('computes age, weeks, months, plurals', () => {
    expect(ageFrom('2008-12-22', '2026-12-21')).toBe(17);
    expect(ageFrom('2008-12-21', '2026-12-21')).toBe(18);
    expect(startOfWeek('2026-12-20')).toBe('2026-12-14');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(plural(2, ['dzień', 'dni', 'dni'])).toBe('dni');
    expect(plural(12, ['trening', 'treningi', 'treningów'])).toBe('treningów');
    expect(plural(22, ['trening', 'treningi', 'treningów'])).toBe('treningi');
  });
});

const T = (o) => ({ id: Math.random().toString(36), kind: 'swim', date: '2026-12-01', time: '17:00', durationMin: 90, status: 'done', swim: { actualDistance: 5000 }, calories: 600, ...o });

describe('attendance & totals', () => {
  const list = [
    T({}),
    T({ status: 'missed', missedReason: 'illness' }),
    T({ status: 'cancelled' }),
    T({ status: 'postponed' }),
    T({ status: 'planned', date: '2026-12-02' }),
    T({ status: 'planned', date: '2099-01-01' }),
    T({ kind: 'dry', swim: undefined, durationMin: 60, calories: 300 }),
  ];
  it('excludes club cancellations and postponements from the rate', () => {
    const a = attendance(list, '2026-12-10');
    expect(a).toMatchObject({ scheduled: 7, done: 2, missed: 1, cancelled: 1, postponed: 1, pending: 1, upcoming: 1 });
    expect(a.rate).toBeCloseTo(2 / 3);
    expect(a.reasons.illness).toBe(1);
  });
  it('sums only completed sessions', () => {
    const t = totals(list);
    expect(t).toMatchObject({ sessions: 2, distance: 5000, duration: 150, calories: 900 });
  });
  it('weekly series buckets by Monday weeks', () => {
    const s = weeklySeries(list, 2, '2026-12-03');
    expect(s.map((w) => w.from)).toEqual(['2026-11-23', '2026-11-30']);
    expect(s[1].distance).toBe(5000);
  });
  it('next training is the earliest upcoming planned one', () => {
    expect(nextTraining(list, new Date(2026, 11, 2, 12)).date).toBe('2026-12-02');
  });
  it('sums blocks', () => {
    expect(blocksDistance([{ sets: [{ reps: 4, distance: 100 }, { reps: 8, distance: 50, rounds: 2 }] }])).toBe(1200);
  });
});

describe('personal bests', () => {
  const results = [
    { id: 'a', eventId: '200fly', pool: 50, date: '2026-01-10', timeMs: 130000 },
    { id: 'b', eventId: '200fly', pool: 50, date: '2026-03-10', timeMs: 131000 },
    { id: 'c', eventId: '200fly', pool: 50, date: '2026-05-10', timeMs: 128500 },
    { id: 'd', eventId: '200fly', pool: 25, date: '2026-02-10', timeMs: 126000 },
    { id: 'e', eventId: '200fly', pool: 50, date: '2026-06-10', timeMs: 120000, countsForPB: false },
  ];
  it('flags PB progression per pool', () => {
    const ann = annotatePB(results);
    expect(ann.get('a').isPB).toBe(true);
    expect(ann.get('b').isPB).toBe(false);
    expect(ann.get('c')).toMatchObject({ isPB: true, improvementMs: 1500 });
    expect(ann.get('d').isPB).toBe(true);
    expect(ann.get('e').isPB).toBe(false);
    expect(personalBests(results).get('200fly|50').id).toBe('c');
  });
  it('computes time-goal progress from baseline to target', () => {
    const state = { ...createEmptyState(), results };
    const g = { metric: 'time', eventId: '200fly', pool: 50, targetMs: 127000, baselineMs: 130000, status: 'active' };
    expect(goalProgress(g, state).pct).toBeCloseTo(0.5);
  });
  it('reports changes in a range', () => {
    const state = { ...createEmptyState(), results };
    const ch = resultChanges(state, '2026-01-01', '2026-12-31').find((c) => c.key === '200fly|50');
    // The 2:00 swim is marked countsForPB: false (e.g. a relay leg), so it is not an improvement.
    expect(ch.changeMs).toBe(-1500);
  });
});

describe('reducer', () => {
  it('upserts, removes and cascades', () => {
    let s = createEmptyState();
    s = reducer(s, { type: 'upsert', collection: 'competitions', item: { id: 'c1', name: 'MP' } });
    s = reducer(s, { type: 'upsert', collection: 'results', item: { id: 'r1', competitionId: 'c1' } });
    s = reducer(s, { type: 'upsert', collection: 'results', item: { id: 'r2' } });
    s = reducer(s, { type: 'upsert', collection: 'results', item: { id: 'r2', timeMs: 1 } });
    expect(s.results.find((r) => r.id === 'r2').timeMs).toBe(1);
    s = reducer(s, { type: 'remove', collection: 'competitions', id: 'c1' });
    expect(s.results.map((r) => r.id)).toEqual(['r2']);
    expect(s.meta.deleted.map((d) => d.id)).toEqual(['c1', 'r1']);
  });
  it('normalizes garbage', () => {
    const s = normalizeState({ trainings: 'x', profile: { firstName: 'A' } });
    expect(s.trainings).toEqual([]);
    expect(s.profile.firstName).toBe('A');
    expect(s.seasons.length).toBe(1);
  });
});

describe('validation', () => {
  it('validates', () => {
    const e = validate({ a: '', b: '25:00', c: 'x' }, { a: [rules.required()], b: [rules.time()], c: [rules.number()] });
    expect(Object.keys(e)).toEqual(['a', 'b', 'c']);
  });
});
