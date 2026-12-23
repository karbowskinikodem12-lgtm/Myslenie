import { useMemo, useState } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Sheet } from '../../components/Sheet.jsx';
import { DateField, FBlock, FGroup, FRow, NumberField, ScaleField, SelectField, SwitchField, TextAreaField, TextField, useForm } from '../../components/Form.jsx';
import { Chip, Segmented, Button } from '../../components/ui.jsx';
import { Icon } from '../../components/Icon.jsx';
import { DRY_CATEGORIES, MOODS, RECOVERY_CATEGORIES, SET_STROKES, STROKES, SWIM_BLOCKS } from '../../data/constants.js';
import { rules, toNumber } from '../../lib/validation.js';
import { addDays, formatDate, parseDate, today, WEEKDAY_SHORT } from '../../lib/dates.js';
import { blocksDistance } from '../../lib/stats.js';
import { formatDistance } from '../../lib/time.js';
import { uid } from '../../lib/id.js';
import { goBack } from '../../router.jsx';
import { applyToSeries, completedSwim, freshCopy, MAX_REPEATS, postponeEffects, repeatDates } from '../../data/trainingOps.js';
import { StatusFields, statusNote, statusRecord, statusRules, statusValues } from './StatusFields.jsx';
import { trainingsWord, useDeleteTraining, useSeriesScope } from './actions.js';

const str = (v) => (v == null ? '' : String(v));

const KIND_DEFAULTS = { swim: { time: '17:00', durationMin: '90' }, dry: { time: '', durationMin: '60' }, recovery: { time: '', durationMin: '60' } };
const weekdayOf = (iso) => (parseDate(iso) ? (parseDate(iso).getDay() + 6) % 7 : 0);

/** True when something that belongs to the plan changed (not only the status or the journal). */
const planOf = (t) => JSON.stringify([t.title, t.date, t.time, Number(t.durationMin) || 0, t.swim && { ...t.swim, actualDistance: null }, t.dry, t.recovery]);
const planChanged = (a, b) => planOf(a) !== planOf(b);

function toForm(t, defaults) {
  const kind = t?.kind ?? defaults.kind ?? 'swim';
  return {
    kind,
    title: t?.title ?? '',
    date: t?.date ?? defaults.date ?? today(),
    time: t?.time ?? defaults.time ?? KIND_DEFAULTS[kind].time,
    durationMin: str(t?.durationMin ?? (t ? '' : defaults.durationMin ?? KIND_DEFAULTS[kind].durationMin)),
    status: t?.status ?? defaults.status ?? 'planned',
    ...statusValues(t),
    pool: t?.swim?.pool ?? defaults.pool ?? '',
    poolLength: t?.swim?.poolLength ?? defaults.poolLength ?? 25,
    plannedDistance: str(t?.swim?.plannedDistance),
    actualDistance: str(t?.swim?.actualDistance),
    strokes: t?.swim?.strokes ?? [],
    blocks: t?.swim?.blocks ?? [],
    dryCategory: t?.dry?.category ?? 'strength',
    exercises: t?.dry?.exercises ?? [],
    recoveryCategory: t?.recovery?.category ?? defaults.recoveryCategory ?? 'physio',
    place: t?.recovery?.place ?? t?.dry?.place ?? '',
    calories: str(t?.calories),
    hrAvg: str(t?.hrAvg),
    hrMax: str(t?.hrMax),
    mood: t?.mood ?? '',
    fatigue: t?.fatigue ?? '',
    quality: t?.quality ?? '',
    notes: t?.notes ?? '',
    techniqueNotes: t?.techniqueNotes ?? '',
    milestone: !!t?.milestone,
    milestoneTitle: t?.milestoneTitle ?? '',
    repeat: 'no',
    repeatDays: [weekdayOf(t?.date ?? defaults.date ?? today())],
    repeatUntil: addDays(t?.date ?? defaults.date ?? today(), 8 * 7),
  };
}

