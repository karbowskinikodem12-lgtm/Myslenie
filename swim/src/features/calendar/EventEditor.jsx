import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Sheet } from '../../components/Sheet.jsx';
import { DateField, FGroup, FRow, NumberField, TextAreaField, TextField, useForm } from '../../components/Form.jsx';
import { Segmented, Button } from '../../components/ui.jsx';
import { rules, toNumber } from '../../lib/validation.js';
import { today } from '../../lib/dates.js';

/** Rest days and other calendar entries that are not trainings or competitions. */
export function EventEditor({ item, defaults = {}, onClose }) {
  const { save, remove } = useStore();
  const ui = useUI();
  const isNew = !item;
  const f = useForm(
    {
      type: item?.type ?? defaults.type ?? 'rest',
      title: item?.title ?? '',
      date: item?.date ?? defaults.date ?? today(),
      time: item?.time ?? defaults.time ?? '',
      durationMin: String(item?.durationMin ?? ''),
      notes: item?.notes ?? '',
    },
    (v) => ({
      date: [rules.required(), rules.date()],
      time: [rules.time()],
      durationMin: [rules.number({ min: 0, max: 1440 })],
      title: v.type === 'other' ? [rules.required('Podaj nazwę wydarzenia')] : [],
    }),
  );
  const v = f.values;

  const onSave = () => {
    if (!f.check()) return false;
    save('events', { ...(item || {}), type: v.type, title: v.title.trim(), date: v.date, time: v.time, durationMin: toNumber(v.durationMin), notes: v.notes.trim() });
    ui.toast(isNew ? 'Dodano do kalendarza' : 'Zapisano');
    return true;
  };

  const onDelete = async () => {
    if (!(await ui.confirm({ title: 'Usunąć wydarzenie?' }))) return;
    remove('events', item.id);
    ui.toast('Usunięto');
    onClose();
  };

  return (
    <Sheet title={isNew ? 'Nowe wydarzenie' : 'Wydarzenie'} onClose={onClose} onSave={onSave} saveLabel={isNew ? 'Dodaj' : 'Zapisz'}>
      <Segmented
        size="lg"
        value={v.type}
        onChange={(x) => f.set('type', x)}
        options={[
          { value: 'rest', label: 'Odpoczynek' },
          { value: 'other', label: 'Inne wydarzenie' },
        ]}
      />
      <FGroup title="Szczegóły">
        <TextField label="Nazwa" placeholder={v.type === 'rest' ? 'Dzień wolny' : 'np. Zgrupowanie, badania'} error={f.errors.title} {...f.bind('title')} />
        <DateField label="Data" error={f.errors.date} {...f.bind('date')} />
        <DateField label="Godzina" type="time" error={f.errors.time} {...f.bind('time')} />
        {v.time && <NumberField label="Czas trwania" suffix="min" error={f.errors.durationMin} {...f.bind('durationMin')} />}
      </FGroup>
      <FGroup>
        <TextAreaField label="Notatki" placeholder="opcjonalnie" {...f.bind('notes')} />
      </FGroup>
      {!isNew && (
        <div style={{ marginTop: 26 }}>
          <Button variant="danger tinted" className="block" icon="Trash2" onClick={onDelete}>
            Usuń wydarzenie
          </Button>
        </div>
      )}
    </Sheet>
  );
}
