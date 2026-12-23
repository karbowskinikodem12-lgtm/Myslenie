import { useMemo } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Page } from '../../components/Page.jsx';
import { Card, CardHead, EmptyState, IconButton, List, Row, StatTile } from '../../components/ui.jsx';
import { BarChart } from '../../components/Charts.jsx';
import { SelectField } from '../../components/Form.jsx';
import { navigate } from '../../router.jsx';
import { currentSeason } from '../../data/schema.js';
import { previousSeason, seasonSummary } from '../../lib/analysis.js';
import { monthlySeries } from '../../lib/stats.js';
import { capitalize, formatDate, plural, today } from '../../lib/dates.js';
import { formatHours, formatNumber, formatSwimTime } from '../../lib/time.js';
import { eventLabel, useEventsCatalog } from '../shared.jsx';
import { CompareTable, rangeLabel, seasonLabel } from './Compare.jsx';

export function SeasonPage({ id }) {
  const { state } = useStore();
  const ui = useUI();
  const events = useEventsCatalog();
  const season = state.seasons.find((s) => s.id === id) ?? currentSeason(state);
  const s = useMemo(() => seasonSummary(state, season), [state, season]);
  const end = season.endDate < today() ? season.endDate : today();
  const months = monthlySeries(state.trainings, season.startDate, end);
  const c = s.current;
  const prev = previousSeason(state, season);
  const empty = !c.sessions && !s.starts && !s.competitions.total;

  return (
    <Page title={season.name} eyebrow={`${formatDate(season.startDate, 'medium')} – ${formatDate(season.endDate, 'medium')}`} back={{ href: '#/statystyki', label: 'Statystyki' }} actions={<IconButton icon="Pencil" label="Edytuj sezon" onClick={() => ui.openEditor('season', { item: season })} />}>
      <div className="stack">
        {state.seasons.length > 1 && (
          <div className="list">
            <SelectField label="Sezon" value={season.id} onChange={(e) => navigate(`/sezon/${e.target.value}`, { replace: true })} options={[...state.seasons].sort((a, b) => b.startDate.localeCompare(a.startDate)).map((x) => ({ value: x.id, label: x.name }))} />
          </div>
        )}
        {empty ? (
          <Card>
            <EmptyState icon="Flag" title="Brak danych z tego sezonu" text="Podsumowanie powstanie samo z zapisanych treningów, zawodów i wyników." />
          </Card>
        ) : (
          <>
            <div className="grid-auto tiles-sm">
              <StatTile icon="Waves" color="var(--cat-swim)" label="Kilometry" value={formatNumber(c.distance / 1000, 1)} unit="km" />
              <StatTile icon="ListChecks" color="var(--blue)" label="Treningi" value={c.sessions} sub={`${c.byKind.swim} woda · ${c.byKind.dry} sucho · ${c.byKind.recovery} regen.`} />
              <StatTile icon="Clock" color="var(--orange)" label="Czas" value={formatHours(c.duration)} />
              <StatTile icon="ChartPie" color="var(--green)" label="Frekwencja" value={c.rate == null ? '—' : `${Math.round(c.rate * 100)}%`} sub={`${c.att.missed} opuszczonych`} />
              <StatTile icon="Medal" color="var(--cat-competition)" label="Zawody" value={s.competitions.past} sub={`${s.starts} ${plural(s.starts, ['start', 'starty', 'startów'])} z wynikiem`} />
              <StatTile icon="Award" color="var(--orange)" label="Podium" value={s.medals.reduce((a, b) => a + b, 0)} sub={`1. miejsca: ${s.medals[0]} · 2.: ${s.medals[1]} · 3.: ${s.medals[2]}`} />
              <StatTile icon="Zap" color="var(--pink)" label="Rekordy życiowe" value={c.pbs.total} sub={c.pbs.first ? `w tym pierwsze wyniki: ${c.pbs.first}` : ''} />
              <StatTile icon="Repeat" color="var(--teal)" label="Najdłuższa seria" value={s.regularity.longest} unit="tyg." sub={`tygodnie z min. ${s.regularity.need} tren.`} />
            </div>
            {months.length > 0 && (
              <Card>
                <CardHead icon="CalendarRange" color="var(--indigo)" title="Kilometry miesiąc po miesiącu" />
                <BarChart data={months.map((m) => ({ key: m.key, label: capitalize(formatDate(m.key, 'monthShort')).replace('.', ''), value: m.distance / 1000, tip: `${capitalize(formatDate(m.key, 'month'))}, treningi: ${m.sessions}` }))} format={(v, axis) => (axis ? formatNumber(v, 1) : `${formatNumber(v, 1)} km`)} color="var(--indigo)" ariaLabel="Kilometry w miesiącach sezonu" />
              </Card>
            )}
            {s.previous && (s.previous.sessions > 0 || s.previous.pbs.total > 0) && (
              <Card>
                <CardHead icon="History" color="var(--teal)" title={`Porównanie: ${prev.name}`} />
                <CompareTable a={c} b={s.previous} aLabel={seasonLabel(season)} bLabel={seasonLabel(prev)} />
                {s.inProgress && <p className="t-caption muted" style={{ marginTop: 8 }}>Sezon trwa, więc porównujemy ten sam okres: {rangeLabel(c)}.</p>}
              </Card>
            )}
            {s.best.length > 0 && (
              <List header="Najlepsze wyniki sezonu">
                {s.best.sort((a, b) => a.eventId.localeCompare(b.eventId, 'pl', { numeric: true }) || a.pool - b.pool).map((r) => (
                  <Row key={r.id} title={`${eventLabel(events, r.eventId)} · ${r.pool} m`} subtitle={`${formatDate(r.date, 'medium')}${s.records.some((x) => x.r.id === r.id) ? ' · rekord życiowy' : ''}`} value={formatSwimTime(r.timeMs)} href={`#/wyniki/${r.eventId}?pool=${r.pool}`} />
                ))}
              </List>
            )}
            {s.goals.length > 0 && (
              <List header="Osiągnięte cele">
                {s.goals.map((g) => (
                  <Row key={g.id} icon="Target" iconColor="var(--green)" title={g.title} subtitle={formatDate(g.achievedAt || g.deadline, 'medium')} onClick={() => ui.openEditor('goal', { item: g })} />
                ))}
              </List>
            )}
            {season.notes && (
              <Card>
                <div className="t-upper muted" style={{ marginBottom: 6 }}>Wnioski z sezonu</div>
                <p style={{ whiteSpace: 'pre-wrap' }}>{season.notes}</p>
              </Card>
            )}
          </>
        )}
      </div>
    </Page>
  );
}