const schema = (v) => ({
  date: [rules.required('Podaj datę'), rules.date()],
  time: [rules.time()],
  durationMin: [rules.number({ min: 0, max: 600, integer: true })],
  plannedDistance: [rules.number({ min: 0, max: 30000, integer: true }, 'Dystans 0–30 000 m')],
  actualDistance: [rules.number({ min: 0, max: 30000, integer: true }, 'Dystans 0–30 000 m')],
  calories: [rules.number({ min: 0, max: 6000, integer: true })],
  hrAvg: [rules.number({ min: 30, max: 230, integer: true }, 'Tętno 30–230')],
  hrMax: [rules.number({ min: 30, max: 240, integer: true }, 'Tętno 30–240'), (x) => (x && v.hrAvg && Number(x) < Number(v.hrAvg) ? 'Tętno maks. nie może być niższe od średniego' : '')],
  ...statusRules(v, v.date),
  repeatUntil: v.repeat === 'no' ? [] : [rules.required('Podaj datę końca'), rules.date(), (x) => (x && x <= v.date ? 'Koniec musi być po dacie treningu' : '')],
  repeatDays: v.repeat === 'no' ? [] : [(d) => (d.length ? '' : 'Wybierz co najmniej jeden dzień')],
});

export function TrainingEditor({ item, defaults = {}, onClose }) {
  const { state, saveMany, removeMany } = useStore();
  const ui = useUI();
  const askScope = useSeriesScope();
  const deleteTraining = useDeleteTraining();
  const isNew = !item;
  const f = useForm(useMemo(() => toForm(item, defaults), [item, defaults]), schema);
  const v = f.values;
  const blocksTotal = blocksDistance(v.blocks);
  const linked = item && state.trainings.find((t) => t.postponedFrom === item.id);
  const note = statusNote(v.status, linked?.status === 'planned', item?.status === 'postponed');
  const repeats = v.repeat === 'no' ? [] : repeatDates({ date: v.date, days: v.repeatDays, everyWeeks: Number(v.repeat), until: v.repeatUntil });

  const [initial] = useState(f.values);
  const build = (v = f.values) => {
    const base = {
      ...(item || {}),
      kind: v.kind,
      title: v.title.trim(),
      date: v.date,
      time: v.time,
      durationMin: toNumber(v.durationMin),
      ...statusRecord(v),
      calories: toNumber(v.calories),
      hrAvg: toNumber(v.hrAvg),
      hrMax: toNumber(v.hrMax),
      mood: v.mood || null,
      fatigue: v.fatigue || null,
      quality: v.quality || null,
      notes: v.notes.trim(),
      techniqueNotes: v.techniqueNotes.trim(),
      milestone: v.milestone,
      milestoneTitle: v.milestone ? v.milestoneTitle.trim() : '',
      swim: undefined,
      dry: undefined,
      recovery: undefined,
    };
    if (v.kind === 'swim')
      base.swim = {
        pool: v.pool.trim(),
        poolLength: Number(v.poolLength),
        plannedDistance: toNumber(v.plannedDistance) ?? (blocksDistance(v.blocks) || null),
        actualDistance: toNumber(v.actualDistance),
        strokes: v.strokes,
        blocks: v.blocks,
      };
    if (v.kind === 'swim' && v.status === 'done') base.swim = completedSwim(base.swim, base.swim.actualDistance);
    if (v.kind === 'dry') base.dry = { category: v.dryCategory, exercises: v.exercises.filter((e) => e.name?.trim()), place: v.place.trim() };
    if (v.kind === 'recovery') base.recovery = { category: v.recoveryCategory, place: v.place.trim() };
    return base;
  };

  const onSave = async () => {
    if (!f.check()) {
      ui.toast('Popraw zaznaczone pola', { error: true });
      return false;
    }
    const t = { ...build(), id: item?.id ?? uid('tra') };
    if (repeats.length) t.seriesId = t.seriesId || t.id;

    let later = [];
    if (!isNew && !repeats.length && planChanged(build(initial), t)) {
      const scope = await askScope(item, 'Zapisać zmiany');
      if (scope.cancelled) return false;
      later = applyToSeries(item, t, scope.later);
    }
    const effects = postponeEffects(state.trainings, item, t, v.createReplacement);
    saveMany('trainings', [t, ...repeats.map((date) => freshCopy(t, { date, seriesId: t.seriesId })), ...later, ...effects.save]);
    if (effects.remove.length) removeMany('trainings', effects.remove);
    ui.toast(repeats.length ? `Dodano ${trainingsWord(repeats.length + (isNew ? 1 : 0))}` : later.length ? `Zmieniono ${trainingsWord(later.length + 1)}` : isNew ? 'Dodano trening' : 'Zapisano zmiany');
    return true;
  };

  const onDelete = async () => {
    if (!(await deleteTraining(item))) return;
    onClose();
    if (location.hash.includes(item.id)) goBack('/treningi');
  };

  const title = isNew ? 'Nowy trening' : 'Edytuj trening';

  return (
    <Sheet dirty={f.dirty} title={title} onClose={onClose} onSave={onSave} saveLabel={isNew ? 'Dodaj' : 'Zapisz'} wide>
      {isNew && (
        <Segmented
          size="lg"
          value={v.kind}
          onChange={(k) => {
            // Suggested values follow the kind; anything typed by hand stays.
            const old = KIND_DEFAULTS[v.kind];
            const next = KIND_DEFAULTS[k];
            f.setMany({ kind: k, time: v.time === old.time && !defaults.time ? next.time : v.time, durationMin: v.durationMin === old.durationMin ? next.durationMin : v.durationMin });
          }}
          options={[
            { value: 'swim', label: 'Woda' },
            { value: 'dry', label: 'Na sucho' },
            { value: 'recovery', label: 'Regeneracja' },
          ]}
          style={{ marginBottom: 6 }}
          ariaLabel="Rodzaj treningu"
        />
      )}

      <FGroup title="Termin">
        <TextField label="Nazwa" placeholder={v.kind === 'swim' ? 'np. Tlen + technika' : v.kind === 'dry' ? 'np. Siła A' : 'np. Fizjo – bark'} {...f.bind('title')} />
        <DateField label="Data" error={f.errors.date} {...f.bind('date')} />
        <DateField label="Godzina" type="time" error={f.errors.time} {...f.bind('time')} />
        <NumberField label="Czas trwania" suffix="min" error={f.errors.durationMin} {...f.bind('durationMin')} />
        {v.kind === 'recovery' && <SelectField label="Rodzaj" options={RECOVERY_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))} {...f.bind('recoveryCategory')} />}
        {v.kind === 'dry' && <SelectField label="Rodzaj" options={DRY_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))} {...f.bind('dryCategory')} />}
        {v.kind !== 'swim' && <TextField label={v.kind === 'recovery' ? 'Gabinet / specjalista' : 'Miejsce'} placeholder="opcjonalnie" {...f.bind('place')} />}
      </FGroup>

      <FGroup title="Status">
        <StatusFields f={f} hasReplacement={!!linked} />
      </FGroup>
      {note && <div className="fgroup-note">{note}</div>}

      {v.kind === 'swim' && <SwimSection f={f} blocksTotal={blocksTotal} />}
      {v.kind === 'dry' && <ExercisesEditor value={v.exercises} onChange={(x) => f.set('exercises', x)} />}

      <FGroup title="Dane z treningu" note="Kalorie i tętno wpisz z zegarka lub aplikacji, jeśli je masz.">
        <NumberField label="Spalone kalorie" suffix="kcal" error={f.errors.calories} {...f.bind('calories')} />
        <NumberField label="Tętno średnie" suffix="bpm" error={f.errors.hrAvg} {...f.bind('hrAvg')} />
        <NumberField label="Tętno maksymalne" suffix="bpm" error={f.errors.hrMax} {...f.bind('hrMax')} />
      </FGroup>

      <FGroup title="Dziennik">
        <ScaleField label="Samopoczucie" block max={5} value={v.mood} onChange={(x) => f.set('mood', x)} color="var(--green)" labels={MOODS.map((m) => m.label)} />
        <ScaleField label="Poziom zmęczenia (1 – świeży, 10 – wyczerpany)" block max={10} value={v.fatigue} onChange={(x) => f.set('fatigue', x)} color="var(--orange)" />
        <ScaleField label="Jakość treningu" block max={5} value={v.quality} onChange={(x) => f.set('quality', x)} color="var(--blue)" labels={['Słaba', 'Poniżej oczekiwań', 'W porządku', 'Dobra', 'Znakomita']} />
        <TextAreaField label="Notatki własne" placeholder="Jak poszło? Co czułeś?" {...f.bind('notes')} />
        <TextAreaField label="Uwagi dotyczące techniki" placeholder="np. wysoki łokieć w fazie chwytu, nawrót bliżej ściany" {...f.bind('techniqueNotes')} />
      </FGroup>

      <FGroup title="Opcje">
        <SwitchField label="Ważne wydarzenie w karierze" sub="Pokaże się na osi czasu w Historii kariery" checked={v.milestone} onChange={(x) => f.set('milestone', x)} />
        {v.milestone && <TextField label="Tytuł na osi czasu" placeholder={v.title || 'np. Pierwsze 10 km'} {...f.bind('milestoneTitle')} />}
      </FGroup>

      {!item?.scheduleId && <RepeatSection f={f} dates={repeats} isNew={isNew} />}

      {!isNew && (
        <div style={{ marginTop: 26 }}>
          <Button variant="danger tinted" className="block" icon="Trash2" onClick={onDelete}>
            Usuń trening
          </Button>
        </div>
      )}
    </Sheet>
  );
}

