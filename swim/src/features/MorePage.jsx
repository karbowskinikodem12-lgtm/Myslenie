import { Page } from '../components/Page.jsx';
import { List, Row, Avatar } from '../components/ui.jsx';
import { useStore } from '../data/store.jsx';
import { currentSeason } from '../data/schema.js';

export function MorePage() {
  const { state } = useStore();
  const p = state.profile;
  const name = `${p.firstName} ${p.lastName}`.trim();
  return (
    <Page title="Więcej">
      <div className="stack stagger">
        <List style={{ '--i': 0 }}>
          <Row href="#/profil" iconNode={<Avatar photo={p.photo} name={name} size={48} />} title={<b>{name || 'Twój profil'}</b>} subtitle={`${p.club || 'Profil zawodnika'} · ${currentSeason(state).name}`} className="profile-row" />
        </List>
        <List header="Sport" style={{ '--i': 1 }}>
          <Row href="#/cele" icon="Target" iconColor="var(--green)" title="Moje cele" value={state.goals.filter((g) => g.status === 'active').length || ''} />
          <Row href="#/grafiki" icon="Repeat" iconColor="var(--indigo)" title="Stałe grafiki" />
          <Row href="#/wyniki" icon="Timer" iconColor="var(--pink)" title="Wyniki i rekordy" />
          <Row href="#/rekordy" icon="Zap" iconColor="var(--orange)" title="Historia rekordów" />
          <Row href="#/statystyki" icon="ChartColumn" iconColor="var(--indigo)" title="Statystyki i analiza" />
          <Row href="#/tydzien" icon="ListChecks" iconColor="var(--blue)" title="Podsumowanie tygodnia" />
          <Row href="#/sezon" icon="Trophy" iconColor="var(--gold)" title="Podsumowanie sezonu" />
          <Row href="#/frekwencja" icon="ChartPie" iconColor="var(--teal)" title="Frekwencja i regularność" />
          <Row href="#/samopoczucie" icon="HeartPulse" iconColor="var(--cat-recovery)" title="Samopoczucie i regeneracja" />
          <Row href="#/kariera" icon="Flag" iconColor="var(--orange)" title="Historia kariery" />
        </List>
        <List header="Aplikacja" style={{ '--i': 2 }}>
          <Row href="#/profil" icon="CircleUser" iconColor="var(--blue)" title="Profil i sezony" />
          <Row href="#/przypomnienia" icon="Bell" iconColor="var(--red)" title="Przypomnienia" />
          <Row href="#/ustawienia" icon="Settings" iconColor="var(--gray)" title="Ustawienia, motyw i kopie" />
        </List>
      </div>
    </Page>
  );
}
