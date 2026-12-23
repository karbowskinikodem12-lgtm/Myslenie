// Results copied by the athlete from their SwimRankings profile. The site gives no API and blocks
// programs, so the page is copied by hand and only its text is read here. Nothing is guessed:
// what cannot be read for certain is counted and reported.
import { parseSwimTime } from './time.js';
import { parseDate, pad, addDays, today } from './dates.js';
import { allEvents } from '../data/schema.js';
import { uid } from './id.js';

const plain = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').toLowerCase();
const clean = (s) => String(s ?? '').replace(/[\s\u00a0]+/g, ' ').trim();

const STROKE_WORDS = [
  ['free', 'freestyle|free|dowoln\\w*|dow|freistil'],
  ['back', 'backstroke|back|grzbiet\\w*|grzb|rucken'],
  ['breast', 'breaststroke|breast|klasyczn\\w*|klas|brust'],
  ['fly', 'butterfly|fly|motylkow\\w*|mot|delfin\\w*|schmetterling'],
  ['im', 'individual medley|medley|im|zmienn\\w*|zm|lagen'],
].map(([id, words]) => [id, new RegExp(`^(?:${words})(?![a-z])\\.?(.*)$`)]);
const MONTHS = { jan: 1, sty: 1, feb: 2, lut: 2, mar: 3, apr: 4, kwi: 4, may: 5, maj: 5, mai: 5, jun: 6, cze: 6, jul: 7, lip: 7, aug: 8, sie: 8, sep: 9, wrz: 9, oct: 10, okt: 10, paz: 10, nov: 11, lis: 11, dec: 12, dez: 12, gru: 12 };

