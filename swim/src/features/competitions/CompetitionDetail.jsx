import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Page } from '../../components/Page.jsx';
import { Card, EmptyState, IconButton, List, Row, Button, Pill, Medal } from '../../components/ui.jsx';
import { Countdown } from '../../components/Countdown.jsx';
import { annotatePB, competitionEnd, competitionStartDateTime, hasStartTime } from '../../lib/stats.js';
import { capitalize, formatDate, today } from '../../lib/dates.js';
import { formatSwimTime } from '../../lib/time.js';
import { roundLabel, COMPETITION_PRIORITY } from '../../data/constants.js';
import { useEventsCatalog, eventLabel } from '../shared.jsx';
import { PrepPanel } from './PrepPanel.jsx';

export function CompetitionDetail({ id }) {
  const { state } = useStore();
  const ui = useUI();
  const events = useEventsCatalog();
  const c = state.competitions.find((x) => x.id === id);
  const back = { href: '#/zawody', label: 'Zawody' };
  if (!c)
    return (
      <Page title="Zawody" back={back}>
        <Card>
          <EmptyState icon="SearchX" title="Nie znaleziono zawodów" />
        </Card>
      </Page>
    );

  const starts = state.results.filter((r) => r.competitionId === c.id).sort((a, b) => a.date.localeCompare(b.date) || (a.startTime || '').localeCompare(b.startTime || ''));
  const ann = annotatePB(state.results);
  const byDay = new Map();
  for (const s of starts) {
    if (!byDay.has(s.date)) byDay.set(s.date, []);
    byDay.get(s.date).push(s);
  }
  const upcoming = competitionEnd(c) >= today();
  const pbs = starts.filter((s) => ann.get(s.id)?.isPB).length;
  const medals = starts.filter((s) => Number(s.place) >= 1 && Number(s.place) <= 3).length;
  const dateLabel = c.endDate ? `${formatDate(c.startDate, 'short')} – ${formatDate(c.endDate, 'full')}` : formatDate(c.startDate, 'full');

  return (
    <Page
      title={c.name}
      eyebrow={dateLabel}
      back={back}
      actions={<IconButton icon="Pencil" label="Edytuj zawody" onClick={() => ui.openEditor('competition', { item: c })} />}
    >
      <div className="stack stagger">
        <div className="chips" style={{ '--i': 0 }}>
          <Pill color={COMPETITION_PRIORITY[c.priority]?.color} className="gold" icon={c.priority === 'main' ? 'Star' : undefined}>
            {COMPETITION_PRIORITY[c.priority]?.label}
          </Pill>
          {c.poolLength && <Pill color="var(--cat-swim)">Basen {c.poolLength} m</Pill>}
          {c.city && <Pill color="var(--gray)" icon="MapPin">{c.city}</Pill>}
        </div>

        {upcoming && (
          <div className={`card pad-lg hero ${c.priority === 'main' ? 'gold' : ''}`} style={{ '--i': 1 }}>
            <div className="t-upper" style={{ position: 'relative', zIndex: 1, marginBottom: 10, opacity: 0.9 }}>
              Do startu
            </div>
            <div style={{ position: 'relative', zIndex: 1 }}>
              <Countdown target={competitionStartDateTime(c, state.results)} daysOnly={!hasStartTime(c, state.results)} />
            </div>
          </div>
        )}

        <List style={{ '--i': 2 }}>
          {c.venue && <Row icon="Building2" iconColor="var(--indigo)" title="Obiekt" value={c.venue} />}
          {c.city && <Row icon="MapPin" iconColor="var(--red)" title="Miasto" value={c.city} />}
          <Row icon="Calendar" iconColor="var(--blue)" title="Termin" value={dateLabel} />
          {c.startTime && <Row icon="Clock" iconColor="var(--orange)" title="Start bloku" value={c.startTime} />}
          {!upcoming && <Row icon="Award" iconColor="var(--gold)" title="Podium / rekordy" value={`${medals} / ${pbs}`} />}
        </List>
        {c.notes && (
          <Card>
            <div className="t-upper muted" style={{ marginBottom: 6 }}>
              Notatki
            </div>
            <p style={{ whiteSpace: 'pre-wrap' }}>{c.notes}</p>
          </Card>
        )}

        <div className="row between" style={{ margin: '10px 4px 0' }}>
          <h2 className="t-title2">Starty i wyniki</h2>
          <Button size="sm" icon="Plus" onClick={() => ui.openEditor('result', { defaults: { competitionId: c.id, pool: c.poolLength, date: c.startDate } })}>
            Start
          </Button>
        </div>
        {starts.length === 0 ? (
          <Card>
            <EmptyState compact icon="Timer" title="Brak startów" text="Dodaj konkurencje, w których startujesz, z godzinami. Wyniki dopiszesz po wyścigu." action="Dodaj start" onAction={() => ui.openEditor('result', { defaults: { competitionId: c.id, pool: c.poolLength, date: c.startDate } })} />
          </Card>
        ) : (
          [...byDay.entries()].map(([day, list]) => (
            <List key={day} header={capitalize(formatDate(day, 'long'))}>
              {list.map((s) => {
                const a = ann.get(s.id);
                return (
                  <Row
                    key={s.id}
                    onClick={() => ui.openEditor('result', { item: s })}
                    iconNode={s.place ? <Medal place={s.place} /> : <span className="medal px">–</span>}
                    title={eventLabel(events, s.eventId)}
                    subtitle={[s.startTime, roundLabel(s.round), s.place ? `${s.place}. miejsce` : '', s.reaction ? `reakcja ${s.reaction}` : '', s.notes].filter(Boolean).join(' · ')}
                  >
                    {a?.isPB && <Pill color="var(--pink)" icon="Zap">PB</Pill>}
                    {s.dq && <Pill color="var(--red)">DSQ</Pill>}
                    <span className="metric sm" style={{ fontSize: 19, color: s.timeMs ? 'var(--label)' : 'var(--label-3)' }}>
                      {s.timeMs ? formatSwimTime(s.timeMs) : 'wpisz czas'}
                    </span>
                  </Row>
                );
              })}
            </List>
          ))
        )}
        {upcoming && <PrepPanel comp={c} />}
      </div>
    </Page>
  );
}
