import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Sheet } from '../../components/Sheet.jsx';
import { DateField, FBlock, FGroup, FRow, TextAreaField, TextField, useForm } from '../../components/Form.jsx';
import { Segmented, Button, Chip } from '../../components/ui.jsx';
import { COMPETITION_PRIORITY } from '../../data/constants.js';
import { rules } from '../../lib/validation.js';
import { today } from '../../lib/dates.js';
import { navigate } from '../../router.jsx';

export function CompetitionEditor({ item, defaults = {}, onClose }) {
  const { save, remove, state } = useStore();
  const ui = useUI();
  const isNew = !item;
  const f = useForm(
    {
      name: item?.name ?? '',
      city: item?.city ?? '',
      venue: item?.venue ?? '',
      startDate: item?.startDate ?? defaults.startDate ?? today(),
      endDate: item?.endDate ?? '',
      startTime: item?.startTime ?? '',
      poolLength: item?.poolLength ?? 50,
      priority: item?.priority ?? 'normal',
      notes: item?.notes ?? '',
    },
    {
      name: [rules.required('Podaj nazwę zawodów'), rules.maxLength(120)],
      startDate: [rules.required('Podaj datę'), rules.date()],
      endDate: [rules.date(), rules.after((v) => v.startDate)],
      startTime: [rules.time()],
    },
  );
  const v = f.values;

  const onSave = () => {
    if (!f.check()) return false;
    const saved = save('competitions', { ...(item || {}), ...v, name: v.name.trim(), city: v.city.trim(), venue: v.venue.trim(), notes: v.notes.trim(), poolLength: Number(v.poolLength), endDate: v.endDate && v.endDate !== v.startDate ? v.endDate : '' });
    // Keep the pool length of linked starts in sync.
    if (item && Number(item.poolLength) !== Number(v.poolLength)) {
      state.results.filter((r) => r.competitionId === item.id).forEach((r) => save('results', { ...r, pool: Number(v.poolLength) }));
    }
    ui.toast(isNew ? 'Dodano zawody' : 'Zapisano');
    if (isNew) setTimeout(() => navigate(`/zawody/${saved.id}`), 250);
    return true;
  };

  const onDelete = async () => {
    const n = state.results.filter((r) => r.competitionId === item.id).length;
    if (!(await ui.confirm({ title: 'Usunąć zawody?', message: n ? `Usunięte zostaną też ${n} starty i wyniki z tych zawodów.` : 'Tej operacji nie można cofnąć.' }))) return;
    remove('competitions', item.id);
    ui.toast('Usunięto zawody');
    onClose();
    navigate('/zawody');
  };

  return (
    <Sheet title={isNew ? 'Nowe zawody' : 'Edytuj zawody'} onClose={onClose} onSave={onSave} saveLabel={isNew ? 'Dodaj' : 'Zapisz'}>
      <FGroup title="Zawody">
        <TextField label="Nazwa" placeholder="np. Mistrzostwa Polski Juniorów" error={f.errors.name} autoFocus={isNew} {...f.bind('name')} />
        <TextField label="Miasto" placeholder="np. Lublin" {...f.bind('city')} />
        <TextField label="Obiekt" placeholder="np. Aqua Lublin" {...f.bind('venue')} />
        <FRow label="Basen">
          <Segmented value={Number(v.poolLength)} onChange={(x) => f.set('poolLength', x)} options={[{ value: 25, label: '25 m' }, { value: 50, label: '50 m' }]} style={{ width: 150 }} />
        </FRow>
      </FGroup>
      <FGroup title="Termin">
        <DateField label="Początek" error={f.errors.startDate} {...f.bind('startDate')} />
        <DateField label="Koniec (opcjonalnie)" error={f.errors.endDate} {...f.bind('endDate')} />
        <DateField label="Start bloku" type="time" error={f.errors.startTime} {...f.bind('startTime')} />
      </FGroup>
      <div className="fgroup-note">Godziny poszczególnych startów dodasz w szczegółach zawodów.</div>
      <FGroup title="Ranga">
        <FBlock>
          <div className="chips">
            {Object.entries(COMPETITION_PRIORITY).map(([id, p]) => (
              <Chip key={id} on={v.priority === id} color={p.color} onClick={() => f.set('priority', id)}>
                {p.label}
              </Chip>
            ))}
          </div>
        </FBlock>
      </FGroup>
      <div className="fgroup-note">Najważniejsze zawody sezonu są wyróżnione na pulpicie i w kalendarzu, a ważne trafiają do Historii kariery.</div>
      <FGroup>
        <TextAreaField label="Notatki" placeholder="Minima, cele, logistyka…" {...f.bind('notes')} />
      </FGroup>
      {!isNew && (
        <div style={{ marginTop: 26 }}>
          <Button variant="danger tinted" className="block" icon="Trash2" onClick={onDelete}>
            Usuń zawody
          </Button>
        </div>
      )}
    </Sheet>
  );
}
