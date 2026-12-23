import { useMemo } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Page } from '../../components/Page.jsx';
import { Card, CardHead, EmptyState, IconButton, List, Row, Segmented, Pill, StatTile, Medal } from '../../components/ui.jsx';
import { LineChart } from '../../components/Charts.jsx';
import { useRoute, setQuery } from '../../router.jsx';
import { allEvents, currentSeason } from '../../data/schema.js';
import { eventName, roundLabel } from '../../data/constants.js';
import { annotatePB, bestOf, resultsFor } from '../../lib/stats.js';
import { formatDate, isBetween, parseDate, plural, toISODate } from '../../lib/dates.js';
import { formatSwimTime, formatDelta } from '../../lib/time.js';

export function EventDetail({ eventId }) {
  const { state } = useStore();
  const ui = useUI();
  const { query } = useRoute();
  const pool = Number(query.pool) || state.profile.mainPool || 50;
  const ev = allEvents(state).find((e) => e.id === eventId);
  const back = { href: `#/wyniki?pool=${pool}`, label: 'Wyniki' };
  const list = resultsFor(state.results, eventId, pool);
  const ann = useMemo(() => annotatePB(state.results), [state.results]);
  const season = currentSeason(state);

  if (!ev)
    return (
      <Page title="Konkurencja" back={back}>
        <Card>
          <EmptyState icon="SearchX" title="Nie znaleziono konkurencji" />
        </Card>
      </Page>
    );

  const pbList = list.filter((r) => ann.get(r.id)?.isPB);
  const pb = pbList.at(-1);
  const seasonList = list.filter((r) => isBetween(r.date, season.startDate, season.endDate));
  const sb = bestOf(seasonList);
  const goal = state.goals.find((g) => g.metric === 'time' && g.eventId === eventId && Number(g.pool || 50) === pool && g.status === 'active');
  const compName = (r) => state.competitions.find((c) => c.id === r.competitionId)?.name || r.competitionName || 'Sprawdzian';
  const seasonFirst = seasonList.find((r) => r.countsForPB !== false);

  return (
    <Page title={eventName(ev)} eyebrow={`Basen ${pool} m`} back={back} actions={<IconButton icon="Plus" variant="solid" label="Dodaj wynik" onClick={() => ui.openEditor('result', { defaults: { eventId, pool } })} />}>
      <div className="stack stagger">
        <Segmented value={pool} onChange={(p) => setQuery({ pool: p })} options={[{ value: 25, label: '25 m' }, { value: 50, label: '50 m' }]} size="lg" style={{ '--i': 0 }} />
        <div className="grid-auto tiles-sm" style={{ '--i': 1 }}>
          <StatTile icon="Zap" color="var(--pink)" label="Rekord życiowy" value={pb ? formatSwimTime(pb.timeMs) : '—'} sub={pb ? formatDate(pb.date, 'medium') : 'brak'} />
          <StatTile icon="Calendar" color="var(--blue)" label="Najlepszy w sezonie" value={sb ? formatSwimTime(sb.timeMs) : '—'} sub={season.name} />
          <StatTile icon="TrendingDown" color="var(--green)" label="Postęp w sezonie" value={sb && seasonFirst && seasonList.length > 1 ? formatDelta(sb.timeMs - seasonFirst.timeMs) : '—'} sub="od pierwszego startu" />
          <StatTile icon="Hash" color="var(--gray)" label="Liczba wyników" value={list.length} sub={`${pbList.length} ${plural(pbList.length, ['rekord', 'rekordy', 'rekordów'])}`} />
        </div>

        <Card style={{ '--i': 2 }}>
          <CardHead icon="ChartLine" color="var(--pink)" title="Wykres wyników" right={goal && <Pill color="var(--green)" className="" icon="Target">cel {formatSwimTime(goal.targetMs)}</Pill>} />
          {list.length > 1 ? (
            <>
              <LineChart
                invert
                color="var(--pink)"
                height={220}
                points={list.map((r) => ({ id: r.id, t: parseDate(r.date).getTime(), y: r.timeMs, label: `${formatDate(r.date, 'medium')} · ${compName(r)}`, marker: ann.get(r.id)?.isPB }))}
                format={(v) => formatSwimTime(v)}
                target={goal?.targetMs}
                targetLabel={goal ? `Cel ${formatSwimTime(goal.targetMs)}` : undefined}
                formatX={(t) => formatDate(toISODate(new Date(t)), 'medium')}
                ariaLabel="Wykres wyników w czasie"
              />
              <div className="legend" style={{ marginTop: 8 }}>
                <span>
                  <i className="dot" style={{ '--c': 'var(--pink)' }} /> rekord życiowy
                </span>
                <span>wyżej = szybciej</span>
              </div>
            </>
          ) : (
            <EmptyState compact icon="ChartLine" color="var(--pink)" title={list.length ? 'Potrzebne są co najmniej 2 wyniki' : 'Brak wyników'} text="Wykres pojawi się automatycznie po dodaniu kolejnych startów." action="Dodaj wynik" onAction={() => ui.openEditor('result', { defaults: { eventId, pool } })} />
          )}
        </Card>

        {pbList.length > 0 && (
          <List header="Historia rekordów życiowych">
            {[...pbList].reverse().map((r) => {
              const a = ann.get(r.id);
              return (
                <Row key={r.id} onClick={() => ui.openEditor('result', { item: r })} icon="Zap" iconColor="var(--pink)" title={formatSwimTime(r.timeMs)} subtitle={`${formatDate(r.date, 'medium')} · ${compName(r)}`}>
                  <span className="t-footnote" style={{ color: a.improvementMs ? 'var(--green)' : 'var(--label-2)', fontWeight: 600 }}>
                    {a.improvementMs ? `−${formatSwimTime(a.improvementMs)}` : 'pierwszy'}
                  </span>
                </Row>
              );
            })}
          </List>
        )}

        {list.length > 0 && (
          <List header="Wszystkie wyniki">
            {[...list].reverse().map((r, i, arr) => {
              const prev = arr[i + 1];
              return (
                <Row
                  key={r.id}
                  onClick={() => ui.openEditor('result', { item: r })}
                  iconNode={r.place ? <Medal place={r.place} /> : <span className="medal px">–</span>}
                  title={compName(r)}
                  subtitle={[formatDate(r.date, 'medium'), roundLabel(r.round), r.countsForPB === false ? 'nie liczy się do PB' : ''].filter(Boolean).join(' · ')}
                >
                  {ann.get(r.id)?.isPB && <Pill color="var(--pink)" icon="Zap">PB</Pill>}
                  <div style={{ textAlign: 'right' }}>
                    <div className="metric sm" style={{ fontSize: 18 }}>{formatSwimTime(r.timeMs)}</div>
                    {prev && <div className="t-caption" style={{ color: r.timeMs < prev.timeMs ? 'var(--green)' : 'var(--red)' }}>{formatDelta(r.timeMs - prev.timeMs)}</div>}
                  </div>
                </Row>
              );
            })}
          </List>
        )}
      </div>
    </Page>
  );
}
