import { competitionEnd } from '../../lib/stats.js';
import { trainingCategory, trainingTitle } from '../shared.jsx';
import { addDays } from '../../lib/dates.js';

/** Flattens trainings, competitions and calendar events into calendar items for a date range. */
export function calendarItems(state, from, to) {
  const items = [];
  for (const t of state.trainings) {
    if (t.date < from || t.date > to) continue;
    items.push({
      id: t.id,
      source: 'training',
      ref: t,
      category: trainingCategory(t),
      title: trainingTitle(t),
      date: t.date,
      time: t.time,
      durationMin: Number(t.durationMin) || 60,
      status: t.status,
      muted: t.status === 'cancelled' || t.status === 'postponed' || t.status === 'missed',
    });
  }
  for (const c of state.competitions) {
    const end = competitionEnd(c);
    if (end < from || c.startDate > to) continue;
    let d = c.startDate;
    let guard = 0;
    while (d <= end && guard++ < 31) {
      if (d >= from && d <= to) {
        const starts = state.results.filter((r) => r.competitionId === c.id && r.date === d && r.startTime).map((r) => r.startTime).sort();
        items.push({ id: `${c.id}_${d}`, source: 'competition', ref: c, category: 'competition', title: c.name, date: d, time: starts[0] || '', durationMin: 240, allDay: !starts.length, main: c.priority === 'main' });
      }
      d = addDays(d, 1);
    }
  }
  for (const e of state.events) {
    const last = e.endDate && e.endDate > e.date ? e.endDate : e.date;
    if (last < from || e.date > to) continue;
    for (let d = e.date < from ? from : e.date; d <= last && d <= to; d = addDays(d, 1)) {
      items.push({ id: last === e.date ? e.id : `${e.id}_${d}`, source: 'event', ref: e, category: e.type === 'rest' ? 'rest' : 'other', title: e.title || (e.type === 'rest' ? 'Odpoczynek' : 'Wydarzenie'), date: d, time: e.time, durationMin: Number(e.durationMin) || 60, allDay: !e.time || last !== e.date });
    }
  }
  return items.sort((a, b) => a.date.localeCompare(b.date) || (a.allDay ? -1 : 0) - (b.allDay ? -1 : 0) || (a.time || '').localeCompare(b.time || ''));
}
