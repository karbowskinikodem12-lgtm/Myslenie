import { DateField, FBlock, SwitchField, TextField } from '../../components/Form.jsx';
import { Chip } from '../../components/ui.jsx';
import { MISSED_REASONS, TRAINING_STATUS } from '../../data/constants.js';
import { rules } from '../../lib/validation.js';
import { today } from '../../lib/dates.js';

/** Validation shared by the quick status sheet and the full editor. */
export const statusRules = (v, date) => ({
  status: [(s) => (s === 'done' && date > today() ? 'Trening z przyszłą datą nie może być jeszcze wykonany' : '')],
  missedReason: v.status === 'missed' ? [rules.required('Wybierz powód')] : [],
  postponedTo: v.status === 'postponed' ? [rules.required('Podaj nowy termin'), rules.date(), (d) => (d === date && v.postponedTime === v.time ? 'Nowy termin jest taki sam jak obecny' : '')] : [],
  postponedTime: [rules.time()],
});

export const statusValues = (item) => ({
  missedReason: item?.missedReason ?? '',
  statusNote: item?.statusNote ?? '',
  postponedTo: item?.postponedTo ?? '',
  postponedTime: item?.postponedTime || item?.time || '',
  createReplacement: true,
});

/** Only the details that belong to the chosen status are kept. */
export const statusRecord = (v) => ({
  status: v.status,
  missedReason: v.status === 'missed' ? v.missedReason : '',
  statusNote: ['missed', 'cancelled', 'postponed'].includes(v.status) ? v.statusNote.trim() : '',
  postponedTo: v.status === 'postponed' ? v.postponedTo : '',
  postponedTime: v.status === 'postponed' ? v.postponedTime : '',
});

export function StatusFields({ f, hasReplacement }) {
  const v = f.values;
  return (
    <>
      <FBlock error={f.errors.status}>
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
          {!hasReplacement && <SwitchField label="Dodaj trening w nowym terminie" checked={v.createReplacement} onChange={(x) => f.set('createReplacement', x)} />}
        </>
      )}
      {['missed', 'cancelled', 'postponed'].includes(v.status) && <TextField label="Uwagi" placeholder="opcjonalnie" {...f.bind('statusNote')} />}
    </>
  );
}

export function statusNote(status, hasReplacement, wasPostponed) {
  if (wasPostponed && hasReplacement && status !== 'postponed') return 'Zaplanowany trening w nowym terminie zostanie usunięty, żeby ta sama jednostka nie liczyła się dwa razy.';
  if (status === 'cancelled') return 'Odwołanie przez klub nie jest Twoją nieobecnością i nie obniża frekwencji.';
  if (status === 'missed') return 'Nieobecność liczy się do frekwencji. Nie musisz jej nadrabiać.';
  if (status === 'postponed') return 'Przełożony trening nie wlicza się do frekwencji – liczy się ten w nowym terminie.';
  return '';
}