function RepeatSection({ f, dates, isNew }) {
  const v = f.values;
  const toggle = (d) => f.set('repeatDays', (cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));
  return (
    <>
      <FGroup title="Powtarzanie">
        <FBlock>
          <Segmented
            value={v.repeat}
            onChange={(x) => f.setMany({ repeat: x, ...(v.repeat === 'no' ? { repeatDays: [weekdayOf(v.date)] } : {}) })}
            options={[
              { value: 'no', label: 'Nie' },
              { value: '1', label: 'Co tydzień' },
              { value: '2', label: 'Co 2 tyg.' },
            ]}
            ariaLabel="Powtarzanie"
          />
        </FBlock>
        {v.repeat !== 'no' && (
          <>
            <FBlock label="W dni" error={f.errors.repeatDays}>
              <div className="weekday-pick">
                {WEEKDAY_SHORT.map((w, d) => (
                  <button key={w} type="button" className={v.repeatDays.includes(d) ? 'on' : ''} aria-pressed={v.repeatDays.includes(d)} onClick={() => toggle(d)}>
                    {w}
                  </button>
                ))}
              </div>
            </FBlock>
            <DateField label="Do dnia" error={f.errors.repeatUntil} {...f.bind('repeatUntil')} />
          </>
        )}
      </FGroup>
      {v.repeat !== 'no' && (
        <div className="fgroup-note">
          {dates.length
            ? `${isNew ? 'Oprócz tego treningu powstanie' : 'Powstanie'} ${trainingsWord(dates.length)} (zaplanowane), ostatni ${formatDate(dates.at(-1), 'medium')}.${dates.length === MAX_REPEATS ? ' To maksymalna liczba.' : ''}`
            : 'W wybranym okresie nie wypada żaden kolejny termin.'}
        </div>
      )}
    </>
  );
}

