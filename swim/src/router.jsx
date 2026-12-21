import { useEffect, useState } from 'react';

// Hash routing keeps the app working from any static host and sub-folder.
function parse() {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = raw.split('?');
  const segments = path.split('/').filter(Boolean).map(decodeURIComponent);
  return { path: `/${segments.join('/')}`, segments, query: Object.fromEntries(new URLSearchParams(qs)) };
}

export function useRoute() {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    let lastPath = parse().path;
    const on = () => {
      const next = parse();
      setRoute(next);
      // Scroll to top only when the screen changes, not when a query (view, week…) changes.
      if (next.path !== lastPath) window.scrollTo({ top: 0 });
      lastPath = next.path;
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function navigate(to, { replace = false } = {}) {
  const hash = to.startsWith('#') ? to : `#${to}`;
  if (replace) window.history.replaceState(null, '', hash);
  if (replace) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else window.location.hash = hash;
}

export function setQuery(patch) {
  const r = parse();
  const q = new URLSearchParams({ ...r.query, ...patch });
  for (const [k, v] of [...q.entries()]) if (v === '' || v == null || v === 'undefined') q.delete(k);
  const s = q.toString();
  window.history.replaceState(null, '', `#${r.path}${s ? `?${s}` : ''}`);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}
