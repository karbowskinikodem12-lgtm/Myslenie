import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Page } from '../../components/Page.jsx';
import { Button, Card, EmptyState, IconButton, Pill } from '../../components/ui.jsx';
import { occurrence, scheduleStatus, upcomingOf, weeklyTotals, WEEKS_AHEAD } from '../../data/schedules.js';
import { formatDate, plural, today, WEEKDAY_SHORT } from '../../lib/dates.js';
import { formatDistance, formatDuration } from '../../lib/time.js';
import { CategoryIcon, trainingCategory, trainingTitle } from '../shared.jsx';
import { trainingsWord } from '../training/actions.js';
import { useScheduleActions } from './actions.js';

const STATUS = {
  active: { label: 'Aktywny', color: 'var(--green)' },
  upcoming: { label: 'Nadchodzący', color: 'var(--blue)' },
  paused: { label: 'Wstrzymany', color: 'var(--orange)' },
  ended: { label: 'Zakończony', color: 'var(--gray)' },
};

export const totalsLabel = (t) => [`${t.sessions} ${plural(t.sessions, ['zajęcia', 'zajęcia', 'zajęć'])}`, t.minutes > 0 && formatDuration(t.minutes), t.distance > 0 && formatDistance(t.distance, { forceKm: true })].filter(Boolean).join(' · ');

export function SchedulesPage() {
  const { state } = useStore();
  const ui = useUI();
  const order = { active: 0, upcoming: 1, paused: 2, ended: 3 };
  const list = [...state.schedules].sort((a, b) => order[scheduleStatus(a)] - order[scheduleStatus(b)] || a.startDate.localeCompare(b.startDate));
  const add = () => ui.openEditor('schedule');
  return (
    <Page title="Stałe grafiki" back={{ href: '#/treningi', label: 'Treningi' }} actions={<IconButton icon="Plus" variant="solid" label="Dodaj grafik" onClick={add} />}>
      <div className="stack">
        {list.length === 0 ? (
          <Card>
            <EmptyState icon="Repeat" title="Dodaj swój stały tydzień" text={`Wpisz raz dni i godziny zajęć. Treningi same pojawią się w planie i kalendarzu na ${WEEKS_AHEAD} tygodni do przodu.`} action="Nowy grafik" onAction={add} />
          </Card>
        ) : (
          list.map((s) => <ScheduleCard key={s.id} schedule={s} />)
        )}
      </div>
    </Page>
  );
}

function ScheduleCard({ schedule: s }) {
  const { state } = useStore();
  const ui = useUI();
  const { saveSchedule } = useScheduleActions();
  const status = scheduleStatus(s);
  const upcoming = upcomingOf(state.trainings, s.id).length;
  const breaks = (s.breaks ?? []).filter((b) => b.to >= today());
  return (
    <Card>
      <div className="row between" style={{ gap: 10 }}>
        <h2 className="t-headline">{s.name}</h2>
        <Pill color={STATUS[status].color}>{STATUS[status].label}</Pill>
      </div>
      <div className="t-footnote muted" style={{ marginTop: 2 }}>
        {s.endDate ? `${formatDate(s.startDate, 'medium')} – ${formatDate(s.endDate, 'medium')}` : `od ${formatDate(s.startDate, 'medium')}, bez daty końca`}
      </div>
      <div className="sched-week">
        {WEEKDAY_SHORT.map((w, d) => {
          const slots = s.slots.filter((x) => x.days.includes(d)).sort((a, b) => a.time.localeCompare(b.time));
          if (!slots.length) return null;
          return (
            <div key={w} className="sched-day">
              <b>{w}</b>
              <div>
                {slots.map((x) => {
                  const t = occurrence(s, x, s.startDate);
                  return (
                    <div key={x.id} className="sched-slot">
                      <CategoryIcon category={trainingCategory(t)} size={24} />
                      <span className="num">{x.time}</span>
                      <span className="grow">{trainingTitle(t)}</span>
                      <span className="muted num">{x.durationMin ? formatDuration(x.durationMin) : ''}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="t-footnote muted">
        W tygodniu: {totalsLabel(weeklyTotals(s))}
        {upcoming > 0 && `. W planie: ${trainingsWord(upcoming)}`}
        {breaks.map((b) => `. Przerwa ${formatDate(b.from, 'short')} – ${formatDate(b.to, 'short')}`).join('')}
      </div>
      <div className="row" style={{ gap: 8, marginTop: 14 }}>
        <Button size="sm" variant="tinted" icon="Pencil" onClick={() => ui.openEditor('schedule', { item: s })}>
          Edytuj
        </Button>
        {status !== 'ended' && (
          <Button
            size="sm"
            variant="gray"
            onClick={async () => {
              if (s.active && !(await ui.confirm({ title: 'Wstrzymać grafik?', message: 'Przyszłe treningi z tego grafiku znikną z planu. Po wznowieniu pojawią się ponownie.', confirmLabel: 'Wstrzymaj', destructive: false }))) return;
              saveSchedule(s, { ...s, active: !s.active }, s.active ? 'Wstrzymano grafik' : 'Wznowiono grafik');
            }}
          >
            {s.active ? 'Wstrzymaj' : 'Wznów'}
          </Button>
        )}
      </div>
    </Card>
  );
}