function SwimSection({ f, blocksTotal }) {
  const v = f.values;
  return (
    <>
      <FGroup title="Basen i dystans">
        <TextField label="Basen" placeholder="np. AWF Warszawa" {...f.bind('pool')} />
        <FRow label="Długość basenu">
          <Segmented value={Number(v.poolLength)} onChange={(x) => f.set('poolLength', x)} options={[{ value: 25, label: '25 m' }, { value: 50, label: '50 m' }]} style={{ width: 150 }} />
        </FRow>
        <NumberField label="Dystans planowany" suffix="m" error={f.errors.plannedDistance} {...f.bind('plannedDistance')} />
        <NumberField label="Dystans wykonany" suffix="m" placeholder={v.status === 'done' ? v.plannedDistance || '0' : '0'} error={f.errors.actualDistance} {...f.bind('actualDistance')} />
        <FBlock label="Główne style">
          <div className="chips">
            {STROKES.map((s) => (
              <Chip key={s.id} on={v.strokes.includes(s.id)} onClick={() => f.set('strokes', (cur) => (cur.includes(s.id) ? cur.filter((x) => x !== s.id) : [...cur, s.id]))}>
                {s.label}
              </Chip>
            ))}
          </div>
        </FBlock>
      </FGroup>
      {v.status === 'done' && !v.actualDistance && (Number(v.plannedDistance) || blocksTotal) > 0 && <div className="fgroup-note">Bez wpisanego dystansu wykonanego przyjmiemy planowany ({formatDistance(Number(v.plannedDistance) || blocksTotal)}).</div>}
      <BlocksEditor value={v.blocks} onChange={(x) => f.set('blocks', x)} />
      {blocksTotal > 0 && (
        <div className="row between" style={{ padding: '8px 4px 0' }}>
          <span className="t-footnote muted">
            Suma serii: <b className="num" style={{ color: 'var(--label)' }}>{formatDistance(blocksTotal)}</b>
          </span>
          {!!v.plannedDistance && Number(v.plannedDistance) !== blocksTotal && (
            <Button size="sm" variant="tinted" onClick={() => f.set('plannedDistance', String(blocksTotal))}>
              Ustaw jako planowany
            </Button>
          )}
        </div>
      )}
    </>
  );
}

