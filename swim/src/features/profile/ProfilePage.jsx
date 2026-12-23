import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Page } from '../../components/Page.jsx';
import { Avatar, Button, Card, List, Row, Pill } from '../../components/ui.jsx';
import { allEvents, currentSeason } from '../../data/schema.js';
import { eventName, STROKES } from '../../data/constants.js';
import { ageFrom, formatDate, plural } from '../../lib/dates.js';
import { personalBests, resultKey, totals } from '../../lib/stats.js';
import { formatSwimTime, formatDistance } from '../../lib/time.js';

export function ProfilePage() {
  const { state } = useStore();
  const ui = useUI();
  const p = state.profile;
  const name = `${p.firstName} ${p.lastName}`.trim();
  const age = ageFrom(p.birthDate);
  const season = currentSeason(state);
  const ev = allEvents(state).find((e) => e.id === p.mainEventId);
  const pb = personalBests(state.results).get(resultKey(p.mainEventId, p.mainPool || 50));
  const career = totals(state.trainings);

  return (
    <Page title="Profil" actions={<Button size="sm" variant="gray" onClick={() => ui.openEditor('profile')}>Edytuj</Button>}>
      <div className="stack stagger">
        <Card className="pad-lg profile-card" style={{ '--i': 0 }}>
          <Avatar photo={p.photo} name={name} size={92} />
          <div className="t-title1" style={{ marginTop: 12 }}>{name || 'Zawodnik'}</div>
          <div className="t-subhead muted">
            {[age != null ? `${age} ${plural(age, ['rok', 'lata', 'lat'])}` : null, p.club].filter(Boolean).join(' · ') || 'Uzupełnij profil'}
          </div>
          <div className="chips" style={{ justifyContent: 'center', marginTop: 12 }}>
            {ev && <Pill color="var(--pink)" icon="Star">{eventName(ev)}</Pill>}
            <Pill color="var(--cat-swim)">{STROKES.find((s) => s.id === p.mainStroke)?.label}</Pill>
            <Pill color="var(--indigo)">{season.name}</Pill>
          </div>
        </Card>

        <List header="Dane zawodnika" style={{ '--i': 1 }}>
          <Row icon="User" iconColor="var(--blue)" title="Imię i nazwisko" value={name || '—'} onClick={() => ui.openEditor('profile')} />
          <Row icon="Cake" iconColor="var(--pink)" title="Data urodzenia" value={p.birthDate ? formatDate(p.birthDate, 'medium') : '—'} onClick={() => ui.openEditor('profile')} />
          <Row icon="Shield" iconColor="var(--indigo)" title="Klub" value={p.club || '—'} onClick={() => ui.openEditor('profile')} />
          <Row icon="Whistle" iconColor="var(--orange)" title="Trener" value={p.coach || '—'} onClick={() => ui.openEditor('profile')} />
          <Row icon="Star" iconColor="var(--pink)" title="Główna konkurencja" value={ev ? `${eventName(ev)} (${p.mainPool || 50} m)` : '—'} onClick={() => ui.openEditor('profile')} />
          <Row icon="Waves" iconColor="var(--cat-swim)" title="Główny styl" value={STROKES.find((s) => s.id === p.mainStroke)?.label} onClick={() => ui.openEditor('profile')} />
        </List>

        <List header="Sezony" footer="Aktualny sezon wyznacza zakres statystyk na pulpicie i frekwencji." style={{ '--i': 2 }}>
          {[...state.seasons]
            .sort((a, b) => b.startDate.localeCompare(a.startDate))
            .map((s) => (
              <Row
                key={s.id}
                icon={s.status === 'completed' ? 'Flag' : 'CalendarRange'}
                iconColor={s.status === 'completed' ? 'var(--gray)' : 'var(--indigo)'}
                title={s.name}
                subtitle={`${formatDate(s.startDate, 'medium')} – ${formatDate(s.endDate, 'medium')}`}
                onClick={() => ui.openEditor('season', { item: s })}
              >
                {s.id === p.currentSeasonId && <Pill color="var(--green)">aktualny</Pill>}
                {s.status === 'completed' && <Pill color="var(--gray)">zakończony</Pill>}
              </Row>
            ))}
          <Row className="accent" icon="Plus" iconColor="var(--blue)" title="Dodaj sezon" onClick={() => ui.openEditor('season')} chevron={false} />
        </List>

        <List>
          <Row icon="Trophy" iconColor="var(--gold)" title="Podsumowanie sezonu" href={`#/sezon/${season.id}`} />
        </List>

        <List header="Kariera w liczbach" style={{ '--i': 3 }}>
          <Row icon="Zap" iconColor="var(--pink)" title={`Rekord – ${ev ? eventName(ev) : 'główna konkurencja'}`} value={pb ? formatSwimTime(pb.timeMs) : '—'} href={`#/wyniki/${p.mainEventId}?pool=${p.mainPool || 50}`} />
          <Row icon="Waves" iconColor="var(--cat-swim)" title="Łącznie przepłynięte" value={formatDistance(career.distance, { forceKm: true })} />
          <Row icon="ListChecks" iconColor="var(--blue)" title="Wykonane treningi" value={career.sessions} />
          <Row icon="Medal" iconColor="var(--gold)" title="Zawody" value={state.competitions.length} href="#/zawody" />
          <Row icon="Flag" iconColor="var(--indigo)" title="Historia kariery" href="#/kariera" />
        </List>
        <List style={{ '--i': 4 }}>
          <Row icon="Settings" iconColor="var(--gray)" title="Ustawienia" href="#/ustawienia" />
        </List>
      </div>
    </Page>
  );
}
