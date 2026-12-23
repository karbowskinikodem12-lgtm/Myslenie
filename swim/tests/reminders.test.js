import { describe, expect, it } from 'vitest';
import { dueReminders, nextReminders, reminders } from '../src/lib/reminders.js';
import { buildICS, calendarEvents, fold } from '../src/lib/ics.js';
import { createEmptyState, normalizeState } from '../src/data/schema.js';

const at = (s) => new Date(s);
const swim = (id, date, time, x = {}) => ({ id, kind: 'swim', title: id, date, time, durationMin: 90, status: 'planned', swim: { pool: 'AWF', plannedDistance: 4000, blocks: [], strokes: [] }, ...x });
const st = (x = {}, r = {}) => {
  const s = normalizeState({ ...createEmptyState(), ...x });
  return { ...s, settings: { ...s.settings, reminders: { tomorrow: false, status: false, ...r } } };
};
const show = (list) => list.map((r) => [r.key, `${r.at.toTimeString().slice(0, 5)}`]);

describe('reminders', () => {
  it('fires the chosen time before a planned session, also across midnight', () => {
    const s = st({ trainings: [swim('a', '2026-12-24', '17:00'), swim('b', '2026-12-24', '18:00', { status: 'done' }), swim('c', '2026-12-24', ''), swim('d', '2026-12-25', '00:30')] });
    expect(show(reminders(s, at('2026-12-24T00:00'), at('2026-12-25T00:00')))).toEqual([['training:a:2026-12-24T17:00', '16:00'], ['training:d:2026-12-25T00:30', '23:30']]);
    expect(reminders(s, at('2026-12-24T00:00'), at('2026-12-24T23:00'))[0]).toMatchObject({ title: 'Trening o 17:00', body: 'a · 1 h 30 min · AWF', url: '#/treningi/a' });
  });
  it('catches up after the app was closed, but not once it is pointless', () => {
    const s = st({ trainings: [swim('a', '2026-12-24', '17:00')] });
    expect(dueReminders(s, at('2026-12-24T16:40'), 0, {})).toHaveLength(1);
    expect(dueReminders(s, at('2026-12-24T17:10'), 0, {})).toHaveLength(0);
    expect(dueReminders(s, at('2026-12-24T16:40'), 0, { 'training:a:2026-12-24T17:00': 1 })).toHaveLength(0);
    // turned on at 16:30: nothing from before that moment
    expect(dueReminders(s, at('2026-12-24T16:40'), at('2026-12-24T16:30').getTime(), {})).toHaveLength(0);
  });
  it('is silent about a session entered after its reminder time, and repeats after a move', () => {
    const late = st({ trainings: [swim('a', '2026-12-24', '17:00', { updatedAt: at('2026-12-24T16:30').toISOString() })] });
    expect(dueReminders(late, at('2026-12-24T16:40'), 0, {})).toHaveLength(0);
    const moved = st({ trainings: [swim('a', '2026-12-24', '19:00')] });
    expect(dueReminders(moved, at('2026-12-24T18:10'), 0, { 'training:a:2026-12-24T17:00': 1 })).toHaveLength(1);
  });
  it('evening plan and journal, only when there is something to say', () => {
    const s = st({ trainings: [swim('a', '2026-12-24', '06:30'), swim('b', '2026-12-24', '20:30'), swim('c', '2026-12-25', '08:00')] }, { training: false, tomorrow: true, status: true });
    const day = reminders(s, at('2026-12-24T00:00'), at('2026-12-24T23:59'));
    expect(day.map((r) => [r.type, r.title, r.body])).toEqual([['tomorrow', 'Jutro 1 trening', '08:00 c'], ['status', 'Uzupełnij dziennik', '1 trening czeka na status: a']]);
    expect(reminders(st({}, { tomorrow: true, status: true }), at('2026-12-24T00:00'), at('2026-12-31T00:00'))).toEqual([]);
  });
  it('competitions, starts, goals and wellness', () => {
    const s = st(
      {
        competitions: [{ id: 'z', name: 'MP', startDate: '2026-12-31', city: 'Łódź' }],
        results: [{ id: 'r', competitionId: 'z', eventId: '200fly', pool: 50, date: '2026-12-31', startTime: '10:00', timeMs: null }, { id: 'q', competitionId: 'z', eventId: '200fly', pool: 50, date: '2026-12-31', startTime: '09:00', timeMs: 130000 }],
        goals: [{ id: 'g', title: 'Cel', status: 'active', deadline: '2026-12-26' }],
        wellness: [{ id: 'w', date: '2026-12-24', mood: 4 }],
      },
      { wellness: true },
    );
    const list = reminders(s, at('2026-12-24T00:00'), at('2026-12-31T23:00'));
    expect(list.filter((r) => r.type === 'competition').map((r) => r.key)).toEqual(['competition:z:2026-12-31:7', 'competition:z:2026-12-31:1', 'start:r:2026-12-31T10:00']);
    expect(list.filter((r) => r.type === 'goal')).toHaveLength(1);
    expect(list.filter((r) => r.type === 'wellness').map((r) => r.key)).toHaveLength(7);
    expect(nextReminders(st({}), at('2026-12-24T00:00'))).toEqual([]);
  });
});

describe('calendar file', () => {
  const s = st({
    trainings: [swim('a', '2026-12-24', '17:00', { title: 'Tlen; próg, 8×100' }), swim('old', '2026-12-20', '17:00'), swim('x', '2026-12-24', '18:00', { status: 'cancelled' }), swim('far', '2027-05-01', '18:00')],
    competitions: [{ id: 'z', name: 'MP', startDate: '2026-12-30', endDate: '2026-12-31' }],
  });
  const events = calendarEvents(s, { now: at('2026-12-23T12:00'), until: '2027-01-20' });
  const text = buildICS(events, at('2026-12-23T12:00Z'));
  it('holds only what is still planned, with alarms', () => {
    expect(events.map((e) => e.uid)).toEqual(['a', 'z']);
    expect(text).toContain('DTSTART:20261224T170000\r\nDTEND:20261224T183000');
    expect(text).toContain('TRIGGER:-PT60M');
    expect(text).toContain('DTSTART;VALUE=DATE:20261230\r\nDTEND;VALUE=DATE:20270101');
    expect(text).toContain('SUMMARY:Tlen\\; próg\\, 8×100');
    expect(text.match(/BEGIN:VALARM/g)).toHaveLength(2);
  });
  it('keeps the format: CRLF, balanced blocks, folded lines', () => {
    expect(text.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    expect(text.match(/^BEGIN:/gm).length).toBe(text.match(/^END:/gm).length);
    const long = fold(`SUMMARY:${'żółć🏊'.repeat(40)}`);
    expect(long.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    expect(long.replace(/\r\n /g, '')).toBe(`SUMMARY:${'żółć🏊'.repeat(40)}`);
  });
});
