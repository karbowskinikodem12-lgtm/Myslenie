import { allEvents } from '../data/schema.js';
import { eventName, MISSED_REASONS, TRAINING_KINDS, TRAINING_STATUS, DRY_CATEGORIES, RECOVERY_CATEGORIES, roundLabel } from '../data/constants.js';
import { annotatePB } from './stats.js';
import { formatSwimTime } from './time.js';
import { today } from './dates.js';

export function download(filename, content, mime = 'application/json') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function exportJSON(state) {
  const payload = { app: 'swim-elite-pro', exportedAt: new Date().toISOString(), ...state };
  download(`swim-elite-kopia-${today()}.json`, JSON.stringify(payload, null, 2));
}

function csvCell(v) {
  if (v == null) return '';
  const s = String(v);
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCSV(rows) {
  // Semicolon separator + BOM so Excel in Polish locale opens it correctly.
  return '\uFEFF' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
}

export function trainingsCSV(state) {
  const sub = (t) =>
    t.kind === 'dry' ? DRY_CATEGORIES.find((c) => c.id === t.dry?.category)?.label : t.kind === 'recovery' ? RECOVERY_CATEGORIES.find((c) => c.id === t.recovery?.category)?.label : t.swim?.poolLength ? `${t.swim.poolLength} m` : '';
  const rows = [['Data', 'Godzina', 'Rodzaj', 'Kategoria', 'Tytuł', 'Status', 'Powód nieobecności', 'Czas (min)', 'Dystans plan (m)', 'Dystans wykonany (m)', 'Kalorie', 'Tętno śr.', 'Tętno maks.', 'Samopoczucie (1-5)', 'Zmęczenie (1-10)', 'Jakość (1-5)', 'Notatki', 'Technika']];
  for (const t of [...state.trainings].sort((a, b) => a.date.localeCompare(b.date))) {
    rows.push([
      t.date, t.time, TRAINING_KINDS[t.kind]?.label, sub(t), t.title, TRAINING_STATUS[t.status]?.label,
      t.status === 'missed' ? MISSED_REASONS.find((r) => r.id === t.missedReason)?.label : '',
      t.durationMin, t.swim?.plannedDistance, t.swim?.actualDistance, t.calories, t.hrAvg, t.hrMax, t.mood, t.fatigue, t.quality, t.notes, t.techniqueNotes,
    ]);
  }
  return toCSV(rows);
}

export function resultsCSV(state) {
  const events = allEvents(state);
  const ann = annotatePB(state.results);
  const comp = (id) => state.competitions.find((c) => c.id === id);
  const rows = [['Data', 'Konkurencja', 'Basen', 'Czas', 'Runda', 'Miejsce', 'Zawody', 'Miasto', 'Rekord życiowy', 'Notatki']];
  for (const r of [...state.results].filter((r) => r.timeMs).sort((a, b) => a.date.localeCompare(b.date))) {
    const c = comp(r.competitionId);
    rows.push([r.date, eventName(events.find((e) => e.id === r.eventId)), `${r.pool} m`, formatSwimTime(r.timeMs), roundLabel(r.round), r.place, c?.name || r.competitionName, c?.city, ann.get(r.id)?.isPB ? 'TAK' : '', r.notes]);
  }
  return toCSV(rows);
}

/** Validates a parsed backup file; returns the state object or throws a readable error. */
export function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Plik nie jest poprawnym plikiem JSON.');
  }
  if (!data || typeof data !== 'object' || (!data.profile && !data.trainings)) throw new Error('To nie jest kopia zapasowa Swim Elite Pro.');
  return data;
}
