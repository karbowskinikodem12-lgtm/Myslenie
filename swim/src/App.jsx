import { useEffect } from 'react';
import { StoreProvider, useStore } from './data/store.jsx';
import { UIProvider, useUI } from './app/UIContext.jsx';
import { useTheme } from './app/theme.js';
import { useRoute } from './router.jsx';
import { Icon } from './components/Icon.jsx';
import { Avatar } from './components/ui.jsx';
import { currentSeason } from './data/schema.js';

import { Dashboard } from './features/dashboard/Dashboard.jsx';
import { CalendarPage } from './features/calendar/CalendarPage.jsx';
import { EventEditor } from './features/calendar/EventEditor.jsx';
import { TrainingsPage } from './features/training/TrainingsPage.jsx';
import { TrainingDetail } from './features/training/TrainingDetail.jsx';
import { TrainingEditor } from './features/training/TrainingEditor.jsx';
import { StatusEditor } from './features/training/StatusEditor.jsx';
import { AttendancePage } from './features/attendance/AttendancePage.jsx';
import { CompetitionsPage } from './features/competitions/CompetitionsPage.jsx';
import { CompetitionDetail } from './features/competitions/CompetitionDetail.jsx';
import { CompetitionEditor } from './features/competitions/CompetitionEditor.jsx';
import { ResultEditor } from './features/competitions/ResultEditor.jsx';
import { ResultsPage } from './features/results/ResultsPage.jsx';
import { EventDetail } from './features/results/EventDetail.jsx';
import { CustomEventEditor } from './features/results/CustomEventEditor.jsx';
import { GoalsPage } from './features/goals/GoalsPage.jsx';
import { GoalEditor } from './features/goals/GoalEditor.jsx';
import { StatsPage } from './features/stats/StatsPage.jsx';
import { CareerPage } from './features/career/CareerPage.jsx';
import { TimelineEditor } from './features/career/TimelineEditor.jsx';
import { ProfilePage } from './features/profile/ProfilePage.jsx';
import { ProfileEditor } from './features/profile/ProfileEditor.jsx';
import { SeasonEditor } from './features/profile/SeasonEditor.jsx';
import { SettingsPage } from './features/profile/SettingsPage.jsx';
import { MorePage } from './features/MorePage.jsx';

const EDITORS = {
  training: TrainingEditor,
  status: StatusEditor,
  event: EventEditor,
  competition: CompetitionEditor,
  result: ResultEditor,
  customEvent: CustomEventEditor,
  goal: GoalEditor,
  timeline: TimelineEditor,
  profile: ProfileEditor,
  season: SeasonEditor,
};

const NAV = [
  { group: 'Przegląd', items: [
    { href: '#/', id: '', label: 'Pulpit', icon: 'LayoutGrid', color: 'var(--blue)' },
    { href: '#/kalendarz', id: 'kalendarz', label: 'Kalendarz', icon: 'Calendar', color: 'var(--red)' },
  ] },
  { group: 'Trening', items: [
    { href: '#/treningi', id: 'treningi', label: 'Plan i dziennik', icon: 'Waves', color: 'var(--cat-swim)' },
    { href: '#/frekwencja', id: 'frekwencja', label: 'Frekwencja', icon: 'ChartPie', color: 'var(--teal)' },
    { href: '#/cele', id: 'cele', label: 'Moje cele', icon: 'Target', color: 'var(--green)' },
  ] },
  { group: 'Start', items: [
    { href: '#/zawody', id: 'zawody', label: 'Zawody', icon: 'Medal', color: 'var(--gold)' },
    { href: '#/wyniki', id: 'wyniki', label: 'Wyniki i rekordy', icon: 'Timer', color: 'var(--pink)' },
    { href: '#/statystyki', id: 'statystyki', label: 'Statystyki', icon: 'ChartColumn', color: 'var(--indigo)' },
    { href: '#/kariera', id: 'kariera', label: 'Historia kariery', icon: 'Flag', color: 'var(--orange)' },
  ] },
  { group: 'Konto', items: [{ href: '#/ustawienia', id: 'ustawienia', label: 'Ustawienia', icon: 'Settings', color: 'var(--gray)' }] },
];

