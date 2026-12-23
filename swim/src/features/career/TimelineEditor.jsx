import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { useDeleteRecord } from '../training/actions.js';
import { Sheet } from '../../components/Sheet.jsx';
import { DateField, FGroup, SelectField, TextAreaField, TextField, useForm } from '../../components/Form.jsx';
import { Button } from '../../components/ui.jsx';
import { TIMELINE_TYPES } from '../../data/constants.js';
import { rules } from '../../lib/validation.js';
import { today } from '../../lib/dates.js';

export function TimelineEditor({ item, onClose }) {
  const { save } = useStore();
  const deleteRecord = useDeleteRecord();
  const ui = useUI();
  const isNew = !item;
  const f = useForm(
    { date: item?.date ?? today(), type: item?.type ?? 'training', title: item?.title ?? '', description: item?.description ?? '' },
    { date: [rules.required(), rules.date()], title: [rules.required('Podaj tytuł'), rules.maxLength(140)] },
  );
  const onSave = () => {
    if (!f.check()) return false;
    save('timeline', { ...(item || {}), ...f.values, title: f.values.title.trim(), description: f.values.description.trim() });
    ui.toast(isNew ? 'Dodano do historii' : 'Zapisano');
    return true;
  };
  const onDelete = async () => {
    if (await deleteRecord('timeline', item.id, { title: 'Usunąć wydarzenie z historii?' })) onClose();
  };
  return (
    <Sheet dirty={f.dirty} title={isNew ? 'Wydarzenie w karierze' : 'Edytuj wydarzenie'} onClose={onClose} onSave={onSave} saveLabel={isNew ? 'Dodaj' : 'Zapisz'}>
      <FGroup title="Wydarzenie">
        <SelectField label="Rodzaj" options={TIMELINE_TYPES.map((t) => ({ value: t.id, label: t.label }))} {...f.bind('type')} />
        <TextField label="Tytuł" placeholder="np. Powołanie do kadry, pierwszy obóz" error={f.errors.title} autoFocus={isNew} {...f.bind('title')} />
        <DateField label="Data" error={f.errors.date} {...f.bind('date')} />
        <TextAreaField label="Opis" placeholder="opcjonalnie" {...f.bind('description')} />
      </FGroup>
      {!isNew && (
        <div style={{ marginTop: 26 }}>
          <Button variant="danger tinted" className="block" icon="Trash2" onClick={onDelete}>
            Usuń
          </Button>
        </div>
      )}
    </Sheet>
  );
}
