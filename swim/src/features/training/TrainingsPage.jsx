import { useMemo, useState } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Page } from '../../components/Page.jsx';
import { Card, Chip, EmptyState, IconButton, List, Segmented, Button, StatTile, Row } from '../../components/ui.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useRoute, setQuery } from '../../router.jsx';
import { addDays, capitalize, formatDate, parseDate, startOfWeek, today, weekDays, WEEKDAY_SHORT, plural } from '../../lib/dates.js';
import { attendance, totals, trainingsInRange } from '../../lib/stats.js';
import { formatDistance, formatDuration } from '../../lib/time.js';
import { TRAINING_STATUS } from '../../data/constants.js';
import { TrainingRow, trainingTitle } from '../shared.jsx';
import { uid } from '../../lib/id.js';

const KIND_FILTERS = [
  { id: 'all', label: 'Wszystkie' },
  { id: 'swim', label: 'Woda', color: 'var(--cat-swim)' },
  { id: 'dry', label: 'Na sucho', color: 'var(--cat-dry)' },
  { id: 'recovery', label: 'Regeneracja', color: 'var(--cat-recovery)' },
];

export function TrainingsPage() {
  const { query } = useRoute();
  const ui = useUI();
  const tab = query.tab === 'dziennik' ? 'dziennik' : 'plan';
  return (
    <Page
      title="Treningi"
      actions={<IconButton icon="Plus" variant="solid" label="Dodaj trening" onClick={() => ui.openEditor('training', { defaults: { date: query.week && query.week > today() ? query.week : today() } })} />}
    >
      <Segmented
        size="lg"
        value={tab}
        onChange={(t) => setQuery({ tab: t === 'plan' ? '' : t })}
        options={[
          { value: 'plan', label: 'Plan tygodnia' },
          { value: 'dziennik', label: 'Dziennik i historia' },
        ]}
        style={{ marginBottom: 16 }}
      />
      {tab === 'plan' ? <WeekPlan /> : <Journal />}
    </Page>
  );
}

function WeekPlan() {
  const { state, saveMany } = useStore();
  const ui = useUI();
  const { query } = useRoute();
  const [kind, setKind] = useState('all');
  const week = startOfWeek(query.week && parseDate(query.week) ? query.week : today());
  const days = weekDays(week);
  const end = days[6];
  const inWeek = trainingsInRange(state.trainings, week, end).filter((t) => kind === 'all' || t.kind === kind);
  const tt = totals(inWeek);
  const plannedM = inWeek.filter((t) => t.kind === 'swim' && t.status !== 'cancelled' && t.status !== 'postponed').reduce((s, t) => s + (Number(t.swim?.plannedDistance) || 0), 0);
  const att = attendance(inWeek);
  const restDays = state.events.filter((e) => e.type === 'rest' && e.date >= week && e.date <= end);
  const isThisWeek = week === startOfWeek(today());

  const copyWeek = async () => {
    const source = trainingsInRange(state.trainings, week, end);
    if (!source.length) return ui.toast('Ten tydzień jest pusty', { error: true });
    const ok = await ui.confirm({ title: 'Skopiować plan na następny tydzień?', message: `${source.length} ${plural(source.length, ['trening zostanie', 'treningi zostaną', 'treningów zostanie'])} dodanych jako zaplanowane.`, confirmLabel: 'Kopiuj', destructive: false });
    if (!ok) return;
    saveMany(
      'trainings',
      source.map((t) => ({
        ...t,
        id: uid('tra'),
        date: addDays(t.date, 7),
        status: 'planned',
        missedReason: '',
        statusNote: '',
        postponedTo: '',
        postponedFrom: '',
        milestone: false,
        mood: null,
        fatigue: null,
        quality: null,
        hrAvg: null,
        hrMax: null,
        calories: null,
        createdAt: undefined,
        swim: t.swim ? { ...t.swim, actualDistance: null } : undefined,
      })),
    );
    ui.toast('Skopiowano plan');
    setQuery({ week: addDays(week, 7) });
  };

  return (
    <div className="stack">
      <div className="week-nav">
        <IconButton icon="ChevronLeft" label="Poprzedni tydzień" onClick={() => setQuery({ week: addDays(week, -7) })} />
        <div className="grow" style={{ textAlign: 'center' }}>
          <div className="t-headline">
            {formatDate(week, 'short')} – {formatDate(end, 'medium')}
          </div>
          <div className="t-footnote muted">{isThisWeek ? 'Ten tydzień' : week > today() ? 'Nadchodzący' : 'Miniony'}</div>
        </div>
        {!isThisWeek && (
          <Button size="sm" variant="gray" onClick={() => setQuery({ week: '' })}>
            Dziś
          </Button>
        )}
        <IconButton icon="ChevronRight" label="Następny tydzień" onClick={() => setQuery({ week: addDays(week, 7) })} />
      </div>

      <div className="chips scroll">
        {KIND_FILTERS.map((k) => (
          <Chip key={k.id} on={kind === k.id} color={k.color} dot={!!k.color} onClick={() => setKind(k.id)}>
            {k.label}
          </Chip>
        ))}
      </div>

      <div className="grid-3">
        <StatTile icon="ListChecks" label="Zaplanowane" value={inWeek.length} sub={`${att.done} wykonanych`} color="var(--blue)" />
        <StatTile icon="Waves" label="Plan km" value={formatDistance(plannedM, { forceKm: true }).replace(' km', '')} unit="km" sub={`wykonane ${formatDistance(tt.distance, { forceKm: true })}`} color="var(--cat-swim)" />
        <StatTile icon="Clock" label="Czas" value={formatDuration(tt.duration)} sub="wykonanych sesji" color="var(--orange)" />
      </div>

      <div className="week-days">
        {days.map((d, i) => {
          const list = inWeek.filter((t) => t.date === d).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
          const rest = restDays.find((r) => r.date === d);
          const isToday = d === today();
          return (
            <div key={d} className={`day-col ${isToday ? 'today' : ''}`}>
              <div className="day-head">
                <span className="dow">{WEEKDAY_SHORT[i]}</span>
                <span className="dnum">{parseDate(d).getDate()}</span>
                <span className="grow" />
                <button type="button" className="icon-btn ghost" aria-label={`Dodaj trening ${formatDate(d, 'long')}`} onClick={() => ui.openEditor('training', { defaults: { date: d } })}>
                  <Icon name="Plus" size={18} stroke={2.4} />
                </button>
              </div>
              {rest && (
                <button type="button" className="rest-chip" onClick={() => ui.openEditor('event', { item: rest })}>
                  <Icon name="Moon" size={14} /> {rest.title || 'Odpoczynek'}
                </button>
              )}
              {list.length > 0 ? (
                <List>
                  {list.map((t) => (
                    <TrainingRow key={t.id} t={t} />
                  ))}
                </List>
              ) : (
                !rest && <div className="day-empty">Brak zajęć</div>
              )}
            </div>
          );
        })}
      </div>

      <div className="row wrap" style={{ justifyContent: 'center', gap: 10, marginTop: 6 }}>
        <Button variant="tinted" icon="Copy" onClick={copyWeek}>
          Kopiuj plan na kolejny tydzień
        </Button>
        <Button variant="tinted" color="var(--cat-rest)" icon="Moon" onClick={() => ui.openEditor('event', { defaults: { type: 'rest', date: days.includes(today()) ? today() : week } })}>
          Dodaj dzień odpoczynku
        </Button>
        <Button variant="tinted" color="var(--green)" icon="ChartPie" onClick={() => (location.hash = '#/frekwencja')}>
          Frekwencja
        </Button>
      </div>
    </div>
  );
}

