import { useMemo } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { useDeleteRecord } from '../training/actions.js';
import { Sheet } from '../../components/Sheet.jsx';
import { DateField, FGroup, FRow, NumberField, SelectField, SwimTimeField, SwitchField, TextAreaField, TextField, useForm } from '../../components/Form.jsx';
import { Segmented, Button, Notice } from '../../components/ui.jsx';
import { eventName, ROUNDS } from '../../data/constants.js';
import { allEvents } from '../../data/schema.js';
import { rules, toNumber } from '../../lib/validation.js';
import { formatSwimTime, parseSwimTime } from '../../lib/time.js';
import { competitionEnd, personalBests, resultKey } from '../../lib/stats.js';
import { today, formatDate } from '../../lib/dates.js';

/** A start at a competition (with or without a time yet) or a standalone result (time trial). */
export function ResultEditor({ item, defaults = {}, onClose }) {
  const { state, save } = useStore();
  const deleteRecord = useDeleteRecord();
  const ui = useUI();
  const isNew = !item;
  const events = allEvents(state);
  const comp0 = state.competitions.find((c) => c.id === (item?.competitionId ?? defaults.competitionId));

  const f = useForm(
    {
      competitionId: item?.competitionId ?? defaults.competitionId ?? '',
      competitionName: item?.competitionName ?? '',
      eventId: item?.eventId ?? defaults.eventId ?? state.profile.mainEventId ?? events[0].id,
      pool: item?.pool ?? defaults.pool ?? comp0?.poolLength ?? state.profile.mainPool ?? 50,
      date: item?.date ?? defaults.date ?? comp0?.startDate ?? today(),
      startTime: item?.startTime ?? '',
      round: item?.round ?? 'heat',
      time: item?.timeMs ? formatSwimTime(item.timeMs) : '',
      place: item?.place != null ? String(item.place) : '',
      reaction: String(item?.reaction ?? ''),
      dq: !!item?.dq,
      countsForPB: item?.countsForPB !== false,
      notes: item?.notes ?? '',
    },
    (v) => ({
      eventId: [rules.required('Wybierz konkurencję')],
      date: [rules.required('Podaj datę'), rules.date()],
      startTime: [rules.time()],
      time: [(x) => (x && v.date > today() ? 'Wynik nie może mieć przyszłej daty – zapisz na razie sam start' : ''), rules.swimTime(), ...(v.competitionId ? [] : [rules.required('Podaj czas')])],
      place: [rules.number({ min: 1, max: 999, integer: true })],
    }),
  );
  const v = f.values;
  const comp = state.competitions.find((c) => c.id === v.competitionId);

  const pbInfo = useMemo(() => {
    const ms = parseSwimTime(v.time);
    if (!ms || v.dq || !v.countsForPB) return null;
    const others = state.results.filter((r) => r.id !== item?.id);
    const pb = personalBests(others).get(resultKey(v.eventId, Number(v.pool)));
    if (!pb) return { first: true };
    if (ms < pb.timeMs) return { better: true, prev: pb };
    return { prev: pb, diff: ms - pb.timeMs };
  }, [v.time, v.eventId, v.pool, v.dq, v.countsForPB, v.date, state.results, item]);

  const onSave = () => {
    if (!f.check()) return false;
    const timeMs = parseSwimTime(v.time);
    save('results', {
      ...(item || {}),
      competitionId: v.competitionId,
      competitionName: v.competitionId ? '' : v.competitionName.trim(),
      eventId: v.eventId,
      pool: Number(v.pool),
      date: v.date,
      startTime: v.startTime,
      round: v.round,
      timeMs: timeMs ?? null,
      place: toNumber(v.place),
      reaction: v.reaction.trim(),
      dq: v.dq,
      countsForPB: v.countsForPB,
      notes: v.notes.trim(),
    });
    ui.toast(pbInfo?.better ? 'Nowy rekord życiowy! 🎉' : isNew ? (timeMs ? 'Dodano wynik' : 'Dodano start') : 'Zapisano', { icon: pbInfo?.better ? 'Zap' : undefined });
    return true;
  };

  const onDelete = async () => {
    if (await deleteRecord('results', item.id, { title: 'Usunąć ten start / wynik?', done: 'Usunięto' })) onClose();
  };

  const eventOptions = events.map((e) => ({ value: e.id, label: eventName(e) }));

  return (
    <Sheet dirty={f.dirty} title={isNew ? (v.competitionId ? 'Nowy start' : 'Nowy wynik') : 'Edytuj wynik'} onClose={onClose} onSave={onSave} saveLabel={isNew ? 'Dodaj' : 'Zapisz'}>
      <FGroup title="Konkurencja">
        <SelectField label="Konkurencja" error={f.errors.eventId} options={eventOptions} {...f.bind('eventId')} />
        <FRow label="Basen">
          <Segmented value={Number(v.pool)} onChange={(x) => f.set('pool', x)} options={[{ value: 25, label: '25 m' }, { value: 50, label: '50 m' }]} style={{ width: 150 }} />
        </FRow>
        <SelectField
          label="Zawody"
          value={v.competitionId}
          onChange={(e) => {
            const c = state.competitions.find((x) => x.id === e.target.value);
            f.setMany({ competitionId: e.target.value, ...(c ? { pool: c.poolLength || v.pool, date: c.startDate } : {}) });
          }}
          options={[{ value: '', label: 'Bez zawodów (sprawdzian)' }, ...[...state.competitions].sort((a, b) => b.startDate.localeCompare(a.startDate)).map((c) => ({ value: c.id, label: `${c.name} · ${formatDate(c.startDate, 'medium')}` }))]}
        />
        {!v.competitionId && <TextField label="Okazja" placeholder="np. sprawdzian klubowy" {...f.bind('competitionName')} />}
      </FGroup>

      <FGroup title="Start">
        <DateField label="Data" error={f.errors.date} {...f.bind('date')} />
        <DateField label="Godzina startu" type="time" error={f.errors.startTime} {...f.bind('startTime')} />
        <SelectField label="Runda" options={[...(item?.round === '' ? [{ value: '', label: 'Nie podano' }] : []), ...ROUNDS.map((r) => ({ value: r.id, label: r.label }))]} {...f.bind('round')} />
      </FGroup>
      {comp && (v.date < comp.startDate || v.date > competitionEnd(comp)) ? (
        <div className="fgroup-note" style={{ color: 'var(--red)' }}>Data jest poza terminem zawodów ({formatDate(comp.startDate, 'short')} – {formatDate(competitionEnd(comp), 'short')}).</div>
      ) : (
        comp?.endDate && <div className="fgroup-note">Zawody trwają {formatDate(comp.startDate, 'short')} – {formatDate(comp.endDate, 'short')}.</div>
      )}

      <FGroup title="Wynik" note={v.competitionId ? 'Czas możesz dopisać po starcie – na razie zapisz sam start z godziną.' : undefined}>
        <SwimTimeField label="Czas" placeholder="2:05.34" error={f.errors.time} {...f.bind('time')} />
        <NumberField label="Miejsce" placeholder="—" error={f.errors.place} {...f.bind('place')} />
        <TextField label="Reakcja" placeholder="np. 0.68" inputMode="decimal" {...f.bind('reaction')} />
        <SwitchField label="Dyskwalifikacja (DSQ)" checked={v.dq} onChange={(x) => f.set('dq', x)} />
        <SwitchField label="Liczy się do rekordów" sub="Wyłącz np. dla czasów z rozpływania lub sztafety" checked={v.countsForPB} onChange={(x) => f.set('countsForPB', x)} />
      </FGroup>

      {pbInfo && (
        <div style={{ marginTop: 14 }}>
          {pbInfo.first ? (
            <Notice icon="Zap" color="var(--pink)" title="Pierwszy wynik w tej konkurencji" text="Zostanie zapisany jako Twój rekord życiowy." />
          ) : pbInfo.better ? (
            <Notice icon="Zap" color="var(--pink)" title="Nowy rekord życiowy!" text={`Poprawa o ${formatSwimTime(pbInfo.prev.timeMs - parseSwimTime(v.time))} s (poprzednio ${formatSwimTime(pbInfo.prev.timeMs)}).`} />
          ) : (
            <Notice icon="Timer" color="var(--blue)" title={`Rekord: ${formatSwimTime(pbInfo.prev.timeMs)}`} text={pbInfo.diff === 0 ? 'Wyrównanie rekordu życiowego.' : `+${formatSwimTime(pbInfo.diff)} s do rekordu życiowego.`} />
          )}
        </div>
      )}

      <FGroup>
        <TextAreaField label="Notatki" placeholder="Międzyczasy, odczucia, taktyka…" {...f.bind('notes')} />
      </FGroup>
      <div className="row" style={{ justifyContent: 'center', marginTop: 10 }}>
        <Button variant="plain" size="sm" icon="Plus" onClick={() => ui.openEditor('customEvent')}>
          Dodaj własną konkurencję
        </Button>
      </div>
      {!isNew && (
        <div style={{ marginTop: 18 }}>
          <Button variant="danger tinted" className="block" icon="Trash2" onClick={onDelete}>
            Usuń
          </Button>
        </div>
      )}
    </Sheet>
  );
}
