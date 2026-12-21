import { useMemo, useState } from 'react';
import { useStore } from '../../data/store.jsx';
import { Page } from '../../components/Page.jsx';
import { Card, CardHead, EmptyState, Segmented, StatTile, List, Row } from '../../components/ui.jsx';
import { BarChart, StackBar } from '../../components/Charts.jsx';
import { SelectField } from '../../components/Form.jsx';
import { currentSeason } from '../../data/schema.js';
import { attendance, monthlySeries, pbCountInRange, resultChanges, totals, trainingsInRange, weeklySeries } from '../../lib/stats.js';
import { addDays, capitalize, endOfMonth, formatDate, startOfMonth, startOfWeek, today, diffDays } from '../../lib/dates.js';
import { formatDistance, formatHours, formatNumber, formatSwimTime, formatDelta } from '../../lib/time.js';
import { TRAINING_KINDS } from '../../data/constants.js';

export function StatsPage() {
  const { state } = useStore();
  const [period, setPeriod] = useState('season');
  const [seasonId, setSeasonId] = useState(currentSeason(state).id);
  const season = state.seasons.find((s) => s.id === seasonId) ?? currentSeason(state);

  const [from, to] = useMemo(() => {
    const t = today();
    if (period === 'week') return [startOfWeek(t), addDays(startOfWeek(t), 6)];
    if (period === 'month') return [startOfMonth(t), endOfMonth(t)];
    if (period === 'season') return [season.startDate, season.endDate];
    const dates = [...state.trainings.map((x) => x.date), ...state.results.map((r) => r.date)].sort();
    return [dates[0] || t, dates.at(-1) && dates.at(-1) > t ? dates.at(-1) : t];
  }, [period, season, state.trainings, state.results]);

  const list = useMemo(() => trainingsInRange(state.trainings, from, to), [state.trainings, from, to]);
  const tt = totals(list);
  const att = attendance(list);
  const comps = state.competitions.filter((c) => c.startDate >= from && c.startDate <= to && c.startDate <= today());
  const pbs = pbCountInRange(state.results, from, to);
  const changes = resultChanges(state, from, to);

  const chartEnd = to < today() ? to : today();
  const weeksSpan = Math.max(1, Math.min(26, Math.ceil((diffDays(startOfWeek(from), chartEnd) + 1) / 7)));
  const weeks = weeklySeries(state.trainings, period === 'week' || period === 'month' ? 12 : weeksSpan, chartEnd);
  const months = monthlySeries(state.trainings, period === 'week' || period === 'month' ? startOfMonth(addDays(today(), -330)) : from, chartEnd).slice(-12);

  const done = list.filter((t) => t.status === 'done');
  const avg = (k) => {
    const xs = done.map((t) => Number(t[k])).filter((x) => x > 0);
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  };
  const kmPerWeek = (() => {
    const days = Math.max(1, diffDays(from, chartEnd) + 1);
    return tt.distance / Math.max(1, days / 7);
  })();

  const hasData = state.trainings.length > 0 || state.results.length > 0;

  return (
    <Page title="Statystyki">
      <div className="stack stagger">
        <Segmented
          size="lg"
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'week', label: 'Tydzień' },
            { value: 'month', label: 'Miesiąc' },
            { value: 'season', label: 'Sezon' },
            { value: 'all', label: 'Całość' },
          ]}
          style={{ '--i': 0 }}
        />
        {period === 'season' && state.seasons.length > 1 && (
          <div className="list">
            <SelectField label="Sezon" value={seasonId} onChange={(e) => setSeasonId(e.target.value)} options={state.seasons.map((s) => ({ value: s.id, label: s.name }))} />
          </div>
        )}
        <div className="t-footnote muted" style={{ textAlign: 'center', '--i': 1 }}>
          {formatDate(from, 'medium')} – {formatDate(to, 'medium')}
        </div>

        {!hasData ? (
          <Card>
            <EmptyState icon="ChartColumn" title="Brak danych do analizy" text="Statystyki wyliczają się wyłącznie z Twoich zapisanych treningów, zawodów i wyników. Dodaj pierwsze dane." />
          </Card>
        ) : (
          <>
            <div className="grid-auto tiles-sm" style={{ '--i': 2 }}>
              <StatTile icon="Waves" color="var(--cat-swim)" label="Kilometry" value={formatNumber(tt.distance / 1000, 1)} unit="km" sub={period === 'week' ? 'w tym tygodniu' : `śr. ${formatNumber(kmPerWeek / 1000, 1)} km / tydz.`} />
              <StatTile icon="ListChecks" color="var(--blue)" label="Treningi" value={tt.sessions} sub={`${tt.byKind.swim} woda · ${tt.byKind.dry} sucho · ${tt.byKind.recovery} regen.`} />
              <StatTile icon="Clock" color="var(--orange)" label="Czas treningowy" value={formatHours(tt.duration).replace(' h', '')} unit="h" />
              <StatTile icon="Flame" color="var(--red)" label="Kalorie" value={formatNumber(tt.calories)} unit="kcal" sub="z wpisanych danych" />
              <StatTile icon="ChartPie" color="var(--green)" label="Frekwencja" value={att.rate == null ? '—' : Math.round(att.rate * 100)} unit={att.rate == null ? '' : '%'} sub={`${att.missed} opuszczonych · ${att.cancelled} odwołanych`} />
              <StatTile icon="Medal" color="var(--cat-competition)" label="Zawody" value={comps.length} sub={(() => { const up = state.competitions.filter((c) => c.startDate > today() && c.startDate >= from && c.startDate <= to).length; return up ? `rozegrane · +${up} zaplanowane` : 'rozegrane'; })()} />
              <StatTile icon="Zap" color="var(--pink)" label="Rekordy życiowe" value={pbs} />
              <StatTile icon="Gauge" color="var(--indigo)" label="Śr. zmęczenie" value={avg('fatigue') ? formatNumber(avg('fatigue'), 1) : '—'} unit={avg('fatigue') ? '/10' : ''} sub={avg('mood') ? `samopoczucie ${formatNumber(avg('mood'), 1)}/5` : ''} />
            </div>

            <Card style={{ '--i': 3 }}>
              <CardHead icon="ChartColumn" color="var(--cat-swim)" title="Kilometry tygodniowo" />
              <BarChart
                data={weeks.map((w) => ({ key: w.key, label: formatDate(w.from, 'short').replace('.', ''), value: w.distance / 1000, tip: `${formatDate(w.from, 'short')} – ${formatDate(w.to, 'short')} · ${w.sessions} tren.` }))}
                format={(v, axis) => (axis ? formatNumber(v, 0) : `${formatNumber(v, 1)} km`)}
                color="var(--cat-swim)"
                goal={state.settings.weeklyDistanceTarget ? state.settings.weeklyDistanceTarget / 1000 : 0}
                goalLabel="cel"
                ariaLabel="Kilometry tygodniowo"
              />
            </Card>

            <div className="dash-grid">
              <Card>
                <CardHead icon="CalendarRange" color="var(--indigo)" title="Kilometry miesięcznie" />
                <BarChart
                  data={months.map((m) => ({ key: m.key, label: capitalize(formatDate(m.key, 'monthShort')).replace('.', ''), value: m.distance / 1000, tip: `${capitalize(formatDate(m.key, 'month'))} · ${m.sessions} tren.` }))}
                  format={(v, axis) => (axis ? formatNumber(v, 0) : `${formatNumber(v, 1)} km`)}
                  color="var(--indigo)"
                  ariaLabel="Kilometry miesięcznie"
                />
              </Card>
              <Card>
                <CardHead icon="Clock" color="var(--orange)" title="Czas treningowy według rodzaju" />
                <div className="metric" style={{ marginBottom: 12 }}>
                  {formatHours(tt.duration)}
                </div>
                <StackBar
                  height={14}
                  parts={Object.keys(TRAINING_KINDS).map((k) => ({ label: TRAINING_KINDS[k].label, value: tt.durationByKind[k] || 0, color: `var(--cat-${k})` }))}
                />
                <div className="stack" style={{ gap: 8, marginTop: 14 }}>
                  {Object.entries(TRAINING_KINDS).map(([k, info]) => (
                    <div key={k} className="row between t-subhead">
                      <span className="row" style={{ gap: 8 }}>
                        <i className="dot" style={{ '--c': `var(--cat-${k})` }} />
                        {info.label}
                      </span>
                      <span className="num muted">
                        {formatHours(tt.durationByKind[k] || 0)} · {tt.byKind[k] || 0}×
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>

            <List header="Zmiany wyników w okresie" footer="Porównanie pierwszego wyniku w okresie z najlepszym. Zielony = szybciej.">
              {changes.length === 0 ? (
                <Row title="Brak wyników w tym okresie" subtitle="Dodaj wyniki z zawodów lub sprawdzianów" />
              ) : (
                changes.map((c) => (
                  <Row key={c.key} href={`#/wyniki/${c.eventId}?pool=${c.pool}`} title={`${c.name} · ${c.pool} m`} subtitle={`${c.count} ${c.count === 1 ? 'start' : 'starty'} · najlepszy ${formatSwimTime(c.best.timeMs)}${c.pb && c.pb.id === c.best.id ? ' (PB)' : ''}`}>
                    <div style={{ textAlign: 'right' }}>
                      <div className="num t-subhead" style={{ fontWeight: 700, color: c.changeMs == null ? 'var(--label-3)' : c.changeMs < 0 ? 'var(--green)' : c.changeMs > 0 ? 'var(--red)' : 'var(--label-2)' }}>
                        {c.changeMs == null ? '—' : formatDelta(c.changeMs)}
                      </div>
                      {c.changePct != null && <div className="t-caption muted num">{formatNumber(c.changePct * 100, 1)}%</div>}
                    </div>
                  </Row>
                ))
              )}
            </List>

            <List header="Sezon w liczbach">
              <Row icon="Waves" iconColor="var(--cat-swim)" title="Dystans w sezonie" value={formatDistance(totals(trainingsInRange(state.trainings, season.startDate, season.endDate)).distance, { forceKm: true })} />
              <Row icon="ListChecks" iconColor="var(--blue)" title="Treningi w sezonie" value={totals(trainingsInRange(state.trainings, season.startDate, season.endDate)).sessions} />
              <Row icon="Medal" iconColor="var(--gold)" title="Zawody w sezonie" value={state.competitions.filter((c) => c.startDate >= season.startDate && c.startDate <= season.endDate).length} />
              <Row icon="Zap" iconColor="var(--pink)" title="Rekordy życiowe w sezonie" value={pbCountInRange(state.results, season.startDate, season.endDate)} />
            </List>
          </>
        )}
      </div>
    </Page>
  );
}