function Journal() {
  const { state } = useStore();
  const ui = useUI();
  const [kind, setKind] = useState('all');
  const [status, setStatus] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [q, setQ] = useState('');

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return state.trainings
      .filter((t) => kind === 'all' || t.kind === kind)
      .filter((t) => status === 'all' || (status === 'pending' ? t.status === 'planned' && t.date < today() : t.status === status))
      .filter((t) => (!from || t.date >= from) && (!to || t.date <= to))
      .filter((t) => !needle || [trainingTitle(t), t.notes, t.techniqueNotes, t.swim?.pool].filter(Boolean).join(' ').toLowerCase().includes(needle))
      .sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
  }, [state.trainings, kind, status, from, to, q]);

  const groups = useMemo(() => {
    const m = new Map();
    for (const t of list) {
      const k = t.date.slice(0, 7);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(t);
    }
    return [...m.entries()];
  }, [list]);

  const tt = totals(list);
  const filtersOn = kind !== 'all' || status !== 'all' || from || to || q;

  return (
    <div className="stack">
      <div className="search">
        <Icon name="Search" size={17} />
        <input placeholder="Szukaj w nazwach i notatkach" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Szukaj treningów" />
        {q && (
          <button type="button" onClick={() => setQ('')} aria-label="Wyczyść">
            <Icon name="CircleX" size={17} />
          </button>
        )}
      </div>
      <div className="chips scroll">
        {KIND_FILTERS.map((k) => (
          <Chip key={k.id} on={kind === k.id} color={k.color} dot={!!k.color} onClick={() => setKind(k.id)}>
            {k.label}
          </Chip>
        ))}
      </div>
      <div className="chips scroll">
        {[{ id: 'all', label: 'Każdy status' }, ...Object.entries(TRAINING_STATUS).map(([id, s]) => ({ id, label: s.label, color: s.color })), { id: 'pending', label: 'Do uzupełnienia', color: 'var(--orange)' }].map((s) => (
          <Chip key={s.id} on={status === s.id} color={s.color} onClick={() => setStatus(s.id)}>
            {s.label}
          </Chip>
        ))}
      </div>
      <div className="list date-filter">
        <div className="frow">
          <label>Od</label>
          <div className="fcontrol">
            <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
        </div>
        <div className="frow">
          <label>Do</label>
          <div className="fcontrol">
            <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>
      </div>
      {filtersOn && (
        <div className="row between" style={{ padding: '0 4px' }}>
          <span className="t-footnote muted">
            {list.length} {plural(list.length, ['trening', 'treningi', 'treningów'])} · {formatDistance(tt.distance)} · {formatDuration(tt.duration)}
          </span>
          <Button
            size="sm"
            variant="plain"
            onClick={() => {
              setKind('all');
              setStatus('all');
              setFrom('');
              setTo('');
              setQ('');
            }}
          >
            Wyczyść filtry
          </Button>
        </div>
      )}
      {groups.length === 0 ? (
        <Card>
          <EmptyState
            icon="NotebookPen"
            title={state.trainings.length ? 'Brak wyników' : 'Dziennik jest pusty'}
            text={state.trainings.length ? 'Zmień filtry, aby zobaczyć inne treningi.' : 'Dodaj pierwszy trening – w wodzie, na sucho lub regenerację.'}
            action={state.trainings.length ? null : 'Dodaj trening'}
            onAction={() => ui.openEditor('training')}
          />
        </Card>
      ) : (
        groups.map(([month, items]) => (
          <List key={month} header={`${capitalize(formatDate(`${month}-01`, 'month'))} · ${items.length}`}>
            {items.map((t) => (
              <TrainingRow key={t.id} t={t} withDate />
            ))}
          </List>
        ))
      )}
    </div>
  );
}
