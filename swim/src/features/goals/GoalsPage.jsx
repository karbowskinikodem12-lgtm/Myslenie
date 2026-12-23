import { useMemo, useState } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Page } from '../../components/Page.jsx';
import { Card, Chip, EmptyState, IconButton, Notice, Pill, ProgressBar } from '../../components/ui.jsx';
import { Donut } from '../../components/Charts.jsx';
import { Icon } from '../../components/Icon.jsx';
import { GOAL_STATUS, GOAL_TYPES } from '../../data/constants.js';
import { goalProgress, mainGoal } from '../../lib/stats.js';
import { diffDays, formatDate, today, plural } from '../../lib/dates.js';

export function deadlineLabel(g) {
  if (!g.deadline) return 'bez terminu';
  const n = diffDays(today(), g.deadline);
  if (g.status !== 'active') return formatDate(g.deadline, 'medium');
  if (n < 0) return `termin minął ${formatDate(g.deadline, 'short')}`;
  if (n === 0) return 'termin dziś';
  return `${n} ${plural(n, ['dzień', 'dni', 'dni'])} · ${formatDate(g.deadline, 'short')}`;
}

export function GoalsPage() {
  const { state, save } = useStore();
  const ui = useUI();
  const [type, setType] = useState('all');
  const [status, setStatus] = useState('open');
  const main = mainGoal(state);
  // Attendance is judged at the end of a season, so it is not announced early.
  const reached = state.goals.filter((g) => g.status === 'active' && ['time', 'monthDistance', 'monthSessions'].includes(g.metric) && goalProgress(g, state).pct >= 1);

  const goals = useMemo(
    () =>
      state.goals
        .filter((g) => type === 'all' || g.type === type)
        .filter((g) => (status === 'open' ? g.status === 'active' || g.status === 'paused' : status === 'all' ? true : g.status === status))
        .sort((a, b) => (b.isMain ? 1 : 0) - (a.isMain ? 1 : 0) || (a.deadline || '9999').localeCompare(b.deadline || '9999')),
    [state.goals, type, status],
  );
  const achieved = state.goals.filter((g) => g.status === 'achieved').length;
  const active = state.goals.filter((g) => g.status === 'active').length;

  return (
    <Page title="Moje cele" actions={<IconButton icon="Plus" variant="solid" label="Dodaj cel" onClick={() => ui.openEditor('goal', { defaults: { type: type === 'all' ? 'season' : type } })} />}>
      <div className="stack stagger">
        {main ? <MainGoalCard goal={main} style={{ '--i': 0 }} /> : (
          <Card style={{ '--i': 0 }}>
            <EmptyState icon="Target" color="var(--green)" title="Ustal główny cel sezonu" text="Np. poprawa rekordu życiowego na 200 m motylkowym. Cel pojawi się na pulpicie." action="Dodaj główny cel" onAction={() => ui.openEditor('goal', { defaults: { type: 'season' } })} />
          </Card>
        )}

        {reached.map((g) => (
          <Notice key={g.id} icon="PartyPopper" color="var(--green)" title="Cel osiągnięty" text={g.title} action="Oznacz" onAction={() => { save('goals', { ...g, status: 'achieved', achievedAt: today() }); ui.toast('Gratulacje! Cel osiągnięty', { icon: 'PartyPopper' }); }} />
        ))}

        <div className="grid-2" style={{ '--i': 1 }}>
          <div className="stat-tile">
            <div className="k">
              <span style={{ color: 'var(--blue)' }}>
                <Icon name="Target" size={15} stroke={2.4} />
              </span>
              W realizacji
            </div>
            <div className="metric sm">{active}</div>
          </div>
          <div className="stat-tile">
            <div className="k">
              <span style={{ color: 'var(--green)' }}>
                <Icon name="CircleCheck" size={15} stroke={2.4} />
              </span>
              Osiągnięte
            </div>
            <div className="metric sm">{achieved}</div>
          </div>
        </div>

        <div className="chips scroll" style={{ '--i': 2 }}>
          <Chip on={type === 'all'} onClick={() => setType('all')}>
            Wszystkie
          </Chip>
          {GOAL_TYPES.map((t) => (
            <Chip key={t.id} on={type === t.id} onClick={() => setType(t.id)}>
              {t.label}
            </Chip>
          ))}
        </div>
        <div className="chips scroll" style={{ '--i': 3 }}>
          {[
            ['open', 'Otwarte'],
            ['achieved', 'Osiągnięte'],
            ['missed', 'Nieosiągnięte'],
            ['all', 'Wszystkie statusy'],
          ].map(([id, l]) => (
            <Chip key={id} on={status === id} color={GOAL_STATUS[id]?.color} onClick={() => setStatus(id)}>
              {l}
            </Chip>
          ))}
        </div>

        {goals.length === 0 ? (
          <Card>
            <EmptyState compact icon="Target" title="Brak celów" text="Dodaj cele czasowe, techniczne, miesięczne lub dotyczące regularności." action="Dodaj cel" onAction={() => ui.openEditor('goal', { defaults: { type: type === 'all' ? 'season' : type } })} />
          </Card>
        ) : (
          <div className="grid-auto">
            {goals.map((g) => (
              <GoalCard key={g.id} goal={g} />
            ))}
          </div>
        )}
      </div>
    </Page>
  );
}

