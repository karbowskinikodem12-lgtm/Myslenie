import { addDays, capitalize, formatDate, plural, startOfWeek, today, WEEKDAY_SHORT } from '../../lib/dates.js';
import { regularity } from '../../lib/analysis.js';
import { Card, CardHead, EmptyState, StatTile } from '../../components/ui.jsx';
import { formatNumber } from '../../lib/time.js';

const WEEKS = 17;

/** Streaks, breaks and a day-by-day map of completed sessions. */
export function Regularity({ trainings, from, to, target }) {
  const r = regularity(trainings, { from, to, target });
  const end = to && to < today() ? to : today();
  const running = end === today();
  const start = addDays(startOfWeek(end), -7 * (WEEKS - 1));
  const max = Math.max(1, ...r.weekday);
  if (!r.days)
    return (
      <Card>
        <CardHead icon="Repeat" color="var(--teal)" title="Regularność" />
        <EmptyState compact icon="Repeat" title="Brak wykonanych treningów w tym okresie" />
      </Card>
    );
  return (
    <Card>
      <CardHead icon="Repeat" color="var(--teal)" title="Regularność" />
      <div className="grid-auto tiles-sm inset-tiles">
        <StatTile label="Dni treningowe" value={formatNumber(r.daysPerWeek, 1)} unit="/ tydz." sub={`${r.days} ${plural(r.days, ['dzień', 'dni', 'dni'])} z treningiem`} />
        {running && <StatTile label="Obecna seria" value={r.current} unit="tyg." sub={`tygodnie z min. ${r.need} tren.`} />}
        <StatTile label="Najdłuższa seria" value={r.longest} unit="tyg." sub={`na ${r.weeks} ${plural(r.weeks, ['tydzień', 'tygodnie', 'tygodni'])}`} />
        <StatTile label="Najdłuższa przerwa" value={r.longestBreak?.days ?? 0} unit={plural(r.longestBreak?.days ?? 0, ['dzień', 'dni', 'dni'])} sub={r.longestBreak ? `${formatDate(r.longestBreak.from, 'short')} – ${formatDate(r.longestBreak.to, 'short')}` : ''} />
      </div>
      <div className="t-footnote muted" style={{ margin: '16px 0 8px' }}>Ostatnie {WEEKS} tygodni {running ? '' : 'okresu'}</div>
      <div className="heatmap" role="img" aria-label={`Mapa treningów z ostatnich ${WEEKS} tygodni`}>
        <div className="hm-days">
          {WEEKDAY_SHORT.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        {Array.from({ length: WEEKS }, (_, w) => (
          <div key={w} className="hm-week">
            {WEEKDAY_SHORT.map((_, d) => {
              const iso = addDays(start, w * 7 + d);
              const n = r.byDay.get(iso) || 0;
              const out = iso > end || (from && iso < from);
              return <i key={d} className={out ? 'out' : ''} data-n={Math.min(3, n)} title={out ? undefined : `${capitalize(formatDate(iso, 'long'))}, treningi: ${n}`} />;
            })}
          </div>
        ))}
      </div>
      <div className="legend" style={{ marginTop: 8 }}>
        {['0', '1', '2', '3+'].map((l, n) => (
          <span key={l}>
            <i className="hm-key" data-n={n} />
            {l}
          </span>
        ))}
        <span>treningów w ciągu dnia</span>
      </div>
      <div className="t-footnote muted" style={{ margin: '16px 0 8px' }}>W które dni trenujesz</div>
      <div className="weekday-bars">
        {r.weekday.map((n, d) => (
          <div key={d}>
            <div className="wb-track">
              <i style={{ height: `${(n / max) * 100}%` }} />
            </div>
            <b className="num">{n}</b>
            <span>{WEEKDAY_SHORT[d]}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
