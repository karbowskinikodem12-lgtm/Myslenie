import { describe, expect, it } from 'vitest';
import { extendSchedule, horizon, occurrences, reconcileSchedule, scheduleStatus, slotsFromWeek, weeklyTotals } from '../src/data/schedules.js';
import { reducer } from '../src/data/reducer.js';
import { createEmptyState, normalizeState } from '../src/data/schema.js';
import { freshCopy } from '../src/data/trainingOps.js';

const NOW = '2026-12-23'; // Wednesday
const sched = (x = {}) => ({ id: 's', name: 'G', startDate: '2026-12-01', endDate: '', active: true, breaks: [], slots: [{ id: 'a', days: [0, 4], kind: 'swim', time: '17:00', durationMin: 90, title: 'Tlen', place: 'AWF', poolLength: 50, plannedDistance: 4000 }], ...x });
const apply = (list, r) => {
  const up = new Map(r.update.map((t) => [t.id, t]));
  return [...list.filter((t) => !r.remove.includes(t.id)).map((t) => up.get(t.id) ?? t), ...r.add];
};
const create = (s = sched()) => {
  const r = reconcileSchedule([], null, s, NOW);
  return { schedule: r.schedule, trainings: r.add };
};

describe('fixed schedules', () => {
  it('creates sessions from today on, never in the past', () => {
    const { schedule, trainings } = create();
    expect(schedule.generatedUntil).toBe('2027-03-17');
    expect(trainings[0]).toMatchObject({ date: '2026-12-25', time: '17:00', status: 'planned', kind: 'swim', swim: { pool: 'AWF', poolLength: 50, plannedDistance: 4000, actualDistance: null } });
    expect(trainings).toHaveLength(24);
  });
  it('respects the dates, breaks and the end', () => {
    const s = sched({ startDate: '2027-01-04', endDate: '2027-01-18', breaks: [{ id: 'b', from: '2027-01-08', to: '2027-01-11' }] });
    expect(create(s).trainings.map((t) => t.date)).toEqual(['2027-01-04', '2027-01-15', '2027-01-18']);
    expect(horizon(sched({ startDate: '2027-06-01' }), NOW)).toBe('2027-08-24');
    expect(occurrences(sched(), '2027-03-26', '2027-03-29').map((t) => t.date)).toEqual(['2027-03-26', '2027-03-29']); // clock change
  });
  it('extends as time passes, without bringing back deleted sessions', () => {
    const { schedule, trainings } = create();
    expect(extendSchedule(schedule, trainings, NOW)).toBeNull();
    const left = trainings.slice(1);
    const r = extendSchedule(schedule, left, '2026-12-30');
    expect(r.items.map((t) => t.date)).toEqual(['2027-03-19', '2027-03-22']);
    expect(extendSchedule({ ...schedule, active: false }, left, '2027-02-01')).toBeNull();
    // not opened for months: no backlog of sessions to fill in
    expect(extendSchedule(schedule, left, '2027-06-02').items[0].date).toBe('2027-06-04');
  });
  it('an edit leaves completed, hand-edited and deleted sessions alone', () => {
    const { schedule, trainings } = create();
    const list = trainings.slice();
    list[0] = { ...list[0], status: 'done' };
    list[1] = { ...list[1], time: '08:00' };
    list[2] = { ...list[2], notes: 'zabrać płetwy' };
    const [deleted] = list.splice(3, 1);
    const next = { ...schedule, slots: [{ ...schedule.slots[0], time: '18:00' }, { id: 'n', days: [2], kind: 'dry', time: '06:00', durationMin: 60, category: 'core' }] };
    const r = reconcileSchedule(list, schedule, next, NOW);
    const out = apply(list, r);
    const get = (id) => out.find((t) => t.id === id);
    expect(get(list[0].id)).toMatchObject({ status: 'done', time: '17:00' });
    expect(get(list[1].id).time).toBe('08:00');
    expect(get(list[2].id).time).toBe('17:00');
    expect(get(deleted.id)).toBeUndefined();
    expect(r.kept).toBe(2);
    expect(r.update).toHaveLength(20);
    expect(r.add.every((t) => t.kind === 'dry' && t.dry.category === 'core')).toBe(true);
    expect(r.add[0].date).toBe(NOW);
  });
  it('a moved day replaces the old sessions; saving again changes nothing', () => {
    const { schedule, trainings } = create();
    const r = reconcileSchedule(trainings, schedule, { ...schedule, slots: [{ ...schedule.slots[0], days: [1, 4] }] }, NOW);
    expect([r.add.length, r.remove.length, r.update.length]).toEqual([12, 12, 0]);
    const again = reconcileSchedule(apply(trainings, r), r.schedule, r.schedule, NOW);
    expect([again.add.length, again.remove.length, again.update.length]).toEqual([0, 0, 0]);
  });
  it('does not double a session that is already planned', () => {
    const own = { id: 'x', kind: 'swim', date: '2026-12-25', time: '17:00', status: 'planned' };
    const r = reconcileSchedule([own], null, sched(), NOW);
    expect(r.skipped).toBe(1);
    expect(r.add.some((t) => t.date === '2026-12-25')).toBe(false);
  });
  it('pausing removes untouched future sessions, resuming brings them back', () => {
    const { schedule, trainings } = create();
    const off = reconcileSchedule(trainings, schedule, { ...schedule, active: false }, NOW);
    expect(apply(trainings, off)).toHaveLength(0);
    expect(reconcileSchedule([], off.schedule, { ...off.schedule, active: true }, NOW).add).toHaveLength(24);
  });
  it('survives saving and loading, damaged slots are dropped', () => {
    const { schedule, trainings } = create();
    const s = normalizeState(JSON.parse(JSON.stringify({ ...createEmptyState(), schedules: [{ ...schedule, slots: [...schedule.slots, null, { id: 'z' }] }], trainings })));
    expect(s.schedules[0].slots).toHaveLength(1);
    const r = reconcileSchedule(s.trainings, s.schedules[0], { ...s.schedules[0] }, NOW);
    expect([r.add.length, r.update.length, r.remove.length, r.kept]).toEqual([0, 0, 0, 0]);
  });
  it('extending is not an edit of the schedule', () => {
    const s = reducer(createEmptyState(), { type: 'upsert', collection: 'schedules', item: sched({ updatedAt: 'x' }) });
    const at = s.schedules[0].updatedAt;
    const n = reducer(s, { type: 'extendSchedule', id: 's', until: '2027-01-01', items: [] });
    expect(n.schedules[0]).toMatchObject({ updatedAt: at, generatedUntil: '2027-01-01' });
  });
  it('a copy of a session no longer belongs to the schedule', () => {
    expect(freshCopy(create().trainings[0])).toMatchObject({ scheduleId: '', slotId: '' });
  });
  it('sums a week, reads an existing week, knows its status', () => {
    expect(weeklyTotals(sched())).toEqual({ sessions: 2, minutes: 180, distance: 8000 });
    const t = (date) => ({ kind: 'dry', title: 'Siła', date, time: '16:00', durationMin: 60, status: 'planned', dry: { category: 'strength' } });
    expect(slotsFromWeek([t('2026-12-21'), t('2026-12-24'), t('2027-01-01')], NOW, () => 'id')).toMatchObject([{ days: [0, 3], time: '16:00', kind: 'dry' }]);
    expect([sched(), sched({ active: false }), sched({ startDate: '2027-01-01' }), sched({ endDate: '2026-12-22' })].map((s) => scheduleStatus(s, NOW))).toEqual(['active', 'paused', 'upcoming', 'ended']);
  });
});
