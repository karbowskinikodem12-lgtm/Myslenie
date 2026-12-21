import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Sheet } from '../../components/Sheet.jsx';
import { DateField, FBlock, FGroup, NumberField, SwitchField, TextField, useForm } from '../../components/Form.jsx';
import { Chip } from '../../components/ui.jsx';
import { MISSED_REASONS, TRAINING_STATUS } from '../../data/constants.js';
import { rules, toNumber } from '../../lib/validation.js';
import { uid } from '../../lib/id.js';
import { trainingTitle } from '../shared.jsx';
import { formatDate } from '../../lib/dates.js';

/** Quick status change: done / missed (with reason) / cancelled by club / postponed. */
export function StatusEditor({ item, initialStatus, onClose }) {
  const { save } = useStore();
  const ui = useUI();
  const f = useForm(
    {
      status: initialStatus ?? (item.status === 'planned' ? 'done' : item.status),
      missedReason: item.missedReason ?? '',
      statusNote: item.statusNote ?? '',
      postponedTo: item.postponedTo ?? '',
      postponedTime: item.postponedTime ?? item.time ?? '',
      createReplacement: true,
      actualDistance: String(item.swim?.actualDistance ?? item.swim?.plannedDistance ?? ''),
    },
    (v) => ({
      missedReason: v.status === 'missed' ? [rules.required('Wybierz powód')] : [],
      postponedTo: v.status === 'postponed' ? [rules.required('Podaj nowy termin'), rules.date()] : [],
      postponedTime: [rules.time()],
      actualDistance: [rules.number({ min: 0, max: 30000, integer: true })],
    }),
  );
  const v = f.values;

  const onSave = () => {
    if (!f.check()) return false;
    const next = {
      ...item,
      status: v.status,
      missedReason: v.status === 'missed' ? v.missedReason : '',
      statusNote: v.status === 'done' || v.status === 'planned' ? '' : v.statusNote.trim(),
      postponedTo: v.status === 'postponed' ? v.postponedTo : '',
      postponedTime: v.status === 'postponed' ? v.postponedTime : '',
    };
    if (item.kind === 'swim' && v.status === 'done') next.swim = { ...item.swim, actualDistance: toNumber(v.actualDistance) };
    save('trainings', next);
    if (v.status === 'postponed' && v.createReplacement && item.status !== 'postponed') {
      save('trainings', {
        ...item,
        id: uid('tra'),
        date: v.postponedTo,
        time: v.postponedTime || item.time,
        status: 'planned',
        postponedFrom: item.id,
        missedReason: '',
        statusNote: '',
        swim: item.swim ? { ...item.swim, actualDistance: null } : undefined,
        createdAt: undefined,
      });
    }
    ui.toast(`Status: ${TRAINING_STATUS[v.status].label}`);
    return true;
  };

  return (
    <Sheet title="Status treningu" onClose={onClose} onSave={onSave}>
      <div className="t-subhead muted" style={{ padding: '2px 4px 4px', textAlign: 'center' }}>
        {trainingTitle(item)} · {formatDate(item.date, 'long')}
        {item.time ? `, ${item.time}` : ''}
      </div>
      <FGroup title="Co się stało?">
        <FBlock>
          <div className="chips">
            {Object.entries(TRAINING_STATUS).map(([id, s]) => (
              <Chip key={id} on={v.status === id} color={s.color} onClick={() => f.set('status', id)}>
                {s.label}
              </Chip>
            ))}
          </div>
        </FBlock>
        {v.status === 'done' && item.kind === 'swim' && <NumberField label="Dystans wykonany" suffix="m" error={f.errors.actualDistance} {...f.bind('actualDistance')} />}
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
            <DateField label="Godzina" type="time" error={f.errors.postponedTime} {...f.bind('postponedTime')} />
            {item.status !== 'postponed' && <SwitchField label="Dodaj trening w nowym terminie" checked={v.createReplacement} onChange={(x) => f.set('createReplacement', x)} />}
          </>
        )}
        {['missed', 'cancelled', 'postponed'].includes(v.status) && <TextField label="Uwagi" placeholder="opcjonalnie" {...f.bind('statusNote')} />}
      </FGroup>
      <div className="fgroup-note">
        {v.status === 'cancelled'
          ? 'Odwołanie przez klub nie jest Twoją nieobecnością i nie obniża frekwencji.'
          : v.status === 'missed'
            ? 'Nieobecność liczy się do frekwencji. Nie musisz jej nadrabiać.'
            : v.status === 'postponed'
              ? 'Przełożony trening nie wlicza się do frekwencji – liczy się ten w nowym terminie.'
              : 'Po zapisaniu możesz uzupełnić dziennik: samopoczucie, zmęczenie, notatki.'}
      </div>
    </Sheet>
  );
}
