import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { useDeleteRecord } from '../training/actions.js';
import { Sheet } from '../../components/Sheet.jsx';
import { FGroup, NumberField, SelectField, TextField, useForm } from '../../components/Form.jsx';
import { Button } from '../../components/ui.jsx';
import { DEFAULT_EVENTS, eventName, STROKES } from '../../data/constants.js';
import { rules } from '../../lib/validation.js';

export function CustomEventEditor({ item, onClose }) {
  const { state, save } = useStore();
  const deleteRecord = useDeleteRecord();
  const ui = useUI();
  const isNew = !item;
  const f = useForm({ distance: String(item?.distance ?? ''), stroke: item?.stroke ?? 'free', name: item?.name ?? '' }, (v) => ({
    distance: [
      rules.required('Podaj dystans'),
      rules.number({ min: 25, max: 10000, integer: true }, 'Dystans 25–10 000 m'),
      () => {
        const others = [...DEFAULT_EVENTS, ...state.customEvents].filter((e) => e.id !== item?.id);
        const dup = others.some((e) => e.distance === Number(v.distance) && e.stroke === v.stroke && (e.name || '').toLowerCase() === v.name.trim().toLowerCase());
        return dup ? 'Taka konkurencja już istnieje' : '';
      },
    ],
  }));
  const v = f.values;
  const used = item ? state.results.filter((r) => r.eventId === item.id).length : 0;

  const onSave = () => {
    if (!f.check()) return false;
    const base = `${Number(v.distance)}${v.stroke}`;
    const taken = state.customEvents.some((e) => e.id === base);
    const id = item?.id ?? (v.name.trim() || taken ? `${base}_${Date.now().toString(36)}` : base);
    save('customEvents', { ...(item || {}), id, distance: Number(v.distance), stroke: v.stroke, name: v.name.trim(), custom: true });
    ui.toast(isNew ? 'Dodano konkurencję' : 'Zapisano');
    return true;
  };

  const onDelete = async () => {
    if (used) return ui.toast(`Najpierw usuń wyniki z tej konkurencji (${used})`, { error: true });
    if (state.profile.mainEventId === item.id || state.goals.some((g) => g.eventId === item.id)) return ui.toast('Ta konkurencja jest używana w profilu lub w celu', { error: true });
    if (await deleteRecord('customEvents', item.id, { title: 'Usunąć konkurencję?' })) onClose();
  };

  return (
    <Sheet dirty={f.dirty} title={isNew ? 'Nowa konkurencja' : 'Konkurencja'} onClose={onClose} onSave={onSave} saveLabel={isNew ? 'Dodaj' : 'Zapisz'}>
      <FGroup title="Konkurencja" note={`Podgląd: ${eventName({ distance: Number(v.distance) || 0, stroke: v.stroke, name: v.name.trim() })}`}>
        <NumberField label="Dystans" suffix="m" error={f.errors.distance} {...f.bind('distance')} />
        <SelectField label="Styl" options={STROKES.map((s) => ({ value: s.id, label: s.label }))} {...f.bind('stroke')} />
        <TextField label="Własna nazwa" placeholder="opcjonalnie" {...f.bind('name')} />
      </FGroup>
      {!isNew && (
        <div style={{ marginTop: 26 }}>
          <Button variant="danger tinted" className="block" icon="Trash2" onClick={onDelete}>
            Usuń konkurencję
          </Button>
        </div>
      )}
    </Sheet>
  );
}