const emptySet = () => ({ id: uid('set'), reps: '4', distance: '100', stroke: 'free', interval: '', rest: '', rounds: '', notes: '' });

function BlocksEditor({ value, onChange }) {
  const update = (i, patch) => onChange(value.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const addBlock = () => {
    const used = new Set(value.map((b) => b.type));
    const type = ['warmup', 'main', 'technique', 'cooldown'].find((t) => !used.has(t)) ?? 'other';
    onChange([...value, { id: uid('blk'), type, name: '', sets: [emptySet()] }]);
  };
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <>
      <div className="fgroup-title">Jednostka treningowa</div>
      <div className="stack" style={{ gap: 10 }}>
        {value.map((b, i) => {
          const dist = blocksDistance([b]);
          return (
            <div key={b.id} className="fgroup block-card">
              <div className="block-head">
                <select className="select block-type" value={b.type} onChange={(e) => update(i, { type: e.target.value })} aria-label="Część treningu">
                  {SWIM_BLOCKS.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.label}
                    </option>
                  ))}
                </select>
                <span className="t-footnote muted num">{dist ? formatDistance(dist) : ''}</span>
                <span className="grow" />
                <button type="button" className="icon-btn ghost" aria-label="W górę" onClick={() => move(i, -1)} disabled={i === 0}>
                  <Icon name="ChevronUp" size={17} />
                </button>
                <button type="button" className="icon-btn ghost" aria-label="W dół" onClick={() => move(i, 1)} disabled={i === value.length - 1}>
                  <Icon name="ChevronDown" size={17} />
                </button>
                <button type="button" className="icon-btn ghost" style={{ color: 'var(--red)' }} aria-label="Usuń część" onClick={() => onChange(value.filter((_, j) => j !== i))}>
                  <Icon name="Trash2" size={16} />
                </button>
              </div>
              <div className="sets">
                {b.sets.length > 0 && (
                  <div className="set-legend">
                    <span style={{ width: 44 }}>Rundy</span>
                    <span style={{ width: 52 }}>Powt.</span>
                    <span style={{ width: 64 }}>Metry</span>
                    <span>Styl</span>
                  </div>
                )}
                {b.sets.map((s, k) => (
                  <SetRow
                    key={s.id}
                    s={s}
                    onChange={(patch) => update(i, { sets: b.sets.map((x, m) => (m === k ? { ...x, ...patch } : x)) })}
                    onRemove={() => update(i, { sets: b.sets.filter((_, m) => m !== k) })}
                  />
                ))}
                <button type="button" className="add-line" onClick={() => update(i, { sets: [...b.sets, { ...emptySet(), stroke: b.sets.at(-1)?.stroke ?? 'free' }] })}>
                  <Icon name="Plus" size={16} stroke={2.5} /> Dodaj serię
                </button>
              </div>
            </div>
          );
        })}
        <button type="button" className="add-block" onClick={addBlock}>
          <Icon name="ListPlus" size={18} stroke={2.2} /> Dodaj część treningu
        </button>
      </div>
      <div className="fgroup-note">Np. rozgrzewka 400 dow., część główna 8×100 mot. start co 1:40, technika, schłodzenie 200.</div>
    </>
  );
}

