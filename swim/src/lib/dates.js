// Calendar dates are stored as local "YYYY-MM-DD" strings and times as "HH:mm".
// Parsing them as local dates avoids the UTC shift of new Date('2026-01-05').

export const pad = (n) => String(n).padStart(2, '0');

export function toISODate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getMonth() === m - 1 ? date : null;
}

/** Date + optional "HH:mm" -> Date (local). */
export function toDateTime(iso, time) {
  const d = parseDate(iso);
  if (!d) return null;
  if (time && /^\d{1,2}:\d{2}$/.test(time)) {
    const [h, mi] = time.split(':').map(Number);
    d.setHours(h, mi, 0, 0);
  }
  return d;
}

export const today = () => toISODate(new Date());

export function addDays(iso, n) {
  const d = parseDate(iso);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

export function addMonths(iso, n) {
  const d = parseDate(iso);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toISODate(d);
}

/** Monday-based start of week. */
export function startOfWeek(iso) {
  const d = parseDate(iso);
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow);
  return toISODate(d);
}

export const startOfMonth = (iso) => `${iso.slice(0, 7)}-01`;
export function endOfMonth(iso) {
  const d = parseDate(startOfMonth(iso));
  return toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

export function diffDays(a, b) {
  const da = parseDate(a);
  const db = parseDate(b);
  return Math.round((db - da) / 86400000);
}

export function isBetween(iso, from, to) {
  return (!from || iso >= from) && (!to || iso <= to);
}

export function ageFrom(birthIso, onIso = today()) {
  const b = parseDate(birthIso);
  const o = parseDate(onIso);
  if (!b || !o) return null;
  let age = o.getFullYear() - b.getFullYear();
  if (o.getMonth() < b.getMonth() || (o.getMonth() === b.getMonth() && o.getDate() < b.getDate())) age -= 1;
  return age >= 0 ? age : null;
}

const fmt = (opts) => new Intl.DateTimeFormat('pl-PL', opts);
const F = {
  long: fmt({ weekday: 'long', day: 'numeric', month: 'long' }),
  full: fmt({ day: 'numeric', month: 'long', year: 'numeric' }),
  medium: fmt({ day: 'numeric', month: 'short', year: 'numeric' }),
  short: fmt({ day: 'numeric', month: 'short' }),
  month: fmt({ month: 'long', year: 'numeric' }),
  monthShort: fmt({ month: 'short' }),
  weekdayShort: fmt({ weekday: 'short' }),
  weekday: fmt({ weekday: 'long' }),
};

export function formatDate(iso, style = 'medium') {
  const d = parseDate(iso);
  return d ? F[style].format(d) : '—';
}

export function capitalize(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

export function relativeDay(iso, base = today()) {
  const n = diffDays(base, iso);
  if (n === 0) return 'Dziś';
  if (n === 1) return 'Jutro';
  if (n === -1) return 'Wczoraj';
  if (n > 1 && n < 7) return capitalize(formatDate(iso, 'weekday'));
  return formatDate(iso, 'short');
}

/** Polish plural: plural(5, ['dzień','dni','dni']). */
export function plural(n, [one, few, many]) {
  const a = Math.abs(n);
  if (a === 1) return one;
  const d = a % 10;
  const t = a % 100;
  if (d >= 2 && d <= 4 && (t < 12 || t > 14)) return few;
  return many;
}

/** Days from Monday to Sunday containing iso. */
export function weekDays(iso) {
  const s = startOfWeek(iso);
  return Array.from({ length: 7 }, (_, i) => addDays(s, i));
}

/** 6x7 grid of ISO dates for a month view (Monday first). */
export function monthGrid(iso) {
  const first = startOfMonth(iso);
  const start = startOfWeek(first);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

export const WEEKDAY_SHORT = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'];
