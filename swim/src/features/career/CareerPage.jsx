import { useMemo, useState } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Page } from '../../components/Page.jsx';
import { Card, Chip, EmptyState, IconButton, Pill } from '../../components/ui.jsx';
import { Icon } from '../../components/Icon.jsx';
import { TIMELINE_TYPES } from '../../data/constants.js';
import { buildTimeline } from '../../lib/stats.js';
import { formatDate } from '../../lib/dates.js';

export function CareerPage() {
  const { state } = useStore();
  const ui = useUI();
  const [type, setType] = useState('all');
  const all = useMemo(() => buildTimeline(state), [state]);
  const items = all.filter((i) => type === 'all' || i.type === type);
  const years = useMemo(() => {
    const m = new Map();
    for (const i of items) {
      const y = i.date.slice(0, 4);
      if (!m.has(y)) m.set(y, []);
      m.get(y).push(i);
    }
    return [...m.entries()];
  }, [items]);
  const counts = Object.fromEntries(TIMELINE_TYPES.map((t) => [t.id, all.filter((i) => i.type === t.id).length]));

  return (
    <Page title="Historia kariery" actions={<IconButton icon="Plus" variant="solid" label="Dodaj wydarzenie" onClick={() => ui.openEditor('timeline')} />}>
      <div className="stack stagger">
        <p className="t-subhead muted" style={{ '--i': 0, padding: '0 4px' }}>
          Oś czasu tworzy się automatycznie z ważnych zawodów, rekordów życiowych, osiągniętych celów, zakończonych sezonów i treningów oznaczonych jako ważne. Możesz też dodać własne wydarzenia.
        </p>
        <div className="chips scroll" style={{ '--i': 1 }}>
          <Chip on={type === 'all'} onClick={() => setType('all')}>
            Wszystko · {all.length}
          </Chip>
          {TIMELINE_TYPES.filter((t) => counts[t.id]).map((t) => (
            <Chip key={t.id} on={type === t.id} color={t.color} dot onClick={() => setType(t.id)}>
              {t.label} · {counts[t.id]}
            </Chip>
          ))}
        </div>
        {items.length === 0 ? (
          <Card>
            <EmptyState icon="Flag" color="var(--indigo)" title="Twoja historia dopiero się zaczyna" text="Dodaj wyniki, zawody i cele – najważniejsze momenty pojawią się tu automatycznie." action="Dodaj wydarzenie" onAction={() => ui.openEditor('timeline')} />
          </Card>
        ) : (
          years.map(([year, list]) => (
            <section key={year} className="tl-year">
              <h2 className="tl-year-title">{year}</h2>
              <ol className="timeline">
                {list.map((i) => {
                  const t = TIMELINE_TYPES.find((x) => x.id === i.type) ?? TIMELINE_TYPES.at(-1);
                  const open = () => (i.auto ? i.link && (location.hash = i.link) : ui.openEditor('timeline', { item: state.timeline.find((x) => x.id === i.id) }));
                  return (
                    <li key={i.id} className="tl-item" style={{ '--c': t.color }}>
                      <span className="tl-dot">
                        <Icon name={t.icon} size={15} stroke={2.4} />
                      </span>
                      <button type="button" className="card tl-card" onClick={open}>
                        <div className="row between" style={{ marginBottom: 2 }}>
                          <span className="t-caption" style={{ color: t.color, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.04em' }}>
                            {t.label}
                          </span>
                          <span className="t-caption muted">{formatDate(i.date, 'medium')}</span>
                        </div>
                        <div className="t-headline">{i.title}</div>
                        {i.description && <div className="t-footnote muted">{i.description}</div>}
                        {!i.auto && <Pill color="var(--gray)" className="tl-own">własne</Pill>}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))
        )}
      </div>
    </Page>
  );
}
