import { delta } from '../../lib/analysis.js';
import { formatDate } from '../../lib/dates.js';
import { formatDistance, formatDuration, formatHours, formatNumber } from '../../lib/time.js';

const pct = (v) => `${Math.round(v * 100)}%`;
const km = (m) => formatDistance(m, { forceKm: true });

export const METRICS = [
  { id: 'distance', label: 'Kilometry', get: (m) => m.distance, format: km },
  { id: 'sessions', label: 'Treningi', get: (m) => m.sessions, format: (v) => formatNumber(v) },
  { id: 'days', label: 'Dni treningowe', get: (m) => m.days, format: (v) => formatNumber(v) },
  { id: 'duration', label: 'Czas', get: (m) => m.duration, format: (v) => (v < 600 ? formatDuration(v) : formatHours(v)) },
  { id: 'avgSwim', label: 'Średnio na trening w wodzie', get: (m) => m.avgSwim, format: (v) => km(v) },
  { id: 'rate', label: 'Frekwencja', get: (m) => m.rate, format: pct, points: true },
  { id: 'calories', label: 'Kalorie (wpisane)', get: (m) => (m.withCalories ? m.calories : null), format: (v) => `${formatNumber(v)} kcal`, neutral: true },
  { id: 'pbs', label: 'Rekordy życiowe', get: (m) => m.pbs.total, format: (v) => formatNumber(v) },
];

export function DeltaText({ metric, current, previous }) {
  const d = delta(current, previous);
  if (!d) return <span className="cmp-delta none">—</span>;
  const shown = metric.points ? `${Math.round(Math.abs(d.diff) * 100)} p.p.` : d.pct == null ? metric.format(Math.abs(d.diff)) : pct(Math.abs(d.pct));
  const flat = d.diff === 0 || /^0(%| p\.p\.)$/.test(shown);
  return <span className={`cmp-delta ${metric.neutral || flat ? 'none' : d.diff > 0 ? 'up' : 'down'}`}>{flat ? 'bez zmian' : `${d.diff > 0 ? '+' : '−'}${shown}`}</span>;
}

/** Two periods side by side. a = the one being judged, b = the reference. */
export function CompareTable({ a, b, aLabel, bLabel, metrics = METRICS }) {
  // No sessions entered at all means "unknown", not zero kilometres.
  const known = (m, period) => m.id === 'pbs' || period.att.scheduled > 0;
  return (
    <>
    <table className="cmp-table">
      <thead>
        <tr>
          <th />
          <th>{aLabel}</th>
          <th>{bLabel}</th>
          <th>Zmiana</th>
        </tr>
      </thead>
      <tbody>
        {metrics.map((m) => {
          const x = known(m, a) ? m.get(a) : null;
          const y = known(m, b) ? m.get(b) : null;
          if (x == null && y == null) return null;
          return (
            <tr key={m.id}>
              <th scope="row">{m.label}</th>
              <td className="num">
                <b>{x == null ? '—' : m.format(x)}</b>
              </td>
              <td className="num muted">{y == null ? '—' : m.format(y)}</td>
              <td className="num">
                <DeltaText metric={m} current={x} previous={y} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
    {[[a, aLabel], [b, bLabel]].filter(([p]) => !p.att.scheduled).map(([p, label]) => (
      <p key={p.from} className="t-caption muted" style={{ marginTop: 8 }}>Brak treningów w dzienniku za okres {label}.</p>
    ))}
    </>
  );
}

export const seasonLabel = (s) => s.name.replace(/^Sezon\s*/i, '');

export function rangeLabel(m) {
  const to = formatDate(m.to, 'short');
  if (m.from === m.to) return to;
  const sameMonth = m.from.slice(0, 7) === m.to.slice(0, 7);
  return `${sameMonth ? Number(m.from.slice(8)) : formatDate(m.from, 'short')}–${to}`;
}
