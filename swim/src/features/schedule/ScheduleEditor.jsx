import { useMemo } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Sheet } from '../../components/Sheet.jsx';
import { DateField, FBlock, FGroup, FRow, NumberField, SelectField, SwitchField, TextField, useForm } from '../../components/Form.jsx';
import { Button, Segmented } from '../../components/ui.jsx';
import { DRY_CATEGORIES, RECOVERY_CATEGORIES } from '../../data/constants.js';
import { rules, toNumber } from '../../lib/validation.js';
import { today, WEEKDAY_SHORT } from '../../lib/dates.js';
import { uid } from '../../lib/id.js';
import { slotsFromWeek, weeklyTotals, WEEKS_AHEAD } from '../../data/schedules.js';
import { useScheduleActions } from './actions.js';
import { totalsLabel } from './SchedulesPage.jsx';

const str = (v) => (v == null ? '' : String(v));
const DEFAULT_CATEGORY = { swim: '', dry: 'strength', recovery: 'physio' };
const newSlot = (like) => ({ id: uid('slt'), days: [], kind: like?.kind ?? 'swim', time: '', durationMin: like?.durationMin ?? '90', title: '', place: like?.place ?? '', poolLength: like?.poolLength ?? 25, plannedDistance: '', category: like?.category ?? '' });
const toFormSlot = (s) => ({ ...s, durationMin: str(s.durationMin), plannedDistance: str(s.plannedDistance) });

function slotError(s) {
  const check = (list, v) => list.map((r) => r(v)).find(Boolean);
  if (!s.days.length) return 'Wybierz co najmniej jeden dzień';
  return (
    check([rules.required('Podaj godzinę'), rules.time()], s.time) ||
    check([rules.number({ min: 1, max: 600, integer: true }, 'Czas trwania: 1–600 min')], s.durationMin) ||
    (s.kind === 'swim' && check([rules.number({ min: 1, max: 30000, integer: true }, 'Dystans 1–30 000 m')], s.plannedDistance)) ||
    ''
  );
}

const breakError = (b) => (!b.from || !b.to ? 'Podaj początek i koniec przerwy' : b.to < b.from ? 'Koniec przerwy nie może być przed początkiem' : '');

export function ScheduleEditor({ item, onClose }) {
  const { state } = useStore();
  const ui = useUI();
  const { saveSchedule, removeSchedule } = useScheduleActions();
  const isNew = !item;
  const f = useForm(
    useMemo(
      () => ({
        name: item?.name ?? 'Mój grafik',
        startDate: item?.startDate ?? today(),
        endDate: item?.endDate ?? '',
        active: item?.active ?? true,
        slots: item ? item.slots.map(toFormSlot) : [newSlot()],
        breaks: item?.breaks ?? [],
      }),
      [item],
    ),
    {
      name: [rules.required('Podaj nazwę'), rules.maxLength(60)],
      startDate: [rules.required('Podaj datę'), rules.date()],
      endDate: [rules.date(), rules.after((x) => x.startDate)],
      slots: [(list) => (!list.length ? 'Dodaj co najmniej jedne zajęcia' : list.some(slotError) ? 'Uzupełnij zajęcia' : '')],
      breaks: [(list) => (list.some(breakError) ? 'Uzupełnij przerwy' : '')],
    },
  );
  const v = f.values;
  const fromWeek = useMemo(() => (isNew ? slotsFromWeek(state.trainings, today(), () => uid('slt')) : []), [isNew, state.trainings]);
  const patch = (key, id, change) => f.set(key, (cur) => cur.map((x) => (x.id === id ? { ...x, ...change } : x)));
  const drop = (key, id) => f.set(key, (cur) => cur.filter((x) => x.id !== id));

  const onSave = () => {
    if (!f.check()) {
      ui.toast('Popraw zaznaczone pola', { error: true });
      return false;
    }
    saveSchedule(item ?? null, {
      ...(item || {}),
      id: item?.id ?? uid('sch'),
      name: v.name.trim(),
      startDate: v.startDate,
      endDate: v.endDate,
      active: v.active,
      slots: v.slots.map((s) => ({ ...s, title: s.title.trim(), place: s.place.trim(), days: [...s.days].sort(), durationMin: toNumber(s.durationMin), plannedDistance: s.kind === 'swim' ? toNumber(s.plannedDistance) : null, category: s.category || DEFAULT_CATEGORY[s.kind] })),
      breaks: v.breaks,
    });
    return true;
  };

  return (
    <Sheet dirty={f.dirty} title={isNew ? 'Nowy grafik' : 'Edytuj grafik'} onClose={onClose} onSave={onSave} saveLabel={isNew ? 'Dodaj' : 'Zapisz'} wide>
      <FGroup title="Grafik">
        <TextField label="Nazwa grafiku" error={f.errors.name} {...f.bind('name')} />
        <DateField label="Obowiązuje od" error={f.errors.startDate} {...f.bind('startDate')} />
        <DateField label="Obowiązuje do" error={f.errors.endDate} {...f.bind('endDate')} />
        {!isNew && <SwitchField label="Aktywny" sub="Wyłączony grafik usuwa z planu swoje przyszłe treningi" checked={v.active} onChange={(x) => f.set('active', x)} />}
      </FGroup>
      <div className="fgroup-note">Bez daty końca grafik działa stale. Treningi pojawiają się w planie na {WEEKS_AHEAD} tygodni do przodu i same dochodzą dalej.</div>

      {fromWeek.length > 0 && !f.dirty && (
        <div style={{ marginTop: 16 }}>
          <Button variant="tinted" className="block" icon="CalendarRange" onClick={() => f.set('slots', fromWeek.map(toFormSlot))}>
            Wypełnij treningami z tego tygodnia
          </Button>
        </div>
      )}

      {v.slots.map((s, i) => (
        <SlotFields key={s.id} slot={s} index={i} error={f.errors.slots ? slotError(s) : ''} onChange={(c) => patch('slots', s.id, c)} onRemove={v.slots.length > 1 ? () => drop('slots', s.id) : null} />
      ))}
      <div style={{ marginTop: 14 }}>
        <Button variant="tinted" className="block" icon="Plus" onClick={() => f.set('slots', (cur) => [...cur, newSlot(cur.at(-1))])}>
          Dodaj zajęcia
        </Button>
      </div>
      <div className="fgroup-note">W tygodniu: {totalsLabel(weeklyTotals(v))}</div>

      <FGroup title="Przerwy (ferie, święta)">
        {v.breaks.map((b, i) => (
          <div key={b.id}>
            <DateField label={`Przerwa ${i + 1} od`} value={b.from} onChange={(e) => patch('breaks', b.id, { from: e.target.value })} />
            <DateField label={`Przerwa ${i + 1} do`} error={f.errors.breaks ? breakError(b) : ''} value={b.to} onChange={(e) => patch('breaks', b.id, { to: e.target.value })} />
            <FBlock>
              <Button size="sm" variant="plain" style={{ color: 'var(--red-text)' }} onClick={() => drop('breaks', b.id)}>
                Usuń przerwę {i + 1}
              </Button>
            </FBlock>
          </div>
        ))}
        <FBlock>
          <Button size="sm" variant="plain" icon="Plus" onClick={() => f.set('breaks', (cur) => [...cur, { id: uid('brk'), from: '', to: '' }])}>
            Dodaj przerwę
          </Button>
        </FBlock>
      </FGroup>
      {!isNew && <div className="fgroup-note">Zmiany obejmą przyszłe treningi z grafiku. Wykonane, opuszczone i zmienione ręcznie pozostaną bez zmian.</div>}

      {!isNew && (
        <div style={{ marginTop: 26 }}>
          <Button variant="danger tinted" className="block" icon="Trash2" onClick={async () => (await removeSchedule(item)) && onClose()}>
            Usuń grafik
          </Button>
        </div>
      )}
    </Sheet>
  );
}