function SetRow({ s, onChange, onRemove }) {
  const box = (field, placeholder, props = {}) => (
    <input className="box-input" value={s[field] ?? ''} placeholder={placeholder} onChange={(e) => onChange({ [field]: e.target.value })} {...props} />
  );
  return (
    <div className="set-row">
      <div className="set-line">
        {box('rounds', '1', { inputMode: 'numeric', 'aria-label': 'Liczba rund', style: { width: 44, textAlign: 'center' }, title: 'Rundy (np. 2× cały zestaw)' })}
        <span className="muted">×</span>
        {box('reps', 'Powt.', { inputMode: 'numeric', 'aria-label': 'Powtórzenia', style: { width: 52, textAlign: 'center' } })}
        <span className="muted">×</span>
        {box('distance', 'm', { inputMode: 'numeric', 'aria-label': 'Dystans (m)', style: { width: 64, textAlign: 'center' } })}
        <select className="box-input box-select" value={s.stroke} onChange={(e) => onChange({ stroke: e.target.value })} aria-label="Styl" style={{ flex: 1, minWidth: 0 }}>
          {SET_STROKES.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
        <button type="button" className="icon-btn ghost" aria-label="Usuń serię" onClick={onRemove} style={{ width: 30, height: 30, color: 'var(--label-3)' }}>
          <Icon name="CircleMinus" size={18} />
        </button>
      </div>
      <div className="set-line">
        {box('interval', 'Start co', { 'aria-label': 'Start co', style: { width: '34%' } })}
        {box('rest', 'Przerwa', { 'aria-label': 'Przerwa', style: { width: '30%' } })}
        {box('notes', 'Uwagi', { 'aria-label': 'Uwagi', style: { flex: 1, minWidth: 0 } })}
      </div>
    </div>
  );
}

const emptyExercise = () => ({ id: uid('ex'), name: '', sets: '3', reps: '10', load: '', time: '', notes: '' });

function ExercisesEditor({ value, onChange }) {
  const update = (i, patch) => onChange(value.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  return (
    <>
      <div className="fgroup-title">Ćwiczenia</div>
      <div className="stack" style={{ gap: 10 }}>
        {value.map((e, i) => (
          <div key={e.id} className="fgroup block-card">
            <div className="set-row" style={{ borderTop: 0 }}>
              <div className="set-line">
                <input className="box-input" style={{ flex: 1, fontWeight: 600 }} placeholder="Nazwa ćwiczenia, np. Przysiad ze sztangą" value={e.name} onChange={(x) => update(i, { name: x.target.value })} aria-label="Nazwa ćwiczenia" />
                <button type="button" className="icon-btn ghost" aria-label="Usuń ćwiczenie" onClick={() => onChange(value.filter((_, j) => j !== i))} style={{ width: 30, height: 30, color: 'var(--label-3)' }}>
                  <Icon name="CircleMinus" size={18} />
                </button>
              </div>
              <div className="ex-grid">
                <LabeledBox label="Serie" value={e.sets} onChange={(x) => update(i, { sets: x })} inputMode="numeric" />
                <LabeledBox label="Powt." value={e.reps} onChange={(x) => update(i, { reps: x })} />
                <LabeledBox label="Obciąż. (kg)" value={e.load} onChange={(x) => update(i, { load: x })} inputMode="decimal" />
                <LabeledBox label="Czas" value={e.time} placeholder="np. 45 s" onChange={(x) => update(i, { time: x })} />
              </div>
              <input className="box-input" placeholder="Notatki (tempo, technika, odczucia)" value={e.notes} onChange={(x) => update(i, { notes: x.target.value })} aria-label="Notatki do ćwiczenia" />
            </div>
          </div>
        ))}
        <button type="button" className="add-block" onClick={() => onChange([...value, emptyExercise()])}>
          <Icon name="Plus" size={18} stroke={2.4} /> Dodaj ćwiczenie
        </button>
      </div>
    </>
  );
}

function LabeledBox({ label, value, onChange, inputMode, placeholder }) {
  return (
    <label className="lbox">
      <span>{label}</span>
      <input className="box-input" value={value ?? ''} inputMode={inputMode} placeholder={placeholder ?? '—'} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
