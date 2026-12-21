import { useMemo } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Sheet } from '../../components/Sheet.jsx';
import { DateField, FBlock, FGroup, FRow, NumberField, ScaleField, SelectField, SwitchField, TextAreaField, TextField, useForm, Stepper } from '../../components/Form.jsx';
import { Chip, Segmented, Button } from '../../components/ui.jsx';
import { Icon } from '../../components/Icon.jsx';
import { DRY_CATEGORIES, MISSED_REASONS, MOODS, RECOVERY_CATEGORIES, SET_STROKES, STROKES, SWIM_BLOCKS, TRAINING_STATUS } from '../../data/constants.js';
import { rules, toNumber } from '../../lib/validation.js';
import { addDays, today } from '../../lib/dates.js';
import { blocksDistance } from '../../lib/stats.js';
import { formatDistance } from '../../lib/time.js';
import { uid } from '../../lib/id.js';
import { navigate } from '../../router.jsx';

const str = (v) => (v == null ? '' : String(v));

function toForm(t, defaults) {
  const kind = t?.kind ?? defaults.kind ?? 'swim';
  return {
    kind,
    title: t?.title ?? '',
    date: t?.date ?? defaults.date ?? today(),
    time: t?.time ?? defaults.time ?? (kind === 'swim' ? '17:00' : ''),
    durationMin: str(t?.durationMin ?? defaults.durationMin ?? (kind === 'swim' ? 90 : 60)),
    status: t?.status ?? defaults.status ?? 'planned',
    missedReason: t?.missedReason ?? '',
    statusNote: t?.statusNote ?? '',
    postponedTo: t?.postponedTo ?? '',
    postponedTime: t?.postponedTime ?? t?.time ?? '',
    createReplacement: !t,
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
    repeatWeeks: 0,
  };
}

const schema = (v) => ({
  date: [rules.required('Podaj datę'), rules.date()],
  time: [rules.time()],
  durationMin: [rules.number({ min: 0, max: 600 })],
  plannedDistance: [rules.number({ min: 0, max: 30000, integer: true }, 'Dystans 0–30 000 m')],
  actualDistance: [rules.number({ min: 0, max: 30000, integer: true }, 'Dystans 0–30 000 m')],
  calories: [rules.number({ min: 0, max: 6000, integer: true })],
  hrAvg: [rules.number({ min: 30, max: 230, integer: true }, 'Tętno 30–230')],
  hrMax: [rules.number({ min: 30, max: 240, integer: true }, 'Tętno 30–240'), (x) => (x && v.hrAvg && Number(x) < Number(v.hrAvg) ? 'Tętno maks. nie może być niższe od średniego' : '')],
  missedReason: v.status === 'missed' ? [rules.required('Wybierz powód nieobecności')] : [],
  postponedTo: v.status === 'postponed' ? [rules.required('Podaj nowy termin'), rules.date()] : [],
  postponedTime: [rules.time()],
});

