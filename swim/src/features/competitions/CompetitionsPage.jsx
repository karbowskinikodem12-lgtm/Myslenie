import { useMemo, useState } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Page } from '../../components/Page.jsx';
import { Card, Chip, EmptyState, IconButton, List, StatTile, Pill } from '../../components/ui.jsx';
import { Icon } from '../../components/Icon.jsx';
import { Countdown } from '../../components/Countdown.jsx';
import { annotatePB, competitionStartDateTime, hasStartTime, pastCompetitions, upcomingCompetitions } from '../../lib/stats.js';
import { currentSeason } from '../../data/schema.js';
import { formatDate, isBetween } from '../../lib/dates.js';
import { CompetitionRow, priorityLabel } from '../shared.jsx';

export function CompetitionsPage() {
  const { state } = useStore();
  const ui = useUI();
  const [filter, setFilter] = useState('season');
  const season = currentSeason(state);
  const upcoming = upcomingCompetitions(state.competitions);
  const next = upcoming[0];
  const mainUpcoming = upcoming.find((c) => c.priority === 'main');
  const past = pastCompetitions(state.competitions).filter((c) => filter === 'all' || (filter === 'season' ? isBetween(c.startDate, season.startDate, season.endDate) : c.priority !== 'normal'));

  const seasonStats = useMemo(() => {
    const inSeason = state.competitions.filter((c) => isBetween(c.startDate, season.startDate, season.endDate));
    const ids = new Set(inSeason.map((c) => c.id));
    const res = state.results.filter((r) => ids.has(r.competitionId) && r.timeMs && !r.dq);
    const ann = annotatePB(state.results);
    return {
      count: inSeason.length,
      starts: res.length,
      podium: res.filter((r) => Number(r.place) >= 1 && Number(r.place) <= 3).length,
      pbs: res.filter((r) => ann.get(r.id)?.isPB).length,
    };
  }, [state, season]);

  return (
    <Page title="Zawody" actions={<IconButton icon="Plus" variant="solid" label="Dodaj zawody" onClick={() => ui.openEditor('competition')} />}>
      <div className="stack stagger">
        {next ? (
          <a href={`#/zawody/${next.id}`} className={`card pad-lg hero ${next.priority === 'main' ? 'gold' : ''}`} style={{ '--i': 0 }}>
            <div className="row" style={{ marginBottom: 4, position: 'relative', zIndex: 1 }}>
              <span className="t-upper" style={{ opacity: 0.9 }}>
                Najbliższe zawody
              </span>
              {next.priority !== 'normal' && (
                <Pill solid color="rgba(255,255,255,.25)" icon="Star">
                  {priorityLabel(next.priority)}
                </Pill>
              )}
            </div>
            <div className="t-title1" style={{ position: 'relative', zIndex: 1 }}>{next.name}</div>
            <div className="t-subhead" style={{ opacity: 0.9, marginBottom: 16, position: 'relative', zIndex: 1 }}>
              {[formatDate(next.startDate, 'full'), next.city, next.venue, next.poolLength ? `basen ${next.poolLength} m` : ''].filter(Boolean).join(' · ')}
            </div>
            <div style={{ position: 'relative', zIndex: 1 }}>
              <Countdown target={competitionStartDateTime(next, state.results)} daysOnly={!hasStartTime(next, state.results)} />
            </div>
          </a>
        ) : (
          <Card style={{ '--i': 0 }}>
            <EmptyState icon="Medal" color="var(--cat-competition)" title="Brak zaplanowanych zawodów" text="Dodaj najbliższe zawody, aby widzieć odliczanie, godziny startów i wyniki." action="Dodaj zawody" onAction={() => ui.openEditor('competition')} />
          </Card>
        )}

        {mainUpcoming && mainUpcoming.id !== next?.id && (
          <a href={`#/zawody/${mainUpcoming.id}`} className="card main-comp" style={{ '--i': 1 }}>
            <div className="row">
              <span className="icon-chip lg" style={{ background: 'linear-gradient(145deg,#ffd34d,#e09a00)' }}>
                <Icon name="Trophy" size={22} />
              </span>
              <div className="grow">
                <div className="t-upper muted">Najważniejsze zawody sezonu</div>
                <div className="t-headline">{mainUpcoming.name}</div>
                <div className="t-footnote muted">{formatDate(mainUpcoming.startDate, 'full')}</div>
              </div>
            </div>
            <div style={{ marginTop: 12 }}>
              <Countdown plain target={competitionStartDateTime(mainUpcoming, state.results)} daysOnly={!hasStartTime(mainUpcoming, state.results)} />
            </div>
          </a>
        )}

        <div className="grid-auto tiles-sm" style={{ '--i': 2 }}>
          <StatTile icon="Medal" color="var(--cat-competition)" label="Zawody w sezonie" value={seasonStats.count} />
          <StatTile icon="Timer" color="var(--blue)" label="Starty z wynikiem" value={seasonStats.starts} />
          <StatTile icon="Award" color="var(--orange)" label="Podium" value={seasonStats.podium} />
          <StatTile icon="Zap" color="var(--pink)" label="Rekordy życiowe" value={seasonStats.pbs} />
        </div>

        {upcoming.length > 0 && (
          <List header={`Nadchodzące · ${upcoming.length}`} style={{ '--i': 3 }}>
            {upcoming.map((c) => (
              <CompetitionRow key={c.id} c={c} results={state.results} />
            ))}
          </List>
        )}

        <div style={{ '--i': 4 }}>
          <div className="row between" style={{ margin: '14px 4px 10px' }}>
            <h2 className="t-title2">Historia</h2>
          </div>
          <div className="chips" style={{ marginBottom: 10 }}>
            <Chip on={filter === 'season'} onClick={() => setFilter('season')}>
              {season.name}
            </Chip>
            <Chip on={filter === 'important'} onClick={() => setFilter('important')}>
              Ważne
            </Chip>
            <Chip on={filter === 'all'} onClick={() => setFilter('all')}>
              Wszystkie
            </Chip>
          </div>
          {past.length ? (
            <List>
              {past.map((c) => (
                <CompetitionRow key={c.id} c={c} results={state.results} />
              ))}
            </List>
          ) : (
            <Card>
              <EmptyState compact icon="History" title="Brak zawodów w historii" text="Zakończone zawody pojawią się tutaj razem z wynikami." />
            </Card>
          )}
        </div>
      </div>
    </Page>
  );
}
