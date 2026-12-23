// Swim times are stored as integer milliseconds. Display uses hundredths: 2:05.34, 58.12.

/** Parses "2:05.34", "2:05,34", "58.12", "58", "1:02:03.10" into ms. Returns null when invalid. */
export function parseSwimTime(input) {
  if (input == null) return null;
  const s = String(input).trim().replace(',', '.');
  if (!s) return null;
  if (!/^\d{1,2}(:\d{1,2}){0,2}(\.\d{1,3})?$/.test(s)) return null;
  const [main, frac = ''] = s.split('.');
  const parts = main.split(':').map(Number);
  if (parts.length > 1 && parts.slice(1).some((p) => p >= 60)) return null;
  let seconds = 0;
  for (const p of parts) seconds = seconds * 60 + p;
  const ms = seconds * 1000 + Math.round(Number(`0.${frac || '0'}`) * 1000);
  return ms > 0 ? ms : null;
}

/**
 * Phone keypads have no ":" key, so digits alone are enough: they fill in from the right
 * like on a stopwatch. "20534" -> "2:05.34", "5812" -> "58.12".
 */
export function maskSwimTime(input) {
  const d = String(input ?? '').replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 8);
  if (d.length <= 2) return d;
  const cs = d.slice(-2);
  const s = d.slice(-4, -2);
  const m = d.slice(-6, -4);
  const h = d.slice(0, -6);
  return `${h ? `${h}:` : ''}${m ? `${m}:` : ''}${s}.${cs}`;
}

/** 125340 -> "2:05.34"; 58120 -> "58.12". */
export function formatSwimTime(ms) {
  if (ms == null || !Number.isFinite(ms)) return '—';
  const totalCs = Math.round(ms / 10);
  const cs = totalCs % 100;
  const totalS = Math.floor(totalCs / 100);
  const s = totalS % 60;
  const m = Math.floor(totalS / 60) % 60;
  const h = Math.floor(totalS / 3600);
  const cc = String(cs).padStart(2, '0');
  if (h) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${cc}`;
  if (m) return `${m}:${String(s).padStart(2, '0')}.${cc}`;
  return `${s}.${cc}`;
}

/** Signed difference, e.g. -1.24 s -> "−1.24". */
export function formatDelta(ms) {
  if (ms == null || !Number.isFinite(ms)) return '—';
  const sign = ms < 0 ? '−' : ms > 0 ? '+' : '±';
  return `${sign}${formatSwimTime(Math.abs(ms))}`;
}

/** Parses "1:30" (interval) or "20" / "20s" (seconds) into seconds; null if invalid. */
export function parseClock(input) {
  if (input == null) return null;
  const s = String(input).trim().replace(/s$/i, '');
  if (!s) return null;
  if (/^\d+$/.test(s)) return Number(s);
  const m = /^(\d{1,3}):(\d{2})$/.exec(s);
  if (!m || Number(m[2]) >= 60) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Minutes -> "1 h 30 min" / "45 min". */
export function formatDuration(min) {
  const v = Math.round(Number(min) || 0);
  if (v <= 0) return '0 min';
  const h = Math.floor(v / 60);
  const m = v % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Hours with one decimal for big totals: 5430 min -> "90,5 h". */
export function formatHours(min) {
  const h = (Number(min) || 0) / 60;
  return `${h.toLocaleString('pl-PL', { maximumFractionDigits: h < 10 ? 1 : 0 })} h`;
}

/** Metres -> "12,4 km" or "800 m". */
export function formatDistance(m, { forceKm = false } = {}) {
  const v = Number(m) || 0;
  if (!forceKm && v < 1000) return `${v.toLocaleString('pl-PL')} m`;
  return `${(v / 1000).toLocaleString('pl-PL', { maximumFractionDigits: v >= 100000 ? 0 : 1 })} km`;
}

export function formatNumber(n, digits = 0) {
  return (Number(n) || 0).toLocaleString('pl-PL', { maximumFractionDigits: digits });
}
