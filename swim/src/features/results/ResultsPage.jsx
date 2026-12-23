import { useMemo } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Page } from '../../components/Page.jsx';
import { Card, CardHead, EmptyState, IconButton, List, Row, Segmented, Pill, Button } from '../../components/ui.jsx';
import { LineChart } from '../../components/Charts.jsx';
import { navigate, useRoute, setQuery } from '../../router.jsx';
import { allEvents, currentSeason } from '../../data/schema.js';
import { eventName, STROKES } from '../../data/constants.js';
import { annotatePB, bestOf, personalBests, resultKey, resultsFor } from '../../lib/stats.js';
import { formatDate, isBetween, parseDate, plural, toISODate } from '../../lib/dates.js';
import { formatSwimTime, formatDelta } from '../../lib/time.js';

export function ResultsPage() {
  const { state } = useStore();
  const ui = useUI();
  const { query } = useRoute();
  const pool = Number(query.pool) || state.profile.mainPool || 50;
  const events = allEvents(state);
  const season = currentSeason(state);
  const pbs = useMemo(() => personalBests(state.results), [state.results]);
  const main = events.find((e) => e.id === state.profile.mainEventId) ?? events[0];
  const mainList = resultsFor(state.results, main.id, pool);
  const mainPB = pbs.get(resultKey(main.id, pool));
  const ann = useMemo(() => annotatePB(state.results), [state.results]);
  const totalResults = state.results.filter((r) => r.timeMs).length;

  const byStroke = STROKES.map((s) => ({ stroke: s, events: events.filter((e) => e.stroke === s.id) })).filter((g) => g.events.length);

  return (
    <Page title="Wyniki i rekordy" actions={<IconButton icon="Plus" variant="solid" label="Dodaj wynik" onClick={() => ui.openEditor('result', { defaults: { pool } })} />}>
      <div className="stack stagger">
        <Segmented size="lg" value={pool} onChange={(p) => setQuery({ pool: p })} options={[{ value: 25, label: 'Basen 25 m' }, { value: 50, label: 'Basen 50 m' }]} style={{ '--i': 0 }} />

        <a className="card pad-lg tappable" href={`#/wyniki/${main.id}?pool=${pool}`} style={{ '--i': 1 }}>
          <CardHead icon="Star" color="var(--pink)" title={`Główna konkurencja · ${eventName(main)}`} href />
          <div className="row" style={{ alignItems: 'flex-end', gap: 22, marginBottom: mainList.length > 1 ? 10 : 0 }}>
            <div>
              <div className="t-footnote muted">Rekord życiowy</div>
              <div className="metric lg" style={{ color: mainPB ? 'var(--pink)' : 'var(--label-3)' }}>{mainPB ? formatSwimTime(mainPB.timeMs) : '—'}</div>
              {mainPB && <div className="t-caption muted">{formatDate(mainPB.date, 'medium')}</div>}
            </div>
            <div>
              <div className="t-footnote muted">Ostatni wynik</div>
              <div className="metric sm">{mainList.length ? formatSwimTime(mainList.at(-1).timeMs) : '—'}</div>
              {mainList.length > 0 && mainPB && <div className="t-caption muted">{mainList.at(-1).id === mainPB.id ? 'to Twój rekord' : `${formatDelta(mainList.at(-1).timeMs - mainPB.timeMs)} do PB`}</div>}
            </div>
          </div>
          {mainList.length > 1 ? (
            <LineChart height={150} invert color="var(--pink)" points={mainList.map((r) => ({ id: r.id, t: parseDate(r.date).getTime(), y: r.timeMs, label: formatDate(r.date, 'medium'), marker: ann.get(r.id)?.isPB }))} format={(v) => formatSwimTime(v)} formatX={(t) => formatDate(toISODate(new Date(t)), 'monthShort')} />
          ) : (
            !mainList.length && <p className="t-footnote muted" style={{ marginTop: 8 }}>Dodaj wyniki z basenu {pool} m, aby zobaczyć wykres postępów.</p>
          )}
        </a>

        <List>
          {totalResults > 0 && <Row icon="Zap" iconColor="var(--pink)" title="Historia rekordów życiowych" subtitle="Wszystkie konkurencje, chronologicznie" href="#/rekordy" />}
          <Row icon="ListPlus" iconColor="var(--blue)" title="Import ze SwimRankings" subtitle="Wklej swój profil zamiast przepisywać czasy" onClick={() => ui.openEditor('importResults')} />
        </List>
        {totalResults === 0 && (
          <Card>
            <EmptyState icon="Timer" color="var(--pink)" title="Baza wyników jest pusta" text="Dodaj wyniki z zawodów i sprawdzianów. Rekordy życiowe wyliczą się automatycznie – osobno dla basenu 25 m i 50 m." action="Dodaj wynik" onAction={() => ui.openEditor('result', { defaults: { pool } })} />
          </Card>
        )}

        {byStroke.map(({ stroke, events: evs }) => (
          <List key={stroke.id} header={stroke.label}>
            {evs.map((e) => {
              const pb = pbs.get(resultKey(e.id, pool));
              const list = resultsFor(state.results, e.id, pool);
              const sb = bestOf(list.filter((r) => isBetween(r.date, season.startDate, season.endDate)));
              return (
                <Row
                  key={e.id}
                  href={`#/wyniki/${e.id}?pool=${pool}`}
                  title={
                    <span className="row" style={{ gap: 6 }}>
                      {eventName(e)}
                      {e.id === state.profile.mainEventId && <Pill color="var(--pink)">główna</Pill>}
                      {e.custom && <Pill color="var(--gray)">własna</Pill>}
                    </span>
                  }
                  subtitle={pb ? `PB ${formatDate(pb.date, 'medium')}${sb && sb.id !== pb.id ? ` · SB ${formatSwimTime(sb.timeMs)}` : sb ? ' · w tym sezonie' : ''} · ${list.length} ${plural(list.length, ['wynik', 'wyniki', 'wyników'])}` : 'brak wyników'}
                >
                  <span className="metric sm" style={{ fontSize: 19, color: pb ? 'var(--label)' : 'var(--label-3)' }}>
                    {pb ? formatSwimTime(pb.timeMs) : '—'}
                  </span>
                </Row>
              );
            })}
          </List>
        ))}

        <List header="Własne konkurencje" footer="Np. 800 m dowolnym, 1500 m dowolnym, 50 m grzbietowym, 100 m zmiennym (basen 25 m).">
          {state.customEvents.map((e) => (
            <Row key={e.id} title={eventName(e)} onClick={() => ui.openEditor('customEvent', { item: e })} />
          ))}
          <Row className="accent" title="Dodaj konkurencję" icon="Plus" iconColor="var(--blue)" onClick={() => ui.openEditor('customEvent')} chevron={false} />
        </List>
        <Button variant="plain" onClick={() => navigate('/statystyki')}>
          Analiza zmian wyników
        </Button>
      </div>
    </Page>
  );
}