export function MainGoalCard({ goal, style }) {
  const { state } = useStore();
  const ui = useUI();
  const p = goalProgress(goal, state);
  return (
    <button type="button" className="card pad-lg hero goal-hero" style={style} onClick={() => ui.openEditor('goal', { item: goal })}>
      <div className="row" style={{ position: 'relative', zIndex: 1, alignItems: 'flex-start', gap: 16 }}>
        <div className="grow">
          <div className="t-upper" style={{ opacity: 0.9, marginBottom: 4 }}>
            Główny cel sezonu
          </div>
          <div className="t-title2" style={{ marginBottom: 6 }}>
            {goal.title}
          </div>
          {goal.description && <div className="t-footnote" style={{ marginBottom: 10 }}>{goal.description}</div>}
          <div className="t-footnote">
            {p.target ? (
              <>
                Teraz <b>{p.current}</b> · cel <b>{p.target}</b>
              </>
            ) : (
              goal.currentState || deadlineLabel(goal)
            )}
          </div>
          {p.target && <div className="t-footnote" style={{ marginTop: 2 }}>{deadlineLabel(goal)}</div>}
        </div>
        <Donut value={p.pct} size={88} stroke={7} tip="#0e9f6e" color="#fff" track="rgba(255,255,255,.25)">
          <b className="rounded" style={{ fontSize: 20 }}>{Math.round(p.pct * 100)}%</b>
        </Donut>
      </div>
    </button>
  );
}

export function GoalCard({ goal }) {
  const { state } = useStore();
  const ui = useUI();
  const p = goalProgress(goal, state);
  const t = GOAL_TYPES.find((x) => x.id === goal.type);
  const s = GOAL_STATUS[goal.status];
  const color = goal.status === 'achieved' ? 'var(--green)' : goal.status === 'missed' ? 'var(--red)' : goal.status === 'paused' ? 'var(--orange)' : 'var(--blue)';
  const comp = goal.competitionId ? state.competitions.find((c) => c.id === goal.competitionId) : null;
  return (
    <button type="button" className="card goal-card" onClick={() => ui.openEditor('goal', { item: goal })}>
      <div className="row" style={{ marginBottom: 10 }}>
        <span className="icon-chip soft" style={{ '--c': color }}>
          <Icon name={t?.icon ?? 'Target'} size={17} />
        </span>
        <span className="t-footnote muted grow">{t?.label}</span>
        {goal.isMain && <Pill color="var(--pink)" icon="Star">Główny</Pill>}
        <Pill color={s.color}>{s.label}</Pill>
      </div>
      <div className="t-headline" style={{ marginBottom: 2 }}>
        {goal.title}
      </div>
      {goal.description && <div className="t-footnote muted clamp-2">{goal.description}</div>}
      {comp && (
        <div className="t-footnote" style={{ color: 'var(--cat-competition)', marginTop: 4, fontWeight: 600 }}>
          {comp.name}
        </div>
      )}
      <div className="row between" style={{ margin: '12px 0 6px' }}>
        <span className="t-footnote">
          {p.target ? (
            <>
              <b className="num">{p.current}</b> <span className="muted">/ {p.target}</span>
            </>
          ) : (
            <span className="muted">{goal.currentState || 'Aktualny stan: —'}</span>
          )}
        </span>
        <b className="rounded num" style={{ color }}>{Math.round(p.pct * 100)}%</b>
      </div>
      <ProgressBar value={p.pct} color={color} />
      <div className="row between t-caption muted" style={{ marginTop: 8 }}>
        <span>{deadlineLabel(goal)}</span>
        <span>{p.auto ? 'liczone automatycznie' : 'aktualizowane ręcznie'}</span>
      </div>
    </button>
  );
}
