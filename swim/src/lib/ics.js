// iCalendar file with the plan. Alarms in the phone's own calendar work with the app closed.
import { TRAINING_KINDS, eventName } from '../data/constants.js';
import { allEvents } from '../data/schema.js';
import { addDays, toDateTime, toISODate, pad } from './dates.js';
import { formatDistance } from './time.js';
import { reminderSettings } from './reminders.js';

const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const day = (iso) => iso.replace(/-/g, '');
// Local time without a zone: 17:00 stays 17:00 on the phone.
const local = (d) => `${day(toISODate(d))}T${pad(d.getHours())}${pad(d.getMinutes())}00`;

/** Lines longer than 75 bytes have to be folded, without splitting a character. */
export function fold(line) {
  const enc = new TextEncoder();
  let out = '';
  let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > 75) {
      out += '\r\n ';
      size = 1;
    }
    out += ch;
    size += n;
  }
  return out;
}

/** Planned sessions, competitions and starts from now until `until` (inclusive). */
export function calendarEvents(state, { now = new Date(), until }) {
  const cfg = reminderSettings(state);
  const from = toISODate(now);
  const out = [];
  for (const t of state.trainings) {
    if (t.status !== 'planned' || t.date < from || t.date > until) continue;
    const start = t.time ? toDateTime(t.date, t.time) : null;
    if (start && start <= now) continue;
    out.push({ uid: t.id, start, date: t.date, last: t.date, minutes: Number(t.durationMin) || 60, summary: t.title || TRAINING_KINDS[t.kind]?.label || 'Trening', location: t.swim?.pool || t.dry?.place || t.recovery?.place || '', description: t.swim?.plannedDistance ? `Plan: ${formatDistance(t.swim.plannedDistance)}` : '', alarm: start ? `-PT${cfg.trainingLead}M` : '' });
  }
  for (const c of state.competitions) {
    if (c.startDate < from || c.startDate > until) continue;
    // Six hours before midnight = 18:00 on the day before.
    out.push({ uid: c.id, start: null, date: c.startDate, last: c.endDate && c.endDate > c.startDate ? c.endDate : c.startDate, summary: `Zawody: ${c.name}`, location: [c.venue, c.city].filter(Boolean).join(', '), alarm: '-PT6H' });
  }
  const events = allEvents(state);
  for (const r of state.results) {
    const start = !r.timeMs && r.startTime && toDateTime(r.date, r.startTime);
    if (!start || start <= now || r.date > until) continue;
    const ev = events.find((e) => e.id === r.eventId);
    out.push({ uid: r.id, start, date: r.date, minutes: 15, summary: `Start: ${ev ? eventName(ev) : 'konkurencja'}`, location: state.competitions.find((c) => c.id === r.competitionId)?.name || '', alarm: `-PT${cfg.startLead}M` });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.start || 0) - (b.start || 0));
}

export function buildICS(events, now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Swim Elite Pro//PL', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Pływanie'];
  for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:${esc(e.uid)}@swim-elite-pro`, `DTSTAMP:${stamp}`, `SEQUENCE:${Math.floor(now.getTime() / 60000) % 2147483647}`);
    if (e.start) lines.push(`DTSTART:${local(e.start)}`, `DTEND:${local(new Date(e.start.getTime() + e.minutes * 60000))}`);
    else lines.push(`DTSTART;VALUE=DATE:${day(e.date)}`, `DTEND;VALUE=DATE:${day(addDays(e.last, 1))}`);
    lines.push(`SUMMARY:${esc(e.summary)}`);
    if (e.location) lines.push(`LOCATION:${esc(e.location)}`);
    if (e.description) lines.push(`DESCRIPTION:${esc(e.description)}`);
    if (e.alarm) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.summary)}`, `TRIGGER:${e.alarm}`, 'END:VALARM');
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}