/** "100m Butterfly", "100 m motylkowym", "50m Freestyle Lap" -> { distance, stroke, lap }. */
export function readEvent(cell) {
  const s = plain(cell);
  if (/^\d\s*x\s*\d+/.test(s)) return { relay: true };
  const m = /^(25|50|100|200|400|800|1500)\s*m?\s+(?:st\.|stylem|styl)?\s*(.+)$/.exec(s);
  if (!m) return null;
  for (const [stroke, re] of STROKE_WORDS) {
    const rest = re.exec(m[2])?.[1].trim();
    if (rest == null) continue;
    if (/^\(?(lap|split|miedzyczas)/.test(rest)) return { lap: true };
    return rest && !/^[-–:(|]/.test(rest) ? null : { distance: Number(m[1]), stroke };
  }
  return null;
}

export function readCourse(cell) {
  const s = plain(cell);
  const m = /^(?:basen |pool )?(25|50)\s*m?(?: pool)?$/.exec(s);
  if (m) return /m|basen|pool/.test(s) ? Number(m[1]) : null;
  if (/^(long course|lcm\b|langbahn|dlugi basen|basen dlugi)/.test(s)) return 50;
  if (/^(short course|scm\b|kurzbahn|krotki basen|basen krotki)/.test(s)) return 25;
  return null;
}

/** First day of "14 Mar 2024", "14 - 16 Mar 2024", "30 Dec 2023 - 2 Jan 2024", "14.03.2024", "2024-03-14". */
export function readDate(cell) {
  const s = plain(cell);
  const iso = (y, m, d) => {
    const out = `${y}-${pad(m)}-${pad(d)}`;
    return parseDate(out) ? out : null;
  };
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return iso(m[1], Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(s);
  if (m) return iso(m[3], Number(m[2]), Number(m[1]));
  m = /^(\d{1,2})\.?(?:\s*[-–]\s*\d{1,2}\.?)?\s+([a-z]{3,})\.?(?:\s+(\d{4}))?(?:\s*[-–]\s*\d{1,2}\.?\s+[a-z]{3,}\.?)?(?:\s+(\d{4}))?$/.exec(s);
  const month = m && MONTHS[m[2].slice(0, 3)];
  return month && (m[3] || m[4]) ? iso(m[3] || m[4], month, Number(m[1])) : null;
}

/** Hand-timed results end with "M". Anything under 9 s is a reaction or a split, not a race. */
export function readTime(cell) {
  const m = /^((?:\d{1,2}:){0,2}\d{1,2}[.,]\d{2})\s*[a-z*]?$/i.exec(cell);
  const ms = m && parseSwimTime(m[1]);
  return ms >= 9000 ? ms : null;
}

const DATE_SRC = String.raw`\d{4}-\d{2}-\d{2}|\d{1,2}[./]\d{1,2}[./]\d{4}|\d{1,2}\.?(?:\s*[-–]\s*\d{1,2}\.?)?\s+\p{L}{3,}\.?(?:\s+\d{4})?(?:\s*[-–]\s*\d{1,2}\.?\s+\p{L}{3,}\.?)?\s+\d{4}`;
const SPACED = new RegExp(String.raw`^(?:(\d{2,4}\s*m?\s+\p{L}.*?)\s+)?(?:(25\s*m|50\s*m)\s+)?((?:\d{1,2}:){0,2}\d{1,2}[.,]\d{2}M?)\s+(?:(?:\d{1,4}|-)\s+)?(${DATE_SRC})(?:\s+(.*))?$`, 'u');

/** Plain text -> lines of cells. A row pasted with spaces instead of tabs is split as well. */
export function textToLines(text) {
  return String(text)
    .split(/\r?\n/)
    .map((line) => {
      const cells = line.split('\t').map((c) => ({ text: clean(c) }));
      if (cells.length > 1) return { row: true, cells };
      const m = SPACED.exec(cells[0].text);
      return m ? { row: true, cells: m.slice(1).filter(Boolean).map((c) => ({ text: c })) } : { row: false, cells };
    })
    .filter((l) => l.cells.some((c) => c.text));
}

/** Copied HTML -> lines of cells. Keeps the meet name, which the site shows only as a link's tooltip. */
export function htmlToLines(html) {
  const out = [];
  let buffer = '';
  const flush = () => {
    if (clean(buffer)) out.push({ row: false, cells: [{ text: clean(buffer) }] });
    buffer = '';
  };
  const walk = (node) => {
    if (node.nodeType === 3) buffer += node.nodeValue;
    if (node.nodeType !== 1 || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(node.tagName)) return;
    if (node.tagName === 'SELECT') {
      flush();
      buffer = node.querySelector('option[selected]')?.textContent ?? '';
      return flush();
    }
    if (node.tagName === 'TR' && !node.querySelector('table')) {
      flush();
      const cells = [...node.children].map((td) => ({ text: clean(td.textContent), title: clean(td.querySelector('a[title]')?.getAttribute('title')) }));
      if (cells.some((c) => c.text)) out.push({ row: true, cells });
      return;
    }
    const inline = /^(A|B|I|EM|STRONG|SPAN|FONT|SUP|SUB|SMALL|IMG)$/.test(node.tagName);
    if (!inline) flush();
    node.childNodes.forEach(walk);
    if (!inline) flush();
  };
  walk(new DOMParser().parseFromString(html, 'text/html').body);
  return out;
}

/** Lines -> { results: [{ distance, stroke, pool, timeMs, date, city, meet }], laps, relays, unclear }. */
export function readResults(lines, now = today()) {
  const found = { results: [], laps: 0, relays: 0, unclear: 0 };
  // The printed PDF puts seasons side by side; copied as text, times lose their events.
  if (lines.some((l) => /(sezon|season|saison) 20\d\d (sezon|season|saison) 20\d\d/.test(plain(l.cells.map((c) => c.text).join(' '))))) return { ...found, pdf: true };
  let event = null; // heading that applies to the rows below
  let pool = null; // 25, 50, null = not given, 'mixed' = both side by side
  let menu = new Set(); // different events in a row without a time: a list to choose from, not a heading
  let direct = false; // the event stands right before the time
  let open = null; // result being read from a list with one cell per line

  const put = (r) => {
    if (r.event?.lap) found.laps++;
    else if (r.event?.relay) found.relays++;
    else if (!r.date || r.date > now || r.pool === 'mixed') found.unclear++;
    else found.results.push({ distance: r.event?.distance ?? null, stroke: r.event?.stroke ?? null, pool: r.pool, timeMs: r.timeMs, date: r.date, city: r.texts[0] ?? '', meet: r.texts[1] ?? r.title ?? '' });
  };
  const close = () => {
    if (open) put(open);
    open = null;
  };
  const setEvent = (e) => {
    event = e;
    menu.add(JSON.stringify(e));
    direct = true;
  };
  const eventForTime = () => {
    if (menu.size > 1 && !direct) event = null;
    menu = new Set();
    direct = false;
    return event;
  };

  for (const { row, cells } of lines) {
    if (row) {
      close();
      const kinds = cells.map((c) => ({ ...c, time: readTime(c.text), date: readDate(c.text), event: readEvent(c.text), course: readCourse(c.text) }));
      const times = kinds.filter((k) => k.time);
      if (!times.length) {
        const courses = new Set(kinds.map((k) => k.course).filter(Boolean));
        const ev = kinds.filter((k) => k.event);
        ev.forEach((k) => setEvent(k.event));
        if (courses.size) pool = courses.size > 1 ? 'mixed' : [...courses][0];
        if (!ev.length) direct = false;
        continue;
      }
      const at = kinds.findIndex((k) => k.date);
      if (kinds.filter((k) => k.date).length > 1) {
        found.unclear += times.length;
        continue;
      }
      const start = kinds.indexOf(times[0]);
      const head = kinds.slice(0, start);
      const own = head.find((k) => k.event)?.event;
      if (own) {
        menu = new Set();
        direct = false;
      }
      const after = at < 0 ? [] : kinds.slice(at + 1).filter((k) => k.text && k.text !== '-');
      put({ event: own ?? eventForTime(), pool: head.find((k) => k.course)?.course ?? pool, timeMs: times[0].time, date: at < 0 ? null : kinds[at].date, texts: after.map((k) => k.text), title: after.find((k) => k.title)?.title });
      continue;
    }

    const { text } = cells[0];
    const time = readTime(text);
    const date = readDate(text);
    const ev = readEvent(text);
    const course = readCourse(text);
    if (time) {
      close();
      open = { event: eventForTime(), pool, timeMs: time, date: null, texts: [] };
    } else if (date && open && !open.date) open.date = date;
    else if (ev) {
      close();
      setEvent(ev);
    } else if (course) {
      close();
      pool = course;
    } else if (open?.date && open.texts.length < 2) open.texts.push(text);
    else if (!open) direct = false;
  }
  close();
  return found;
}

const DAYS_APART = 7; // the site may give the first day of the meet
const near = (a, b) => a >= addDays(b, -DAYS_APART) && a <= addDays(b, DAYS_APART);

/**
 * Compares what was read with the saved results.
 * status: 'new' | 'start' (a planned start waiting for its time) | 'saved' | 'incomplete' (needs an event or a pool).
 */
export function planImport(state, results, missing = {}) {
  const events = allEvents(state);
  const custom = new Map();
  const taken = state.results.filter((r) => r.timeMs).map((r) => ({ ...r }));
  const usedStarts = new Set();

  const rows = results.map((r) => {
    let ev = r.stroke ? events.filter((e) => e.distance === r.distance && e.stroke === r.stroke).sort((a, b) => Number(!!a.name) - Number(!!b.name))[0] : events.find((e) => e.id === missing.eventId);
    if (!ev && r.stroke) {
      ev = { id: `${r.distance}${r.stroke}`, distance: r.distance, stroke: r.stroke, name: '', custom: true };
      custom.set(ev.id, ev);
    }
    const pool = r.pool ?? (Number(missing.pool) || null);
    const row = { ...r, event: ev, pool };
    if (!ev || !pool) return { ...row, status: 'incomplete' };
    const same = (x) => x.eventId === ev.id && Number(x.pool) === pool;
    if (taken.some((x) => same(x) && x.timeMs === r.timeMs && near(x.date, r.date))) return { ...row, status: 'saved' };

    const comps = state.competitions.filter((c) => c.startDate <= r.date && (c.endDate || c.startDate) >= r.date && Number(c.poolLength || pool) === pool);
    const place = plain(`${r.city} ${r.meet}`);
    const comp = comps.find((c) => (c.city && place.includes(plain(c.city))) || (r.meet && plain(c.name) === plain(r.meet))) ?? null;
    const starts = state.results.filter((x) => !x.timeMs && !x.dq && same(x) && x.date === r.date && !usedStarts.has(x.id));
    const base = { eventId: ev.id, pool, date: r.date, timeMs: r.timeMs, source: 'swimrankings' };
    taken.push(base);
    if (starts.length === 1) {
      usedStarts.add(starts[0].id);
      return { ...row, status: 'start', item: { ...starts[0], timeMs: r.timeMs } };
    }
    return { ...row, status: 'new', item: { ...base, id: uid('res'), competitionId: comp?.id ?? '', competitionName: comp ? '' : [r.meet, r.city].filter(Boolean).join(', '), startTime: '', round: '', place: null, reaction: '', dq: false, countsForPB: true, notes: '' } };
  });
  return { rows, customEvents: [...custom.values()] };
}
