import { describe, expect, it } from 'vitest';
import { planImport, readCourse, readDate, readEvent, readResults, readTime, textToLines } from '../src/lib/swimrankings.js';
import { createEmptyState, normalizeState } from '../src/data/schema.js';

const read = (text) => readResults(textToLines(text), '2026-12-23');
const st = (x = {}) => normalizeState({ ...createEmptyState(), ...x });
const short = (r) => [`${r.distance}${r.stroke}`, r.pool, r.timeMs, r.date, r.city, r.meet];
const BESTS = `SwimRankings\nKOWALSKI, Jan\nEvent\tCourse\tTime\tPts.\tDate\tCity\tMeet
50m Freestyle\t50m\t24.51\t612\t14 Mar 2024\tLublin\tGrand Prix 2024 - 50m
50m Freestyle Lap\t50m\t24.90\t590\t15 Mar 2024\tLublin\tGrand Prix 2024
200m Butterfly\t25m\t2:01.30M\t701\t30 Nov - 2 Dec 2023\tŁódź\tMP Juniorów
4 x 100m Freestyle\t50m\t3:35.00\t-\t15 Mar 2024\tLublin\tGrand Prix 2024
© 2004 swimrankings.net`;

describe('cells', () => {
  it('events in three languages, but not meet names', () => {
    for (const s of ['100m Butterfly', '100 m motylkowy', '100 m stylem motylkowym', '100m Schmetterling', '100m Butterfly - all times']) expect(readEvent(s)).toEqual({ distance: 100, stroke: 'fly' });
    expect(readEvent('200m Medley')).toEqual({ distance: 200, stroke: 'im' });
    for (const s of ['50m Freestyle Cup', '100m', 'Memoriał 100m Freestyle', '50m Freedom', '14 Mar 2024']) expect(readEvent(s)).toBeNull();
  });
  it('dates, times and courses', () => {
    expect(['14 Mar 2024', '14\u00a0Mar\u00a02024', '14 - 16 Mar 2024', '30 Dec 2023 - 2 Jan 2024', '14.03.2024', '2024-03-14', '5 paź 2024', '31 Feb 2024', '03/14/2024'].map((d) => readDate(d.replace(/\u00a0/g, ' ')))).toEqual(['2024-03-14', '2024-03-14', '2024-03-14', '2023-12-30', '2024-03-14', '2024-03-14', '2024-10-05', null, null]);
    expect(['24.51', '2:01.30M', '16:02,11', '0.68', '612', '2:71.00'].map(readTime)).toEqual([24510, 121300, 962110, null, null, null]);
    expect(['50m', '25 m', 'Long Course (50m)', 'Short course', '50', 'Grand Prix (25m)'].map(readCourse)).toEqual([50, 25, 50, 25, null, null]);
  });
});

