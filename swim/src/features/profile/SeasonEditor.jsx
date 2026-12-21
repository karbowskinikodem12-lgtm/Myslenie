import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Sheet } from '../../components/Sheet.jsx';
import { DateField, FGroup, SelectField, SwitchField, TextAreaField, TextField, useForm } from '../../components/Form.jsx';
import { Button } from '../../components/ui.jsx';
import { rules } from '../../lib/validation.js';
import { addDays, today } from '../../lib/dates.js';

export function SeasonEditor({ item, onClose }) {
  const { state, save, remove, updateProfile } = useStore();
  const ui = useUI();
  const isNew = !item;
  const last = [...state.seasons].sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
  const start = item?.startDate ?? (last ? addDays(last.endDate, 1) : today());
  const y = Number(start.slice(0, 4));
  const f = useForm(
    {
      name: item?.name ?? `Sezon ${y}/${String(y + 1).slice(2)}`,
      startDate: start,
      endDate: item?.endDate ?? addDays(`${y + 1}${start.slice(4)}`, -1),
      status: item?.status ?? 'active',
      notes: item?.notes ?? '',
      makeCurrent: isNew || state.profile.currentSeasonId === item?.id,
    },
    { name: [rules.required('Podaj nazwę sezonu')], startDate: [rules.required(), rules.date()], endDate: [rules.required(), rules.date(), rules.after((v) => v.startDate)] },
  );
  const v = f.values;

  const onSave = () => {
    if (!f.check()) return false;
    const saved = save('seasons', { ...(item || {}), name: v.name.trim(), startDate: v.startDate, endDate: v.endDate, status: v.status, notes: v.notes.trim() });
    if (v.makeCurrent) updateProfile({ currentSeasonId: saved.id });
    ui.toast(v.status === 'completed' && item?.status !== 'completed' ? 'Sezon zakończony – dodano do historii kariery' : 'Zapisano sezon');
    return true;
  };

  const onDelete = async () => {
    if (state.seasons.length <= 1) return ui.toast('Musi istnieć co najmniej jeden sezon', { error: true });
    if (!(await ui.confirm({ title: 'Usunąć sezon?', message: 'Treningi i wyniki pozostaną – zmieni się tylko podział na sezony.' }))) return;
    remove('seasons', item.id);
    onClose();
  };

  return (
    <Sheet title={isNew ? 'Nowy sezon' : 'Sezon'} onClose={onClose} onSave={onSave} saveLabel={isNew ? 'Dodaj' : 'Zapisz'}>
      <FGroup title="Sezon">
        <TextField label="Nazwa" error={f.errors.name} {...f.bind('name')} />
        <DateField label="Początek" error={f.errors.startDate} {...f.bind('startDate')} />
        <DateField label="Koniec" error={f.errors.endDate} {...f.bind('endDate')} />
        <SelectField label="Status" options={[{ value: 'active', label: 'Trwa / planowany' }, { value: 'completed', label: 'Zakończony' }]} {...f.bind('status')} />
        <SwitchField label="Aktualny sezon" checked={v.makeCurrent} onChange={(x) => f.set('makeCurrent', x)} />
        <TextAreaField label="Podsumowanie" placeholder="Najważniejsze wnioski z sezonu" {...f.bind('notes')} />
      </FGroup>
      <div className="fgroup-note">Zakończony sezon pojawi się w Historii kariery z podsumowaniem treningów i kilometrów.</div>
      {!isNew && (
        <div style={{ marginTop: 26 }}>
          <Button variant="danger tinted" className="block" icon="Trash2" onClick={onDelete}>
            Usuń sezon
          </Button>
        </div>
      )}
    </Sheet>
  );
}