export function TrainingEditor({ item, defaults = {}, onClose }) {
  const { save, saveMany, remove } = useStore();
  const ui = useUI();
  const isNew = !item;
  const f = useForm(useMemo(() => toForm(item, defaults), [item, defaults]), schema);
  const v = f.values;
  const blocksTotal = blocksDistance(v.blocks);

  const build = () => {
    const base = {
      ...(item || {}),
      kind: v.kind,
      title: v.title.trim(),
      date: v.date,
      time: v.time,
      durationMin: toNumber(v.durationMin),
      status: v.status,
      missedReason: v.status === 'missed' ? v.missedReason : '',
      statusNote: ['missed', 'cancelled', 'postponed'].includes(v.status) ? v.statusNote.trim() : '',
      postponedTo: v.status === 'postponed' ? v.postponedTo : '',
      postponedTime: v.status === 'postponed' ? v.postponedTime : '',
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
        plannedDistance: toNumber(v.plannedDistance),
        actualDistance: v.status === 'done' ? toNumber(v.actualDistance) ?? toNumber(v.plannedDistance) : toNumber(v.actualDistance),
        strokes: v.strokes,
        blocks: v.blocks,
      };
    if (v.kind === 'dry') base.dry = { category: v.dryCategory, exercises: v.exercises.filter((e) => e.name?.trim()), place: v.place.trim() };
    if (v.kind === 'recovery') base.recovery = { category: v.recoveryCategory, place: v.place.trim() };
    return base;
  };

  const onSave = () => {
    if (!f.check()) {
      ui.toast('Popraw zaznaczone pola', { error: true });
      return false;
    }
    const t = build();
    const saved = save('trainings', t);
    const extra = [];
    if (isNew && v.repeatWeeks > 0) {
      for (let i = 1; i <= v.repeatWeeks; i++) {
        extra.push({ ...t, id: uid('tra'), date: addDays(t.date, 7 * i), status: 'planned', actualDistance: undefined, seriesId: saved.id, mood: null, fatigue: null, quality: null, hrAvg: null, hrMax: null, calories: null, milestone: false, swim: t.swim ? { ...t.swim, actualDistance: null } : undefined });
      }
    }
    if (v.status === 'postponed' && v.createReplacement && v.postponedTo && (isNew || item.status !== 'postponed')) {
      extra.push({ ...t, id: uid('tra'), date: v.postponedTo, time: v.postponedTime || t.time, status: 'planned', postponedFrom: saved.id, postponedTo: '', postponedTime: '', statusNote: '', swim: t.swim ? { ...t.swim, actualDistance: null } : undefined });
    }
    if (extra.length) saveMany('trainings', extra);
    ui.toast(isNew ? (extra.length && v.repeatWeeks ? `Dodano ${extra.length + 1} treningów` : 'Dodano trening') : 'Zapisano zmiany');
    return true;
  };

  const onDelete = async () => {
    const ok = await ui.confirm({ title: 'Usunąć trening?', message: 'Tej operacji nie można cofnąć.' });
    if (!ok) return;
    remove('trainings', item.id);
    ui.toast('Usunięto trening');
    onClose();
    if (location.hash.includes(item.id)) navigate('/treningi');
  };

  const title = isNew ? 'Nowy trening' : 'Edytuj trening';

  return (
    <Sheet title={title} onClose={onClose} onSave={onSave} saveLabel={isNew ? 'Dodaj' : 'Zapisz'} wide>
      {isNew && (
        <Segmented
          size="lg"
          value={v.kind}
          onChange={(k) => f.setMany({ kind: k, time: v.time || (k === 'swim' ? '17:00' : ''), durationMin: v.durationMin || (k === 'swim' ? '90' : '60') })}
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
        <FBlock>
          <div className="chips">
            {Object.entries(TRAINING_STATUS).map(([id, s]) => (
              <Chip key={id} on={v.status === id} color={s.color} onClick={() => f.set('status', id)}>
                {s.label}
              </Chip>
            ))}
          </div>
        </FBlock>
        {v.status === 'missed' && (
          <FBlock label="Powód nieobecności" error={f.errors.missedReason}>
            <div className="chips">
              {MISSED_REASONS.map((r) => (
                <Chip key={r.id} on={v.missedReason === r.id} color="var(--red)" onClick={() => f.set('missedReason', r.id)}>
                  {r.label}
                </Chip>
              ))}
            </div>
          </FBlock>
        )}
        {v.status === 'postponed' && (
          <>
            <DateField label="Nowy termin" error={f.errors.postponedTo} {...f.bind('postponedTo')} />
            <DateField label="Nowa godzina" type="time" error={f.errors.postponedTime} {...f.bind('postponedTime')} />
            {(isNew || item.status !== 'postponed') && <SwitchField label="Dodaj trening w nowym terminie" checked={v.createReplacement} onChange={(x) => f.set('createReplacement', x)} />}
          </>
        )}
        {['missed', 'cancelled', 'postponed'].includes(v.status) && <TextField label="Uwagi" placeholder="opcjonalnie" {...f.bind('statusNote')} />}
      </FGroup>
      {v.status === 'cancelled' && <div className="fgroup-note">Trening odwołany przez klub nie obniża Twojej frekwencji.</div>}
      {v.status === 'missed' && <div className="fgroup-note">Opuszczony trening liczy się do frekwencji, ale nie wymaga nadrabiania.</div>}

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
        {isNew && (
          <FRow label={v.repeatWeeks ? `Powtarzaj przez ${v.repeatWeeks} tyg.` : 'Powtarzaj co tydzień'}>
            <span className="muted t-footnote num" style={{ minWidth: 20, textAlign: 'right' }}>
              {v.repeatWeeks || 'nie'}
            </span>
            <Stepper value={v.repeatWeeks} onChange={(x) => f.set('repeatWeeks', x)} min={0} max={52} />
          </FRow>
        )}
      </FGroup>
      {isNew && v.repeatWeeks > 0 && <div className="fgroup-note">Zostanie dodanych {v.repeatWeeks} kolejnych treningów w ten sam dzień tygodnia (jako zaplanowane).</div>}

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
      {v.status === 'done' && !v.actualDistance && v.plannedDistance && <div className="fgroup-note">Bez wpisanego dystansu wykonanego przyjmiemy planowany ({formatDistance(Number(v.plannedDistance))}).</div>}
      <BlocksEditor value={v.blocks} onChange={(x) => f.set('blocks', x)} />
      {blocksTotal > 0 && (
        <div className="row between" style={{ padding: '8px 4px 0' }}>
          <span className="t-footnote muted">
            Suma serii: <b className="num" style={{ color: 'var(--label)' }}>{formatDistance(blocksTotal)}</b>
          </span>
          {Number(v.plannedDistance) !== blocksTotal && (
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