const TABS = [
  { href: '#/', ids: [''], label: 'Pulpit', icon: 'LayoutGrid' },
  { href: '#/kalendarz', ids: ['kalendarz'], label: 'Kalendarz', icon: 'Calendar' },
  { href: '#/treningi', ids: ['treningi', 'frekwencja'], label: 'Treningi', icon: 'Waves' },
  { href: '#/zawody', ids: ['zawody', 'wyniki'], label: 'Zawody', icon: 'Medal' },
  { href: '#/wiecej', ids: ['wiecej', 'cele', 'statystyki', 'kariera', 'profil', 'ustawienia'], label: 'Więcej', icon: 'Ellipsis' },
];

function Screen({ route }) {
  const [a, b] = route.segments;
  switch (a) {
    case undefined:
      return <Dashboard />;
    case 'kalendarz':
      return <CalendarPage />;
    case 'treningi':
      return b ? <TrainingDetail id={b} /> : <TrainingsPage />;
    case 'frekwencja':
      return <AttendancePage />;
    case 'zawody':
      return b ? <CompetitionDetail id={b} /> : <CompetitionsPage />;
    case 'wyniki':
      return b ? <EventDetail eventId={b} /> : <ResultsPage />;
    case 'cele':
      return <GoalsPage />;
    case 'statystyki':
      return <StatsPage />;
    case 'kariera':
      return <CareerPage />;
    case 'profil':
      return <ProfilePage />;
    case 'ustawienia':
      return <SettingsPage />;
    case 'wiecej':
      return <MorePage />;
    default:
      return <Dashboard />;
  }
}

function Shell() {
  const { state, ready, saveError } = useStore();
  const ui = useUI();
  const route = useRoute();
  useTheme(state.settings.theme);
  const top = route.segments[0] ?? '';

  useEffect(() => {
    if (ready && !state.settings.onboarded && !state.profile.firstName && !state.trainings.length) ui.openEditor('profile', { welcome: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => {
    if (saveError) ui.toast(saveError, { error: true });
  }, [saveError, ui]);

  if (!ready) return <div className="boot" />;
  const p = state.profile;
  const name = `${p.firstName} ${p.lastName}`.trim();

  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Nawigacja">
        <div className="brand">
          <span className="brand-mark">
            <Icon name="Waves" size={19} stroke={2.4} />
          </span>
          <div>
            <b>Swim Elite</b>
            <small>PRO</small>
          </div>
        </div>
        {NAV.map((g) => (
          <div key={g.group} className="side-group">
            <h6>{g.group}</h6>
            {g.items.map((it) => (
              <a key={it.id} href={it.href} className={`side-link ${top === it.id ? 'active' : ''}`} aria-current={top === it.id ? 'page' : undefined}>
                <span className="ico" style={{ background: it.color }}>
                  <Icon name={it.icon} size={16} stroke={2.3} />
                </span>
                {it.label}
              </a>
            ))}
          </div>
        ))}
        <a href="#/profil" className="side-profile">
          <Avatar photo={p.photo} name={name} size={36} />
          <div style={{ minWidth: 0 }}>
            <div className="t-subhead" style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name || 'Profil'}</div>
            <div className="t-caption muted">{currentSeason(state).name}</div>
          </div>
        </a>
      </nav>

      <main className="main" key={route.path}>
        <Screen route={route} />
      </main>

      <nav className="tabbar" aria-label="Główna nawigacja">
        {TABS.map((t) => {
          const active = t.ids.includes(top);
          return (
            <a key={t.href} href={t.href} className={active ? 'active' : ''} aria-current={active ? 'page' : undefined}>
              <Icon name={t.icon} size={24} stroke={active ? 2.4 : 2} />
              {t.label}
            </a>
          );
        })}
      </nav>
    </div>
  );
}

export default function App({ adapter }) {
  return (
    <StoreProvider adapter={adapter}>
      <UIProvider editors={EDITORS}>
        <Shell />
      </UIProvider>
    </StoreProvider>
  );
}
