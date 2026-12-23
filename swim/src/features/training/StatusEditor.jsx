import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Sheet } from '../../components/Sheet.jsx';
import { FGroup, NumberField, ScaleField, TextAreaField, useForm } from '../../components/Form.jsx';
import { MOODS, TRAINING_STATUS } from '../../data/constants.js';
import { rules, toNumber } from '../../lib/validation.js';
import { resolveDistance } from '../../lib/stats.js';
import { completedSwim, postponeEffects } from '../../data/trainingOps.js';
import { trainingTitle } from '../shared.jsx';
import { formatDate, today } from '../../lib/dates.js';
import { StatusFields, statusNote, statusRecord, statusRules, statusValues } from './StatusFields.jsx';

/** Quick status change. For a completed session it is also the short form of the journal. */
export function StatusEditor({ item, initialStatus, onClose }) {
  const { state, save, saveMany, removeMany } = useStore();
  const ui = useUI();
  const suggested = resolveDistance(item.swim);
  const linked = state.trainings.find((t) => t.postponedFrom === item.id);
  const f = useForm(
    {
      ...statusValues(item),
      time: item.time ?? '',
      status: initialStatus ?? (item.status === 'planned' && item.date <= today() ? 'done' : item.status),
      actualDistance: suggested ? String(suggested) : '',
      durationMin: item.durationMin ? String(item.durationMin) : '',
      mood: item.mood ?? '',
      fatigue: item.fatigue ?? '',
      notes: item.notes ?? '',
    },
    (v) => ({
      ...statusRules(v, item.date),
      actualDistance: v.status === 'done' && item.kind === 'swim' ? [rules.required('Podaj przepłynięty dystans'), rules.number({ min: 1, max: 30000, integer: true }, 'Dystans 1–30 000 m')] : [],
      durationMin: [rules.number({ min: 0, max: 600, integer: true })],
    }),
  );
  const v = f.values;

  const onSave = () => {
    if (!f.check()) return false;
    const next = { ...item, ...statusRecord(v) };
    if (v.status === 'done') {
      Object.assign(next, { durationMin: toNumber(v.durationMin), mood: v.mood || null, fatigue: v.fatigue || null, notes: v.notes.trim() });
      if (item.kind === 'swim') next.swim = completedSwim(item.swim, toNumber(v.actualDistance));
    }
    const effects = postponeEffects(state.trainings, item, next, v.createReplacement);
    save('trainings', next);
    if (effects.save.length) saveMany('trainings', effects.save);
    if (effects.remove.length) removeMany('trainings', effects.remove);
    ui.toast(`Status: ${TRAINING_STATUS[v.status].label}`);
    return true;
  };

  const note = statusNote(v.status, linked?.status === 'planned', item.status === 'postponed');
  return (
    <Sheet dirty={f.dirty} title="Status treningu" onClose={onClose} onSave={onSave}>
      <div className="t-subhead muted" style={{ padding: '2px 4px 4px', textAlign: 'center' }}>
        {trainingTitle(item)} · {formatDate(item.date, 'long')}
        {item.time ? `, ${item.time}` : ''}
      </div>
      <FGroup title="Co się stało?">
        <StatusFields f={f} hasReplacement={!!linked} />
      </FGroup>
      {note && <div className="fgroup-note">{note}</div>}
      {v.status === 'done' && (
        <>
          <FGroup title="Wykonanie">
            {item.kind === 'swim' && <NumberField label="Dystans wykonany" suffix="m" error={f.errors.actualDistance} {...f.bind('actualDistance')} />}
            <NumberField label="Czas trwania" suffix="min" error={f.errors.durationMin} {...f.bind('durationMin')} />
          </FGroup>
          <FGroup title="Dziennik (opcjonalnie)" note="Tętno, kalorie i uwagi o technice dodasz w pełnej edycji treningu.">
            <ScaleField label="Samopoczucie" block max={5} value={v.mood} onChange={(x) => f.set('mood', x)} color="var(--green)" labels={MOODS.map((m) => m.label)} />
            <ScaleField label="Poziom zmęczenia (1 – świeży, 10 – wyczerpany)" block max={10} value={v.fatigue} onChange={(x) => f.set('fatigue', x)} color="var(--orange)" />
            <TextAreaField label="Notatki" rows={2} placeholder="Jak poszło?" {...f.bind('notes')} />
          </FGroup>
        </>
      )}
    </Sheet>
  );
}
