// Which reminders are due and when. Pure: everything is computed from the saved records, so a
// moved, completed or deleted session changes its reminder by itself.
import { TRAINING_KINDS, eventName } from '../data/constants.js';
import { allEvents } from '../data/schema.js';
import { addDays, formatDate, plural, toDateTime, toISODate } from './dates.js';
import { formatDuration } from './time.js';

export const REMINDER_DEFAULTS = {
  training: true,
  trainingLead: 60,
  tomorrow: true,
  tomorrowTime: '20:00',
  status: true,
  statusTime: '21:00',
  competition: true,
  startLead: 60,
  goals: true,
  wellness: false,
  wellnessTime: '08:00',
};
export const LEADS = [15, 30, 45, 60, 90, 120, 180];
const EVENING = '18:00';

export const reminderSettings = (state) => ({ ...REMINDER_DEFAULTS, ...(state.settings.reminders || {}) });

const nameOf = (t) => t.title || TRAINING_KINDS[t.kind]?.label || 'Trening';
const placeOf = (t) => t.swim?.pool || t.dry?.place || t.recovery?.place || '';
const minutesBefore = (date, n) => new Date(date.getTime() - n * 60000);
const endOfDay = (iso) => toDateTime(iso, '23:59');
const count = (n, forms) => `${n} ${plural(n, forms)}`;

/** Reminders with from < at <= to, earliest first. `until`: after this moment it is pointless to show it. */
export function reminders(state, from, to) {
  const cfg = reminderSettings(state);
  const out = [];
  const add = (r) => {
    // Something entered or changed after its reminder time needs no reminder.
    if (!r.at || r.at <= from || r.at > to || (r.changed && new Date(r.changed) > r.at)) return;
    delete r.changed;
    out.push(r);
  };
  const planned = state.trainings.filter((t) => t.status === 'planned');

  if (cfg.training)
    for (const t of planned) {
      const start = t.time && toDateTime(t.date, t.time);
      if (!start) continue;
      add({ key: `training:${t.id}:${t.date}T${t.time}`, type: 'training', at: minutesBefore(start, cfg.trainingLead), until: start, changed: t.updatedAt, title: `Trening o ${t.time}`, body: [nameOf(t), t.durationMin && formatDuration(t.durationMin), placeOf(t)].filter(Boolean).join(' · '), url: `#/treningi/${t.id}` });
    }

  if (cfg.competition) {
    for (const c of state.competitions)
      for (const [days, text] of [[7, 'Za tydzień'], [1, 'Jutro']])
        add({ key: `competition:${c.id}:${c.startDate}:${days}`, type: 'competition', at: toDateTime(addDays(c.startDate, -days), EVENING), until: endOfDay(addDays(c.startDate, -days)), changed: c.updatedAt, title: `${text} zawody: ${c.name}`, body: [formatDate(c.startDate, 'long'), c.city].filter(Boolean).join(' · '), url: `#/zawody/${c.id}` });
    const events = allEvents(state);
    for (const r of state.results) {
      const start = !r.timeMs && r.startTime && toDateTime(r.date, r.startTime);
      if (!start) continue;
      const ev = events.find((e) => e.id === r.eventId);
      add({ key: `start:${r.id}:${r.date}T${r.startTime}`, type: 'competition', at: minutesBefore(start, cfg.startLead), until: start, changed: r.updatedAt, title: `Start o ${r.startTime}`, body: [ev && eventName(ev), state.competitions.find((c) => c.id === r.competitionId)?.name].filter(Boolean).join(' · '), url: r.competitionId ? `#/zawody/${r.competitionId}` : '#/zawody' });
    }
  }

  if (cfg.goals)
    for (const g of state.goals) {
      if (g.status !== 'active' || !g.deadline) continue;
      for (const [days, text] of [[7, 'za tydzień'], [1, 'jutro']])
        add({ key: `goal:${g.id}:${g.deadline}:${days}`, type: 'goal', at: toDateTime(addDays(g.deadline, -days), EVENING), until: endOfDay(addDays(g.deadline, -days)), changed: g.updatedAt, title: `Termin celu ${text}`, body: g.title, url: '#/cele' });
    }

  const lastDay = toISODate(to);
  for (let day = toISODate(from); day <= lastDay; day = addDays(day, 1)) {
    if (cfg.tomorrow) {
      const next = addDays(day, 1);
      const list = planned.filter((t) => t.date === next).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
      if (list.length) add({ key: `tomorrow:${day}`, type: 'tomorrow', at: toDateTime(day, cfg.tomorrowTime), until: endOfDay(day), title: `Jutro ${count(list.length, ['trening', 'treningi', 'treningów'])}`, body: list.map((t) => [t.time, nameOf(t)].filter(Boolean).join(' ')).join(', '), url: `#/kalendarz?view=day&d=${next}` });
    }
    if (cfg.status) {
      const at = toDateTime(day, cfg.statusTime);
      // Only today and yesterday: an old gap in the journal is not worth a reminder every evening.
      const open = planned.filter((t) => t.date === addDays(day, -1) || (t.date === day && (!t.time || new Date(toDateTime(day, t.time).getTime() + (Number(t.durationMin) || 60) * 60000) <= at)));
      if (open.length) add({ key: `status:${day}`, type: 'status', at, until: endOfDay(day), title: 'Uzupełnij dziennik', body: `${count(open.length, ['trening czeka', 'treningi czekają', 'treningów czeka'])} na status: ${open.map(nameOf).join(', ')}`, url: open.length === 1 ? `#/treningi/${open[0].id}` : '#/treningi?tab=dziennik&status=pending' });
    }
    if (cfg.wellness && !state.wellness.some((w) => w.date === day)) add({ key: `wellness:${day}`, type: 'wellness', at: toDateTime(day, cfg.wellnessTime), until: endOfDay(day), title: 'Jak się dziś czujesz?', body: 'Zapisz sen i samopoczucie.', url: '#/samopoczucie' });
  }
  return out.sort((a, b) => a.at - b.at);
}

const DAY = 86400000;

/** Reminders to show now, including those that came due while the app was closed and still matter. */
export function dueReminders(state, now, since, shown) {
  const from = new Date(Math.max(now.getTime() - DAY, since));
  return reminders(state, from, now).filter((r) => r.until >= now && !shown[r.key]);
}

export const nextReminders = (state, now, days = 7) => reminders(state, now, new Date(now.getTime() + days * DAY));
