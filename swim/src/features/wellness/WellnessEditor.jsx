import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Sheet } from '../../components/Sheet.jsx';
import { DateField, FGroup, NumberField, ScaleField, TextAreaField, useForm } from '../../components/Form.jsx';
import { Button } from '../../components/ui.jsx';
import { MOODS } from '../../data/constants.js';
import { rules, toNumber } from '../../lib/validation.js';
import { today } from '../../lib/dates.js';
import { useDeleteRecord } from '../training/actions.js';

const SCALES = ['mood', 'energy', 'sleepQuality', 'soreness', 'stress'];
const numbers = ['sleepHours', 'restingHr'];

/** One entry per day; choosing a day that already has an entry is reported, not overwritten. */
export function WellnessEditor({ item, defaults = {}, onClose }) {
  const { state, save } = useStore();
  const ui = useUI();
  const deleteRecord = useDeleteRecord();
  const isNew = !item;
  const f = useForm(
    {
      date: item?.date ?? defaults.date ?? today(),
      ...Object.fromEntries(SCALES.map((k) => [k, item?.[k] ?? ''])),
      ...Object.fromEntries(numbers.map((k) => [k, item?.[k] != null ? String(item[k]).replace('.', ',') : ''])),
      notes: item?.notes ?? '',
    },
    (v) => ({
      date: [rules.required('Podaj datę'), rules.date(), (d) => (d > today() ? 'Data nie może być w przyszłości' : ''), (d) => (state.wellness.some((w) => w.date === d && w.id !== item?.id) ? 'Ten dzień ma już wpis – otwórz go z historii' : '')],
      sleepHours: [rules.number({ min: 0.5, max: 24 }, 'Sen: 0,5–24 h')],
      restingHr: [rules.number({ min: 25, max: 140, integer: true }, 'Tętno 25–140')],
      any: [() => (SCALES.some((k) => v[k]) || numbers.some((k) => v[k]) || v.notes.trim() ? '' : 'Uzupełnij co najmniej jedno pole')],
    }),
  );
  const v = f.values;
  const scale = (k, label, color, labels) => <ScaleField key={k} label={label} block max={5} value={v[k]} onChange={(x) => f.set(k, x)} color={color} labels={labels} />;

  const onSave = () => {
    if (!f.check()) return false;
    save('wellness', {
      ...(item || {}),
      id: item?.id ?? `wel_${v.date}`,
      date: v.date,
      ...Object.fromEntries(SCALES.map((k) => [k, v[k] || null])),
      ...Object.fromEntries(numbers.map((k) => [k, toNumber(v[k])])),
      notes: v.notes.trim(),
    });
    ui.toast('Zapisano samopoczucie');
    return true;
  };
  const onDelete = async () => {
    if (await deleteRecord('wellness', item.id, { title: 'Usunąć wpis?' })) onClose();
  };

  return (
    <Sheet dirty={f.dirty} title={isNew ? 'Jak się czujesz?' : 'Samopoczucie'} onClose={onClose} onSave={onSave}>
      <FGroup>
        <DateField label="Data" error={f.errors.date} {...f.bind('date')} />
      </FGroup>
      <FGroup title="Samopoczucie">
        {scale('mood', 'Nastrój', 'var(--green)', MOODS.map((m) => m.label))}
        {scale('energy', 'Energia', 'var(--blue)', ['Brak sił', 'Niska', 'Średnia', 'Dobra', 'Pełna energii'])}
        {scale('soreness', 'Ból mięśni', 'var(--orange)', ['Brak', 'Lekki', 'Umiarkowany', 'Duży', 'Bardzo duży'])}
        {scale('stress', 'Stres', 'var(--purple)', ['Brak', 'Mały', 'Umiarkowany', 'Duży', 'Bardzo duży'])}
      </FGroup>
      <FGroup title="Sen i tętno">
        <NumberField label="Długość snu" suffix="h" decimal placeholder="np. 8,5" error={f.errors.sleepHours} {...f.bind('sleepHours')} />
        {scale('sleepQuality', 'Jakość snu', 'var(--indigo)', ['Bardzo słaba', 'Słaba', 'Średnia', 'Dobra', 'Bardzo dobra'])}
        <NumberField label="Tętno spoczynkowe" suffix="bpm" placeholder="opcjonalnie" error={f.errors.restingHr} {...f.bind('restingHr')} />
      </FGroup>
      <FGroup>
        <TextAreaField label="Notatki" rows={2} placeholder="np. ciężkie nogi, późno poszedłem spać" {...f.bind('notes')} />
      </FGroup>
      {f.errors.any && <div className="field-error" style={{ padding: '8px 4px' }}>{f.errors.any}</div>}
      {!isNew && (
        <div style={{ marginTop: 26 }}>
          <Button variant="danger tinted" className="block" icon="Trash2" onClick={onDelete}>
            Usuń wpis
          </Button>
        </div>
      )}
    </Sheet>
  );
}