describe('copied pages', () => {
  const expected = [['50free', 50, 24510, '2024-03-14', 'Lublin', 'Grand Prix 2024 - 50m'], ['200fly', 25, 121300, '2023-11-30', 'Łódź', 'MP Juniorów']];
  it('personal bests as a table', () => {
    const f = read(BESTS);
    expect(f.results.map(short)).toEqual(expected);
    expect([f.laps, f.relays, f.unclear]).toEqual([1, 1, 0]);
  });
  it('the same table with one cell per line, as phones may copy it', () => {
    const f = read(BESTS.replace(/\t/g, '\n').replace(/\n©.*/, ''));
    expect(f.results.map(short)).toEqual(expected);
    expect([f.laps, f.relays]).toEqual([1, 1]);
  });
  it('the same table separated by spaces keeps times, dates and events', () => {
    const f = read(BESTS.replace(/\t/g, ' '));
    expect(f.results.map((r) => short(r).slice(0, 4))).toEqual(expected.map((e) => e.slice(0, 4)));
  });
  const history = 'Long Course (50m)\nTime\tPts.\tDate\tCity\n2:05.10\t650\t1 Mar 2024\tLublin\n2:06.00\t640\t1 Mar 2023\tGdynia\nShort Course (25m)\nTime\tPts.\tDate\tCity\n2:01.30\t701\t30 Nov 2023\tŁódź';
  it('history of one event', () => {
    expect(read(`200m Butterfly\n${history}`).results.map((r) => [r.distance, r.stroke, r.pool, r.timeMs])).toEqual([[200, 'fly', 50, 125100], [200, 'fly', 50, 126000], [200, 'fly', 25, 121300]]);
  });
  it('a list of events to choose from is not taken for a heading', () => {
    const f = read(`50m Freestyle\n100m Freestyle\n1500m Freestyle\n${history}`);
    expect(f.results).toHaveLength(3);
    expect(f.results.every((r) => r.stroke === null)).toBe(true);
    expect(planImport(st(), f.results).rows.every((r) => r.status === 'incomplete')).toBe(true);
    expect(planImport(st(), f.results, { eventId: '200fly' }).rows.every((r) => r.status === 'new' && r.item.eventId === '200fly')).toBe(true);
  });
  it('both pools side by side are reported, not guessed', () => {
    const f = read('200m Butterfly\nLong Course\tShort Course\n2:05.10\t650\t1 Mar 2024\tLublin\t2:01.30\t701\t30 Nov 2023\tŁódź\n2:06.10\t650\t1 Mar 2023\tLublin');
    expect([f.results.length, f.unclear]).toEqual([0, 3]);
  });
  it('the printed PDF is refused instead of being half read', () => {
    const f = read('Długi basen (50m) Czasy Sezon 2026 Sezon 2025\ndowolny 50m 28.00 1 Lip 2026 Lublin\n1:02.00 2 Cze 2026 Gdynia');
    expect([f.pdf, f.results]).toEqual([true, []]);
  });
  it('other text gives nothing', () => {
    expect(read('Ala ma kota\n14 Mar 2024\n12:30\n100m Freestyle').results).toEqual([]);
    expect(read('100m Freestyle\t50m\t55.00\t500\t14 Mar 2030\tX').unclear).toBe(1);
  });
});

describe('import plan', () => {
  const found = read(BESTS).results;
  it('skips what is saved, also when pasted twice', () => {
    const state = st({ results: [{ id: 'a', eventId: '50free', pool: 50, date: '2024-03-16', timeMs: 24510 }] });
    expect(planImport(state, found).rows.map((r) => r.status)).toEqual(['saved', 'new']);
    expect(planImport(st(), [...found, ...found]).rows.map((r) => r.status)).toEqual(['new', 'new', 'saved', 'saved']);
  });
  it('fills a start waiting for its time and links the competition', () => {
    const state = st({
      competitions: [{ id: 'c', name: 'GP', city: 'Lublin', startDate: '2024-03-13', endDate: '2024-03-15', poolLength: 50 }, { id: 'd', name: 'Inne', city: 'Kraków', startDate: '2023-11-30', poolLength: 25 }],
      results: [{ id: 's', competitionId: 'c', eventId: '200fly', pool: 25, date: '2023-11-30', startTime: '10:00', round: 'final', timeMs: null }],
    });
    const { rows } = planImport(state, found);
    expect(rows[0].item).toMatchObject({ competitionId: 'c', competitionName: '', countsForPB: true });
    expect(rows[1]).toMatchObject({ status: 'start', item: { id: 's', round: 'final', timeMs: 121300 } });
    expect(planImport({ ...state, results: [] }, found).rows[1].item).toMatchObject({ competitionId: '', competitionName: 'MP Juniorów, Łódź' });
  });
  it('adds events missing from the app once', () => {
    const more = read('50m Backstroke\t50m\t27.00\t600\t14 Mar 2024\tLublin\n50m Backstroke\t25m\t26.00\t600\t14 Mar 2023\tLublin').results;
    const plan = planImport(st(), more);
    expect(plan.customEvents.map((e) => e.id)).toEqual(['50back']);
    expect(plan.rows.map((r) => r.item.eventId)).toEqual(['50back', '50back']);
  });
});
