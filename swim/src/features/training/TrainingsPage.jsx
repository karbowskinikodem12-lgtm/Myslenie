import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Page } from '../../components/Page.jsx';
import { Card, Chip, EmptyState, IconButton, List, Segmented, Button, StatTile } from '../../components/ui.jsx';
import { Icon } from '../../components/Icon.jsx';
import { navigate, useRoute, setQuery } from '../../router.jsx';
import { addDays, capitalize, formatDate, parseDate, startOfWeek, today, weekDays, WEEKDAY_SHORT } from '../../lib/dates.js';
import { attendance, strokeDistances, totals, trainingsInRange } from '../../lib/stats.js';
import { formatDistance, formatDuration, formatHours, formatNumber } from '../../lib/time.js';
import { DRY_CATEGORIES, RECOVERY_CATEGORIES, STROKES, TRAINING_STATUS } from '../../data/constants.js';
import { TrainingRow, trainingTitle } from '../shared.jsx';
import { freshCopy } from '../../data/trainingOps.js';
import { trainingsWord } from './actions.js';
import { DateField, SelectField } from '../../components/Form.jsx';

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
  const kind = KIND_FILTERS.some((k) => k.id === query.kind) ? query.kind : 'all';
  const setKind = (k) => setQuery({ kind: k === 'all' ? '' : k, sub: '' });
  const week = startOfWeek(query.week && parseDate(query.week) ? query.week : today());
  const days = weekDays(week);
  const end = days[6];
  const inWeek = trainingsInRange(state.trainings, week, end).filter((t) => kind === 'all' || t.kind === kind);
  const tt = totals(inWeek);
  const plannedM = inWeek.filter((t) => t.kind === 'swim' && t.status !== 'cancelled' && t.status !== 'postponed').reduce((s, t) => s + (Number(t.swim?.plannedDistance) || 0), 0);
  const att = attendance(inWeek);
  const restDays = state.events.filter((e) => e.type === 'rest' && e.date <= end && (e.endDate || e.date) >= week);
  const isThisWeek = week === startOfWeek(today());

  const copyWeek = async () => {
    // Sessions cancelled by the club or moved elsewhere are not part of the plan to repeat.
    const planned = trainingsInRange(state.trainings, week, end).filter((t) => t.status !== 'cancelled' && t.status !== 'postponed');
    if (!planned.length) return ui.toast('Ten tydzień jest pusty', { error: true });
    // Sessions already planned at the same day and hour are skipped, so nothing is doubled.
    const slot = (t, date) => `${date}|${t.time || ''}|${t.kind}`;
    const taken = new Set(state.trainings.map((t) => slot(t, t.date)));
    const source = planned.filter((t) => !taken.has(slot(t, addDays(t.date, 7))));
    if (!source.length) return ui.toast('Następny tydzień ma już te treningi', { error: true });
    const ok = await ui.confirm({ title: 'Skopiować plan na następny tydzień?', message: `Do planu dojdzie: ${trainingsWord(source.length)}.${planned.length > source.length ? ` Pomijamy już zaplanowane: ${planned.length - source.length}.` : ''} Notatki i wyniki nie są kopiowane.`, confirmLabel: 'Kopiuj', destructive: false });
    if (!ok) return;
    saveMany('trainings', source.map((t) => freshCopy(t, { date: addDays(t.date, 7) })));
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
        <StatTile icon="ListChecks" label="W planie" value={inWeek.filter((t) => t.status !== 'cancelled' && t.status !== 'postponed').length} sub={`${att.done} wykonanych`} color="var(--blue)" />
        <StatTile icon="Waves" label="Plan km" value={formatDistance(plannedM, { forceKm: true }).replace(' km', '')} unit="km" sub={`wykonane ${formatDistance(tt.distance, { forceKm: true })}`} color="var(--cat-swim)" />
        <StatTile icon="Clock" label="Czas" value={formatDuration(tt.duration)} sub="wykonanych sesji" color="var(--orange)" />
      </div>

      <div className="week-days">
        {days.map((d, i) => {
          const list = inWeek.filter((t) => t.date === d).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
          const rest = restDays.find((r) => r.date <= d && (r.endDate || r.date) >= d);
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
        <Button variant="tinted" color="var(--indigo)" icon="Repeat" onClick={() => navigate('/grafiki')}>
          Stałe grafiki
        </Button>
        <Button variant="tinted" icon="Copy" onClick={copyWeek}>
          Kopiuj plan na kolejny tydzień
        </Button>
        <Button variant="tinted" color="var(--cat-rest)" icon="Moon" onClick={() => ui.openEditor('event', { defaults: { type: 'rest', date: days.includes(today()) ? today() : week } })}>
          Dodaj dzień odpoczynku
        </Button>
        <Button variant="tinted" color="var(--indigo)" icon="ListChecks" onClick={() => navigate(`/tydzien?w=${week}`)}>
          Podsumowanie tygodnia
        </Button>
        <Button variant="tinted" color="var(--green)" icon="ChartPie" onClick={() => navigate('/frekwencja')}>
          Frekwencja
        </Button>
      </div>
    </div>
  );
}

const SUBTYPES = {
  swim: STROKES.map((x) => ({ id: x.id, label: x.label, match: (t) => (t.swim?.strokes ?? []).includes(x.id) || strokeDistances(t.swim?.blocks).some(([k]) => k === x.id) })),
  dry: DRY_CATEGORIES.map((x) => ({ id: x.id, label: x.label, match: (t) => t.dry?.category === x.id })),
  recovery: RECOVERY_CATEGORIES.map((x) => ({ id: x.id, label: x.label, match: (t) => t.recovery?.category === x.id })),
};
const PAGE = 60;

function Journal() {
  const { state } = useStore();
  const ui = useUI();
  const { query } = useRoute();
  // Filters live in the address, so they survive opening a training and coming back.
  const kind = KIND_FILTERS.some((k) => k.id === query.kind) ? query.kind : 'all';
  const sub = query.sub ?? 'all';
  const status = query.status ?? 'all';
  const { from = '', to = '' } = query;
  const upcoming = query.when === 'plan';
  const [q, setQ] = useState(query.q ?? '');
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => {
    const id = setTimeout(() => q !== (query.q ?? '') && setQuery({ q }), 350);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const now = today();
    const subtype = SUBTYPES[kind]?.find((x) => x.id === sub);
    const key = (t) => t.date + (t.time || '');
    return state.trainings
      .filter((t) => (upcoming ? t.date > now || (t.date === now && t.status === 'planned') : t.date < now || (t.date === now && t.status !== 'planned')))
      .filter((t) => kind === 'all' || t.kind === kind)
      .filter((t) => !subtype || subtype.match(t))
      .filter((t) => status === 'all' || (status === 'pending' ? t.status === 'planned' && t.date < now : t.status === status))
      .filter((t) => (!from || t.date >= from) && (!to || t.date <= to))
      .filter((t) => !needle || [trainingTitle(t), t.notes, t.techniqueNotes, t.swim?.pool, t.dry?.place, t.recovery?.place, ...(t.dry?.exercises ?? []).map((e) => e.name)].filter(Boolean).join(' ').toLowerCase().includes(needle))
      .sort((a, b) => (upcoming ? key(a).localeCompare(key(b)) : key(b).localeCompare(key(a))));
  }, [state.trainings, kind, sub, status, from, to, q, upcoming]);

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
  const filtersOn = kind !== 'all' || status !== 'all' || sub !== 'all' || from || to || q;
  const plannedM = (items) => items.reduce((s, t) => s + (t.kind === 'swim' ? Number(t.swim?.plannedDistance) || 0 : 0), 0);
  const monthInfo = (items) => {
    const m = totals(items);
    const parts = [trainingsWord(items.length)];
    const metres = upcoming ? plannedM(items) : m.distance;
    if (metres) parts.push(formatDistance(metres, { forceKm: true }));
    if (m.duration) parts.push(formatHours(m.duration));
    return parts.join(' · ');
  };
  let left = limit;

  return (
    <div className="stack">
      <Segmented
        value={upcoming ? 'plan' : 'done'}
        onChange={(x) => setQuery({ when: x === 'plan' ? 'plan' : '', status: '' })}
        options={[
          { value: 'done', label: 'Historia' },
          { value: 'plan', label: 'Nadchodzące' },
        ]}
      />
      <div className="search">
        <Icon name="Search" size={17} />
        <input placeholder="Szukaj w nazwach, notatkach i ćwiczeniach" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Szukaj treningów" />
        {q && (
          <button type="button" onClick={() => setQ('')} aria-label="Wyczyść">
            <Icon name="CircleX" size={17} />
          </button>
        )}
      </div>
      <div className="chips scroll">
        {KIND_FILTERS.map((k) => (
          <Chip key={k.id} on={kind === k.id} color={k.color} dot={!!k.color} onClick={() => setQuery({ kind: k.id === 'all' ? '' : k.id, sub: '' })}>
            {k.label}
          </Chip>
        ))}
      </div>
      {SUBTYPES[kind] && (
        <div className="chips scroll">
          {[{ id: 'all', label: kind === 'swim' ? 'Każdy styl' : 'Każdy rodzaj' }, ...SUBTYPES[kind]].map((x) => (
            <Chip key={x.id} on={sub === x.id} onClick={() => setQuery({ sub: x.id === 'all' ? '' : x.id })}>
              {x.label}
            </Chip>
          ))}
        </div>
      )}
      <div className="list">
        <SelectField
          label="Status"
          value={status}
          onChange={(e) => setQuery({ status: e.target.value === 'all' ? '' : e.target.value })}
          options={[
            { value: 'all', label: 'Każdy' },
            ...Object.entries(TRAINING_STATUS).filter(([id]) => (upcoming ? id !== 'done' : id !== 'planned')).map(([id, s]) => ({ value: id, label: s.label })),
            ...(upcoming ? [] : [{ value: 'pending', label: 'Do uzupełnienia' }]),
          ]}
        />
        <DateField label="Od" value={from} onChange={(e) => setQuery({ from: e.target.value })} />
        <DateField label="Do" value={to} onChange={(e) => setQuery({ to: e.target.value })} />
      </div>
      {from && to && from > to && <div className="field-error" style={{ padding: '0 4px' }}>Data „Od” jest późniejsza niż „Do”.</div>}

      <div className="row between" style={{ padding: '0 4px', minHeight: 32 }}>
        <span className="t-footnote muted">
          {trainingsWord(list.length)}
          {upcoming ? plannedM(list) > 0 && ` · plan ${formatDistance(plannedM(list))}` : ` · wykonane ${tt.sessions} · ${formatDistance(tt.distance)} · ${formatDuration(tt.duration)}${tt.calories ? ` · ${formatNumber(tt.calories)} kcal` : ''}`}
        </span>
        {filtersOn && (
          <Button
            size="sm"
            variant="plain"
            onClick={() => {
              setQ('');
              setQuery({ kind: '', sub: '', status: '', from: '', to: '', q: '' });
            }}
          >
            Wyczyść filtry
          </Button>
        )}
      </div>
      {groups.length === 0 ? (
        <Card>
          <EmptyState
            icon="NotebookPen"
            title={filtersOn ? 'Brak wyników' : upcoming ? 'Nic nie zaplanowano' : 'Dziennik jest pusty'}
            text={filtersOn ? 'Zmień filtry, aby zobaczyć inne treningi.' : upcoming ? 'Zaplanowane treningi pojawią się tutaj.' : 'Wykonane i minione treningi pojawią się tutaj.'}
            action={filtersOn ? null : 'Dodaj trening'}
            onAction={() => ui.openEditor('training')}
          />
        </Card>
      ) : (
        groups.map(([month, items]) => {
          if (left <= 0) return null;
          const shown = items.slice(0, left);
          left -= shown.length;
          return (
            <List key={month} header={`${capitalize(formatDate(`${month}-01`, 'month'))} · ${monthInfo(items)}`}>
              {shown.map((t) => (
                <TrainingRow key={t.id} t={t} withDate />
              ))}
            </List>
          );
        })
      )}
      {list.length > limit && (
        <Button variant="tinted" className="block" onClick={() => setLimit((n) => n + PAGE)}>
          {upcoming ? 'Pokaż dalsze' : 'Pokaż starsze'} ({list.length - limit})
        </Button>
      )}
    </div>
  );
}
