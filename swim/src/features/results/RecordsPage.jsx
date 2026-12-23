import { useMemo } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Page } from '../../components/Page.jsx';
import { Card, EmptyState, List, Row, Segmented } from '../../components/ui.jsx';
import { SelectField } from '../../components/Form.jsx';
import { setQuery, useRoute } from '../../router.jsx';
import { recordHistory } from '../../lib/analysis.js';
import { formatDate, plural } from '../../lib/dates.js';
import { formatSwimTime } from '../../lib/time.js';
import { eventLabel, useEventsCatalog } from '../shared.jsx';

/** Every personal record ever set, across all events. */
export function RecordsPage() {
  const { state } = useStore();
  const ui = useUI();
  const { query } = useRoute();
  const events = useEventsCatalog();
  const pool = ['25', '50'].includes(query.pool) ? query.pool : 'all';
  const all = useMemo(() => recordHistory(state.results), [state.results]);
  const used = events.filter((e) => all.some((x) => x.r.eventId === e.id));
  const list = all.filter((x) => (pool === 'all' || String(x.r.pool) === pool) && (!query.event || x.r.eventId === query.event));
  const years = Map.groupBy ? [...Map.groupBy(list, (x) => x.r.date.slice(0, 4))] : [...list.reduce((m, x) => m.set(x.r.date.slice(0, 4), [...(m.get(x.r.date.slice(0, 4)) || []), x]), new Map())];
  const where = (r) => state.competitions.find((c) => c.id === r.competitionId)?.name || r.competitionName || 'Sprawdzian';

  return (
    <Page title="Historia rekordów" back={{ href: '#/wyniki', label: 'Wyniki' }}>
      <div className="stack">
        <Segmented
          size="lg"
          value={pool}
          onChange={(p) => setQuery({ pool: p === 'all' ? '' : p })}
          options={[
            { value: 'all', label: 'Oba baseny' },
            { value: '25', label: '25 m' },
            { value: '50', label: '50 m' },
          ]}
        />
        {used.length > 1 && (
          <div className="list">
            <SelectField label="Konkurencja" value={query.event ?? ''} onChange={(e) => setQuery({ event: e.target.value })} options={[{ value: '', label: 'Wszystkie' }, ...used.map((e) => ({ value: e.id, label: eventLabel(events, e.id) }))]} />
          </div>
        )}
        {list.length === 0 ? (
          <Card>
            <EmptyState icon="Zap" color="var(--pink)" title="Brak rekordów" text="Rekordy wyliczą się same z wyników zawodów i sprawdzianów." action={all.length ? null : 'Dodaj wynik'} onAction={() => ui.openEditor('result')} />
          </Card>
        ) : (
          years.map(([year, items]) => (
            <List key={year} header={`${year} · ${items.length} ${plural(items.length, ['rekord', 'rekordy', 'rekordów'])}`}>
              {items.map(({ r, improvementMs, prevBestMs }) => (
                <Row key={r.id} icon="Zap" iconColor="var(--pink)" title={`${eventLabel(events, r.eventId)} · ${r.pool} m`} subtitle={`${formatDate(r.date, 'short')} · ${where(r)}`} href={`#/wyniki/${r.eventId}?pool=${r.pool}`}>
                  <div style={{ textAlign: 'right' }}>
                    <div className="metric sm" style={{ fontSize: 18 }}>{formatSwimTime(r.timeMs)}</div>
                    <div className="t-caption" style={{ color: improvementMs ? 'var(--green-text)' : 'var(--label-2)' }}>{improvementMs ? `−${formatSwimTime(improvementMs)} (z ${formatSwimTime(prevBestMs)})` : 'pierwszy wynik'}</div>
                  </div>
                </Row>
              ))}
            </List>
          ))
        )}
      </div>
    </Page>
  );
}
