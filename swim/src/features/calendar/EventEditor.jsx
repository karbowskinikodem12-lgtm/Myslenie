import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Sheet } from '../../components/Sheet.jsx';
import { DateField, FBlock, FGroup, NumberField, TextAreaField, TextField, useForm } from '../../components/Form.jsx';
import { Segmented, Button } from '../../components/ui.jsx';
import { rules, toNumber } from '../../lib/validation.js';
import { addDays, parseDate, plural, today } from '../../lib/dates.js';
import { repeatDates } from '../../data/trainingOps.js';
import { uid } from '../../lib/id.js';
import { useDeleteRecord } from '../training/actions.js';

/** Rest days and other calendar entries that are not trainings or competitions. */
export function EventEditor({ item, defaults = {}, onClose }) {
  const { saveMany } = useStore();
  const deleteRecord = useDeleteRecord();
  const ui = useUI();
  const isNew = !item;
  const f = useForm(
    {
      type: item?.type ?? defaults.type ?? 'rest',
      title: item?.title ?? '',
      date: item?.date ?? defaults.date ?? today(),
      endDate: item?.endDate ?? '',
      repeat: 'no',
      repeatUntil: addDays(item?.date ?? defaults.date ?? today(), 56),
      time: item?.time ?? defaults.time ?? '',
      durationMin: String(item?.durationMin ?? ''),
      notes: item?.notes ?? '',
    },
    (v) => ({
      date: [rules.required(), rules.date()],
      endDate: [rules.date(), rules.after((x) => x.date), (d) => (d && v.repeat !== 'no' ? 'Wydarzenia kilkudniowego nie można powtarzać' : '')],
      repeatUntil: v.repeat === 'no' ? [] : [rules.required('Podaj datę końca'), rules.date(), (d) => (d && d <= v.date ? 'Koniec musi być po dacie wydarzenia' : '')],
      time: [rules.time()],
      durationMin: [rules.number({ min: 0, max: 1440 })],
      title: v.type === 'other' ? [rules.required('Podaj nazwę wydarzenia')] : [],
    }),
  );
  const v = f.values;

  const repeats = !isNew || v.repeat === 'no' ? [] : repeatDates({ date: v.date, days: [(parseDate(v.date)?.getDay() + 6) % 7], everyWeeks: Number(v.repeat), until: v.repeatUntil });

  const onSave = () => {
    if (!f.check()) return false;
    const multi = v.endDate && v.endDate > v.date;
    const event = { ...(item || {}), id: item?.id ?? uid('evt'), type: v.type, title: v.title.trim(), date: v.date, endDate: multi ? v.endDate : '', time: multi ? '' : v.time, durationMin: multi ? null : toNumber(v.durationMin), notes: v.notes.trim() };
    const { createdAt, updatedAt, ...plan } = event;
    saveMany('events', [event, ...repeats.map((date) => ({ ...plan, id: uid('evt'), date }))]);
    ui.toast(repeats.length ? `Dodano ${repeats.length + 1} ${plural(repeats.length + 1, ['wydarzenie', 'wydarzenia', 'wydarzeń'])}` : isNew ? 'Dodano do kalendarza' : 'Zapisano');
    return true;
  };

  const onDelete = async () => {
    if (await deleteRecord('events', item.id, { title: 'Usunąć wydarzenie?' })) onClose();
  };

  return (
    <Sheet dirty={f.dirty} title={isNew ? 'Nowe wydarzenie' : 'Wydarzenie'} onClose={onClose} onSave={onSave} saveLabel={isNew ? 'Dodaj' : 'Zapisz'}>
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
        <TextField label="Nazwa" placeholder={v.type === 'rest' ? 'Dzień wolny' : 'np. Zgrupowanie, badania, egzamin'} error={f.errors.title} {...f.bind('title')} />
        <DateField label="Data" error={f.errors.date} {...f.bind('date')} />
        <DateField label="Koniec (kilka dni)" error={f.errors.endDate} {...f.bind('endDate')} />
        {!(v.endDate && v.endDate > v.date) && <DateField label="Godzina" type="time" error={f.errors.time} {...f.bind('time')} />}
        {v.time && !(v.endDate && v.endDate > v.date) && <NumberField label="Czas trwania" suffix="min" error={f.errors.durationMin} {...f.bind('durationMin')} />}
      </FGroup>
      <FGroup>
        <TextAreaField label="Notatki" placeholder="opcjonalnie" {...f.bind('notes')} />
      </FGroup>
      {isNew && (
        <FGroup title="Powtarzanie">
          <FBlock>
            <Segmented
              value={v.repeat}
              onChange={(x) => f.set('repeat', x)}
              options={[
                { value: 'no', label: 'Nie' },
                { value: '1', label: 'Co tydzień' },
                { value: '2', label: 'Co 2 tyg.' },
              ]}
              ariaLabel="Powtarzanie"
            />
          </FBlock>
          {v.repeat !== 'no' && <DateField label="Do dnia" error={f.errors.repeatUntil} {...f.bind('repeatUntil')} />}
        </FGroup>
      )}
      {repeats.length > 0 && <div className="fgroup-note">Dojdzie jeszcze {repeats.length} {plural(repeats.length, ['termin', 'terminy', 'terminów'])}.</div>}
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
