import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Sheet } from '../../components/Sheet.jsx';
import { DateField, FBlock, FGroup, useForm } from '../../components/Form.jsx';
import { Chip } from '../../components/ui.jsx';
import { rules } from '../../lib/validation.js';
import { addDays, capitalize, formatDate, today } from '../../lib/dates.js';
import { applyToSeries } from '../../data/trainingOps.js';
import { trainingTitle } from '../shared.jsx';
import { trainingsWord, useSeriesScope } from './actions.js';

/** Moves a session to another day or hour; the plan and the journal stay with it. */
export function RescheduleSheet({ item, onClose }) {
  const { state, saveMany } = useStore();
  const ui = useUI();
  const ask = useSeriesScope();
  const f = useForm({ date: item.date, time: item.time ?? '' }, { date: [rules.required('Podaj datę'), rules.date(), (d) => (item.status === 'done' && d > today() ? 'Wykonany trening nie może mieć przyszłej daty' : '')], time: [rules.time()] });
  const v = f.values;
  const sameDay = state.trainings.filter((t) => t.id !== item.id && t.date === v.date && t.status !== 'cancelled' && t.status !== 'postponed');

  const onSave = async () => {
    if (!f.check()) return false;
    if (!f.dirty) return true;
    const next = { ...item, date: v.date, time: v.time };
    const { later, cancelled } = await ask(item, 'Zmienić termin');
    if (cancelled) return false;
    saveMany('trainings', [next, ...applyToSeries(item, next, later).map((x, i) => ({ ...later[i], date: x.date, time: x.time }))]);
    ui.toast(later.length ? `Przeniesiono ${trainingsWord(later.length + 1)}` : `Przeniesiono na ${formatDate(v.date, 'short')}${v.time ? `, ${v.time}` : ''}`);
    return true;
  };

  return (
    <Sheet dirty={f.dirty} title="Zmień termin" onClose={onClose} onSave={onSave} saveLabel="Przenieś">
      <div className="t-subhead muted" style={{ padding: '2px 4px 4px', textAlign: 'center' }}>
        {trainingTitle(item)} · teraz {formatDate(item.date, 'long')}
        {item.time ? `, ${item.time}` : ''}
      </div>
      <FGroup title="Nowy termin">
        <FBlock>
          <div className="chips">
            {[[-1, 'Dzień wcześniej'], [1, 'Dzień później'], [7, 'Tydzień później']].map(([n, l]) => (
              <Chip key={n} on={v.date === addDays(item.date, n)} onClick={() => f.set('date', addDays(item.date, n))}>
                {l}
              </Chip>
            ))}
          </div>
        </FBlock>
        <DateField label="Data" error={f.errors.date} {...f.bind('date')} />
        <DateField label="Godzina" type="time" error={f.errors.time} {...f.bind('time')} />
      </FGroup>
      <div className="fgroup-note">
        {sameDay.length > 0 && `${capitalize(formatDate(v.date, 'long'))} masz już: ${sameDay.map((t) => `${trainingTitle(t)}${t.time ? ` ${t.time}` : ''}`).join(', ')}. `}
        Jeśli to klub przełożył zajęcia i chcesz zachować ślad w statystykach, użyj statusu „Przełożony”.
      </div>
    </Sheet>
  );
}