function SlotFields({ slot: s, index, error, onChange, onRemove }) {
  const bind = (k) => ({ value: s[k], onChange: (e) => onChange({ [k]: e.target.value }) });
  const toggle = (d) => onChange({ days: s.days.includes(d) ? s.days.filter((x) => x !== d) : [...s.days, d] });
  const categories = s.kind === 'dry' ? DRY_CATEGORIES : RECOVERY_CATEGORIES;
  return (
    <FGroup title={`Zajęcia ${index + 1}`}>
      <FBlock error={error}>
        <div className="weekday-pick" role="group" aria-label={`Dni zajęć ${index + 1}`}>
          {WEEKDAY_SHORT.map((w, d) => (
            <button key={w} type="button" className={s.days.includes(d) ? 'on' : ''} aria-pressed={s.days.includes(d)} onClick={() => toggle(d)}>
              {w}
            </button>
          ))}
        </div>
      </FBlock>
      <FBlock>
        <Segmented
          value={s.kind}
          onChange={(kind) => onChange({ kind, category: DEFAULT_CATEGORY[kind] })}
          options={[
            { value: 'swim', label: 'Woda' },
            { value: 'dry', label: 'Na sucho' },
            { value: 'recovery', label: 'Regeneracja' },
          ]}
          ariaLabel="Rodzaj zajęć"
        />
      </FBlock>
      <DateField label="Godzina" type="time" {...bind('time')} />
      <NumberField label="Czas trwania" suffix="min" {...bind('durationMin')} />
      <TextField label="Nazwa" placeholder="opcjonalnie" {...bind('title')} />
      {s.kind !== 'swim' && <SelectField label="Rodzaj" options={categories.map((c) => ({ value: c.id, label: c.label }))} {...bind('category')} />}
      <TextField label={s.kind === 'swim' ? 'Basen' : 'Miejsce'} placeholder="opcjonalnie" {...bind('place')} />
      {s.kind === 'swim' && (
        <>
          <FRow label="Długość basenu">
            <Segmented value={Number(s.poolLength)} onChange={(x) => onChange({ poolLength: x })} options={[{ value: 25, label: '25 m' }, { value: 50, label: '50 m' }]} style={{ width: 150 }} />
          </FRow>
          <NumberField label="Dystans planowany" suffix="m" {...bind('plannedDistance')} />
        </>
      )}
      {onRemove && (
        <FBlock>
          <Button size="sm" variant="plain" style={{ color: 'var(--red-text)' }} onClick={onRemove}>
            Usuń zajęcia {index + 1}
          </Button>
        </FBlock>
      )}
    </FGroup>
  );
}
