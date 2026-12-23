import { useEffect, useState } from 'react';

// Hash routing keeps the app working from any static host and sub-folder.
const decode = (s) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

function parse(hash = window.location.hash) {
  const raw = hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = raw.split('?');
  const segments = path.split('/').filter(Boolean).map(decode);
  return { path: `/${segments.join('/')}`, segments, query: Object.fromEntries(new URLSearchParams(qs)) };
}

const NAMES = { '': 'Pulpit', kalendarz: 'Kalendarz', treningi: 'Treningi', frekwencja: 'Frekwencja', zawody: 'Zawody', wyniki: 'Wyniki', rekordy: 'Rekordy', cele: 'Cele', statystyki: 'Statystyki', kariera: 'Historia', profil: 'Profil', ustawienia: 'Ustawienia', wiecej: 'Więcej', tydzien: 'Tydzień', sezon: 'Sezon', samopoczucie: 'Samopoczucie' };

// Screens visited in this session: the back link returns to where the athlete really came
// from, with its filters, date and scroll position.
const visited = [{ hash: window.location.hash || '#/', path: parse().path, scroll: 0 }];

/** The screen before the current one, or null when the app was opened directly here. */
export function previousScreen() {
  const prev = visited.at(-2);
  if (!prev) return null;
  const seg = parse(prev.hash).segments;
  return { hash: prev.hash, label: (seg[1] && { treningi: 'Trening', zawody: 'Zawody', wyniki: 'Konkurencja' }[seg[0]]) || NAMES[seg[0] ?? ''] || 'Wróć' };
}

/** Back to the previous screen; `fallback` when there is none (e.g. opened from a link). */
export function goBack(fallback = '/') {
  if (visited.length > 1) window.history.back();
  else navigate(fallback, { replace: true });
}

export function useRoute() {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener('swim:route', on);
    return () => window.removeEventListener('swim:route', on);
  }, []);
  return route;
}

window.history.scrollRestoration = 'manual';
window.addEventListener('hashchange', () => {
  const next = parse();
  const hash = window.location.hash || '#/';
  const top = visited.at(-1);
  if (next.path === top.path) top.hash = hash; // only the query (view, filters, week…) changed
  else {
    top.scroll = window.scrollY;
    const back = visited.at(-2)?.path === next.path;
    if (back) visited.pop();
    else visited.push({ hash, path: next.path, scroll: 0 });
    visited.at(-1).hash = hash;
    const y = back ? visited.at(-1).scroll : 0;
    requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo({ top: y })));
  }
  window.dispatchEvent(new Event('swim:route'));
});

function replaceHash(hash) {
  try {
    window.history.replaceState(null, '', hash);
  } catch {
    return; // Safari limits how often the address may change; the next change will catch up.
  }
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function navigate(to, { replace = false } = {}) {
  const hash = to.startsWith('#') ? to : `#${to}`;
  if (replace) {
    visited.at(-1).hash = hash;
    visited.at(-1).path = parse(hash).path;
    replaceHash(hash);
  } else window.location.hash = hash;
}

export function setQuery(patch) {
  const r = parse();
  const q = new URLSearchParams({ ...r.query, ...patch });
  for (const [k, v] of [...q.entries()]) if (v === '' || v == null || v === 'undefined') q.delete(k);
  const s = q.toString();
  replaceHash(`#${r.path}${s ? `?${s}` : ''}`);
}
