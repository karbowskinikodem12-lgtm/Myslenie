import { useMemo } from 'react';
import { useStore } from '../../data/store.jsx';
import { Page } from '../../components/Page.jsx';
import { Button, Card, CardHead, EmptyState, IconButton, List, Row, StatTile } from '../../components/ui.jsx';
import { BarChart } from '../../components/Charts.jsx';
import { setQuery, useRoute } from '../../router.jsx';
import { addDays, capitalize, formatDate, parseDate, startOfWeek, today, WEEKDAY_SHORT } from '../../lib/dates.js';
import { weekSummary } from '../../lib/analysis.js';
import { formatDistance, formatDuration, formatNumber, formatSwimTime } from '../../lib/time.js';
import { CompetitionRow, eventLabel, TrainingRow, useEventsCatalog } from '../shared.jsx';
import { CompareTable, rangeLabel } from './Compare.jsx';

/** One or two plain sentences built only from the numbers of the week. */
export function weekSentence(s, state) {
  const { current, previous, inProgress } = s;
  const waiting = current.att.pending ? ` Do uzupełnienia: ${current.att.pending}.` : '';
  if (!current.sessions) {
    if (!s.planned) return 'Brak treningów w tym tygodniu.';
    return `${inProgress ? 'Na razie bez wykonanych treningów' : 'Bez wykonanych treningów'}, w planie: ${s.planned}.${waiting}`;
  }
  const parts = [`${inProgress ? 'Do tej pory' : 'W tym tygodniu'}: treningi ${current.sessions}, w wodzie ${formatDistance(current.distance, { forceKm: true })}.`];
  if (previous?.distance > 0 && current.distance > 0) {
    const p = Math.round(((current.distance - previous.distance) / previous.distance) * 100);
    parts.push(p === 0 ? 'Dystans taki sam jak tydzień wcześniej.' : `To ${Math.abs(p)}% ${p > 0 ? 'więcej' : 'mniej'} kilometrów niż ${inProgress ? 'w tych samych dniach poprzedniego tygodnia' : 'tydzień wcześniej'}.`);
  }
  const target = state.settings.weeklyDistanceTarget;
  if (target && current.distance > 0) parts.push(current.distance >= target ? 'Tygodniowy cel kilometrów osiągnięty.' : `Do tygodniowego celu brakuje ${formatDistance(target - current.distance, { forceKm: true })}.`);
  return parts.join(' ') + waiting;
}

export function WeekPage() {
  const { state } = useStore();
  const { query } = useRoute();
  const events = useEventsCatalog();
  const week = startOfWeek(query.w && parseDate(query.w) ? query.w : today());
  const isThis = week === startOfWeek(today());
  const s = useMemo(() => weekSummary(state, week), [state, week]);
  const go = (d) => setQuery({ w: d });
  const w = s.wellness;

  return (
    <Page title="Podsumowanie tygodnia" back={{ href: '#/statystyki', label: 'Statystyki' }}>
      <div className="stack">
        <div className="week-nav">
          <IconButton icon="ChevronLeft" label="Poprzedni tydzień" onClick={() => go(addDays(week, -7))} />
          <div className="grow" style={{ textAlign: 'center' }}>
            <div className="t-headline">
              {formatDate(s.from, 'short')} – {formatDate(s.to, 'medium')}
            </div>
            <div className="t-footnote muted">{isThis ? 'Ten tydzień, jeszcze trwa' : week > today() ? 'Nadchodzący' : 'Zakończony'}</div>
          </div>
          {!isThis && (
            <Button size="sm" variant="gray" onClick={() => go('')}>
              Dziś
            </Button>
          )}
          <IconButton icon="ChevronRight" label="Następny tydzień" onClick={() => go(addDays(week, 7))} />
        </div>

        {!s.list.length && !s.records.length && !s.competitions.length && !w.count ? (
          <Card>
            <EmptyState icon="CalendarRange" title="Brak danych z tego tygodnia" text="Podsumowanie powstanie samo z treningów, wyników i wpisów o samopoczuciu." />
          </Card>
        ) : (
          <>
            <Card>
              <p className="week-sentence">{weekSentence(s, state)}</p>
            </Card>
            <div className="grid-3">
              <StatTile icon="Waves" color="var(--cat-swim)" label="Kilometry" value={formatNumber(s.current.distance / 1000, 1)} unit="km" sub={s.plannedDistance ? `plan ${formatDistance(s.plannedDistance, { forceKm: true })}` : ''} />
              <StatTile icon="ListChecks" color="var(--blue)" label="Treningi" value={s.current.sessions} sub={`z ${s.planned} w planie`} />
              <StatTile icon="Clock" color="var(--orange)" label="Czas" value={formatDuration(s.current.duration)} />
            </div>
            <Card>
              <CardHead icon="ChartColumn" color="var(--cat-swim)" title="Kilometry dzień po dniu" />
              <BarChart
                height={140}
                highlight={-1}
                data={s.byDay.map((d, i) => ({ key: d.date, label: WEEKDAY_SHORT[i], value: d.date > today() ? null : d.distance / 1000, tip: `${capitalize(formatDate(d.date, 'weekday'))}, treningi: ${d.sessions}` }))}
                format={(v) => `${formatNumber(v, 1)}`}
                color="var(--cat-swim)"
                ariaLabel="Kilometry w poszczególne dni"
              />
            </Card>
            {s.previous && (
              <Card>
                <CardHead icon="Repeat" color="var(--indigo)" title="Porównanie z poprzednim tygodniem" />
                <CompareTable a={s.current} b={s.previous} aLabel={rangeLabel(s.current)} bLabel={rangeLabel(s.previous)} />
                {s.inProgress && <p className="t-caption muted" style={{ marginTop: 8 }}>Tydzień trwa, więc porównujemy te same dni.</p>}
              </Card>
            )}
            {s.records.length > 0 && (
              <List header="Rekordy życiowe">
                {s.records.map(({ r, improvementMs }) => (
                  <Row key={r.id} icon="Zap" iconColor="var(--pink)" title={`${eventLabel(events, r.eventId)} · ${r.pool} m`} subtitle={improvementMs ? `poprawa o ${formatSwimTime(improvementMs)} s` : 'pierwszy wynik'} value={formatSwimTime(r.timeMs)} href={`#/wyniki/${r.eventId}?pool=${r.pool}`} />
                ))}
              </List>
            )}
            {s.competitions.length > 0 && (
              <List header="Zawody">
                {s.competitions.map((c) => (
                  <CompetitionRow key={c.id} c={c} results={state.results} />
                ))}
              </List>
            )}
            {w.count > 0 && (
              <List header="Samopoczucie i regeneracja" footer={`Średnie z wpisów w tym tygodniu: ${w.count}.`}>
                {w.sleepHours != null && <Row icon="Moon" iconColor="var(--indigo)" title="Sen" value={`${formatNumber(w.sleepHours, 1)} h`} href="#/samopoczucie" />}
                {w.mood != null && <Row icon="HeartPulse" iconColor="var(--green)" title="Samopoczucie" value={`${formatNumber(w.mood, 1)}/5`} href="#/samopoczucie" />}
                {w.soreness != null && <Row icon="Activity" iconColor="var(--orange)" title="Ból mięśni" value={`${formatNumber(w.soreness, 1)}/5`} href="#/samopoczucie" />}
              </List>
            )}
            {s.list.length > 0 && (
              <List header="Treningi">
                {[...s.list].sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))).map((t) => (
                  <TrainingRow key={t.id} t={t} withDate />
                ))}
              </List>
            )}
          </>
        )}
      </div>
    </Page>
  );
}
