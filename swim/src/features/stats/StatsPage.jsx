import { useMemo, useState } from 'react';
import { useStore } from '../../data/store.jsx';
import { Page } from '../../components/Page.jsx';
import { Button, Card, CardHead, EmptyState, IconButton, Segmented, StatTile, List, Row } from '../../components/ui.jsx';
import { BarChart, StackBar } from '../../components/Charts.jsx';
import { SelectField } from '../../components/Form.jsx';
import { currentSeason } from '../../data/schema.js';
import { attendance, monthlySeries, pbStats, resultChanges, totals, trainingsInRange, weeklySeries } from '../../lib/stats.js';
import { comparePeriods, periodMetrics, periodRange, previousSeason } from '../../lib/analysis.js';
import { setQuery, useRoute } from '../../router.jsx';
import { CompareTable, rangeLabel, seasonLabel } from './Compare.jsx';
import { addDays, addMonths, capitalize, endOfMonth, formatDate, parseDate, plural, startOfMonth, startOfWeek, today, diffDays } from '../../lib/dates.js';
import { formatHours, formatNumber, formatSwimTime, formatDelta } from '../../lib/time.js';
import { TRAINING_KINDS } from '../../data/constants.js';

const PERIODS = ['week', 'month', 'season', 'all'];

export function StatsPage() {
  const { state } = useStore();
  const { query } = useRoute();
  const period = PERIODS.includes(query.okres) ? query.okres : 'season';
  const season = state.seasons.find((s) => s.id === query.sezon) ?? currentSeason(state);
  const anchor = query.d && parseDate(query.d) ? query.d : today();
  const now = today();

  const [from, to] = useMemo(() => {
    if (period !== 'all') return periodRange(period, anchor, season);
    // Whole history: from the first record to today; plans for the future are not history.
    const dates = [...state.trainings.map((x) => x.date), ...state.results.map((r) => r.date)].filter((d) => d <= now).sort();
    return [dates[0] || now, now];
  }, [period, anchor, season, state.trainings, state.results, now]);

  const list = useMemo(() => trainingsInRange(state.trainings, from, to), [state.trainings, from, to]);
  const tt = totals(list);
  const att = attendance(list);
  const comps = state.competitions.filter((c) => c.startDate >= from && c.startDate <= to && c.startDate <= now);
  const pbs = pbStats(state.results, from, to);
  const changes = resultChanges(state, from, to);
  const cmp = useMemo(() => (period === 'all' ? null : comparePeriods(state, period, anchor, season)), [state, period, anchor, season]);

  const started = from <= now;
  const chartEnd = to < now ? to : now;
  const short = period === 'week' || period === 'month';
  const weeksSpan = Math.max(1, Math.min(26, Math.ceil((diffDays(startOfWeek(from), chartEnd) + 1) / 7)));
  const weeks = weeklySeries(state.trainings, short ? 12 : weeksSpan, chartEnd);
  const months = monthlySeries(state.trainings, short ? addMonths(startOfMonth(chartEnd), -11) : from, chartEnd).slice(-12);

  const done = list.filter((t) => t.status === 'done');
  const avg = (k) => {
    const xs = done.map((t) => Number(t[k])).filter((x) => x > 0);
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  };
  // Weekly average since the first completed session in the period, so months before the app was used do not lower it.
  const firstDone = done.map((t) => t.date).sort()[0];
  const kmPerWeek = firstDone ? tt.distance / Math.max(1, (diffDays(firstDone, chartEnd) + 1) / 7) : 0;
  const stepBy = (dir) => setQuery({ d: period === 'week' ? addDays(startOfWeek(anchor), 7 * dir) : addMonths(startOfMonth(anchor), dir) });
  const isNow = now >= from && now <= to;
  const periodName = period === 'month' ? capitalize(formatDate(from, 'month')) : `${formatDate(from, 'short')} – ${formatDate(to, 'medium')}`;

  const hasData = state.trainings.length > 0 || state.results.length > 0;

  return (
    <Page title="Statystyki">
      <div className="stack stagger">
        <Segmented
          size="lg"
          value={period}
          onChange={(p) => setQuery({ okres: p === 'season' ? '' : p, d: '' })}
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
            <SelectField label="Sezon" value={season.id} onChange={(e) => setQuery({ sezon: e.target.value })} options={state.seasons.map((s) => ({ value: s.id, label: s.name }))} />
          </div>
        )}
        {short ? (
          <div className="week-nav" style={{ '--i': 1 }}>
            <IconButton icon="ChevronLeft" label="Poprzedni okres" onClick={() => stepBy(-1)} />
            <div className="grow t-headline" style={{ textAlign: 'center' }}>{periodName}</div>
            {!isNow && (
              <Button size="sm" variant="gray" onClick={() => setQuery({ d: '' })}>
                Dziś
              </Button>
            )}
            <IconButton icon="ChevronRight" label="Następny okres" onClick={() => stepBy(1)} disabled={to >= now} />
          </div>
        ) : (
          <div className="t-footnote muted" style={{ textAlign: 'center', '--i': 1 }}>
            {formatDate(from, 'medium')} – {formatDate(to, 'medium')}
          </div>
        )}

        {!hasData ? (
          <Card>
            <EmptyState icon="ChartColumn" title="Brak danych do analizy" text="Statystyki wyliczają się wyłącznie z Twoich zapisanych treningów, zawodów i wyników. Dodaj pierwsze dane." />
          </Card>
        ) : (
          <>
            <div className="grid-auto tiles-sm" style={{ '--i': 2 }}>
              <StatTile icon="Waves" color="var(--cat-swim)" label="Kilometry" value={formatNumber(tt.distance / 1000, 1)} unit="km" sub={period === 'week' ? (tt.withoutDistance ? `bez dystansu: ${tt.withoutDistance}` : '') : `śr. ${formatNumber(kmPerWeek / 1000, 1)} km / tydz.`} />
              <StatTile icon="ListChecks" color="var(--blue)" label="Treningi" value={tt.sessions} sub={`${tt.byKind.swim} woda · ${tt.byKind.dry} sucho · ${tt.byKind.recovery} regen.`} />
              <StatTile icon="Clock" color="var(--orange)" label="Czas treningowy" value={formatHours(tt.duration).replace(' h', '')} unit="h" />
              <StatTile icon="Flame" color="var(--red)" label="Kalorie" value={formatNumber(tt.calories)} unit="kcal" sub={tt.sessions ? `wpisane w ${tt.withCalories} z ${tt.sessions}` : ''} />
              <StatTile icon="ChartPie" color="var(--green)" label="Frekwencja" value={att.rate == null ? '—' : Math.round(att.rate * 100)} unit={att.rate == null ? '' : '%'} sub={`${att.missed} opuszczonych · ${att.cancelled} odwołanych`} />
              <StatTile icon="Medal" color="var(--cat-competition)" label="Zawody" value={comps.length} sub={(() => { const up = state.competitions.filter((c) => c.startDate > today() && c.startDate >= from && c.startDate <= to).length; return up ? `rozegrane · +${up} zaplanowane` : 'rozegrane'; })()} />
              <StatTile icon="Zap" color="var(--pink)" label="Rekordy życiowe" value={pbs.total} sub={pbs.first ? `w tym pierwsze wyniki: ${pbs.first}` : ''} />
              <StatTile icon="Gauge" color="var(--indigo)" label="Śr. zmęczenie" value={avg('fatigue') ? formatNumber(avg('fatigue'), 1) : '—'} unit={avg('fatigue') ? '/10' : ''} sub={avg('mood') ? `samopoczucie ${formatNumber(avg('mood'), 1)}/5` : ''} />
            </div>

            {cmp?.previous && started && (
              <Card style={{ '--i': 3 }}>
                <CardHead icon="Repeat" color="var(--indigo)" title={period === 'week' ? 'Tydzień do tygodnia' : period === 'month' ? 'Miesiąc do miesiąca' : 'Sezon do sezonu'} />
                <CompareTable a={cmp.current} b={cmp.previous} aLabel={period === 'season' ? seasonLabel(season) : rangeLabel(cmp.current)} bLabel={period === 'season' ? seasonLabel(previousSeason(state, season)) : rangeLabel(cmp.previous)} />
                {cmp.inProgress && <p className="t-caption muted" style={{ marginTop: 8 }}>Ten okres jeszcze trwa, więc porównujemy taką samą liczbę dni.</p>}
              </Card>
            )}

            <Card style={{ '--i': 3 }}>
              <CardHead icon="ChartColumn" color="var(--cat-swim)" title="Kilometry tygodniowo" />
              <BarChart
                data={weeks.map((w) => ({ key: w.key, label: formatDate(w.from, 'short').replace('.', ''), value: w.distance / 1000, tip: `${formatDate(w.from, 'short')} – ${formatDate(w.to, 'short')} · treningi: ${w.sessions}` }))}
                format={(v, axis) => (axis ? formatNumber(v, 1) : `${formatNumber(v, 1)} km`)}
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
                  data={months.map((m) => ({ key: m.key, label: capitalize(formatDate(m.key, 'monthShort')).replace('.', ''), value: m.distance / 1000, tip: `${capitalize(formatDate(m.key, 'month'))} · treningi: ${m.sessions}` }))}
                  format={(v, axis) => (axis ? formatNumber(v, 1) : `${formatNumber(v, 1)} km`)}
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

            <MonthCompare state={state} />

            <List header="Zmiany wyników w okresie" footer="Porównanie pierwszego wyniku w okresie z najlepszym. Zielony = szybciej.">
              {changes.length === 0 ? (
                <Row title="Brak wyników w tym okresie" subtitle="Dodaj wyniki z zawodów lub sprawdzianów" />
              ) : (
                changes.map((c) => (
                  <Row key={c.key} href={`#/wyniki/${c.eventId}?pool=${c.pool}`} title={`${c.name} · ${c.pool} m`} subtitle={`${c.count} ${plural(c.count, ['start', 'starty', 'startów'])} · najlepszy ${formatSwimTime(c.best.timeMs)}${c.pb && c.pb.id === c.best.id ? ' (PB)' : ''}`}>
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

            <List header="Podsumowania">
              <Row icon="Trophy" iconColor="var(--gold)" title={season.name} subtitle="Podsumowanie sezonu" href={`#/sezon/${season.id}`} />
              <Row icon="ListChecks" iconColor="var(--blue)" title="Podsumowanie tygodnia" href={`#/tydzien${period === 'week' ? `?w=${from}` : ''}`} />
              <Row icon="Repeat" iconColor="var(--teal)" title="Frekwencja i regularność" href="#/frekwencja" />
              <Row icon="Zap" iconColor="var(--pink)" title="Historia rekordów" href="#/rekordy" />
            </List>
          </>
        )}
      </div>
    </Page>
  );
}

/** Any two months side by side. */
function MonthCompare({ state }) {
  const now = today().slice(0, 7);
  const months = useMemo(() => [...new Set([now, ...state.trainings.filter((t) => t.date.slice(0, 7) <= now && t.status === 'done').map((t) => t.date.slice(0, 7))])].sort().reverse(), [state.trainings, now]);
  const [pick, setPick] = useState({});
  const full = months.filter((m) => m < now);
  const a = months.includes(pick.a) ? pick.a : full[0];
  const b = months.includes(pick.b) ? pick.b : full[1];
  if (months.length < 3) return null;
  const label = (m) => capitalize(formatDate(`${m}-01`, 'month'));
  const data = (m) => periodMetrics(state, `${m}-01`, m === now ? today() : endOfMonth(`${m}-01`));
  const options = months.map((m) => ({ value: m, label: `${label(m)}${m === now ? ' (trwa)' : ''}` }));
  return (
    <Card>
      <CardHead icon="CalendarRange" color="var(--teal)" title="Porównaj dowolne miesiące" />
      <div className="month-pick">
        <select className="select" aria-label="Pierwszy miesiąc" value={a} onChange={(e) => setPick((p) => ({ ...p, a: e.target.value }))}>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <select className="select" aria-label="Drugi miesiąc" value={b} onChange={(e) => setPick((p) => ({ ...p, b: e.target.value }))}>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
      <CompareTable a={data(a)} b={data(b)} aLabel={formatDate(`${a}-01`, 'monthShort')} bLabel={formatDate(`${b}-01`, 'monthShort')} />
      {(a === now || b === now) && <p className="t-caption muted" style={{ marginTop: 8 }}>Bieżący miesiąc liczony do dziś.</p>}
    </Card>
  );
}
