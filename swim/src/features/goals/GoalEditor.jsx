import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { useDeleteRecord } from '../training/actions.js';
import { Sheet } from '../../components/Sheet.jsx';
import { DateField, FBlock, FGroup, FRow, NumberField, SelectField, SwimTimeField, SwitchField, TextAreaField, TextField, useForm } from '../../components/Form.jsx';
import { Chip, Segmented, Button } from '../../components/ui.jsx';
import { eventName, GOAL_METRICS, GOAL_STATUS, GOAL_TYPES } from '../../data/constants.js';
import { allEvents, currentSeason } from '../../data/schema.js';
import { rules, toNumber } from '../../lib/validation.js';
import { formatSwimTime, parseSwimTime } from '../../lib/time.js';
import { personalBests, resultKey } from '../../lib/stats.js';
import { today, formatDate } from '../../lib/dates.js';

const DEFAULT_METRIC = { time: 'time', consistency: 'attendance', monthly: 'monthDistance' };

export function GoalEditor({ item, defaults = {}, onClose }) {
  const { state, save } = useStore();
  const deleteRecord = useDeleteRecord();
  const ui = useUI();
  const isNew = !item;
  const events = allEvents(state);
  const season = currentSeason(state);
  const type0 = item?.type ?? defaults.type ?? 'season';

  const f = useForm(
    {
      type: type0,
      title: item?.title ?? '',
      description: item?.description ?? '',
      deadline: item?.deadline ?? defaults.deadline ?? season.endDate,
      status: item?.status ?? 'active',
      isMain: item?.isMain ?? (isNew && !state.goals.some((g) => g.isMain) && type0 === 'season'),
      metric: item?.metric ?? DEFAULT_METRIC[type0] ?? 'manual',
      progress: item?.progress ?? 0,
      currentState: item?.currentState ?? '',
      eventId: item?.eventId ?? state.profile.mainEventId,
      pool: item?.pool ?? state.profile.mainPool ?? 50,
      target: item?.targetMs ? formatSwimTime(item.targetMs) : '',
      baseline: item?.baselineMs ? formatSwimTime(item.baselineMs) : '',
      targetValue: String(item?.targetValue ?? ''),
      month: item?.month ?? today().slice(0, 7),
      seasonId: item?.seasonId ?? season.id,
      competitionId: item?.competitionId ?? defaults.competitionId ?? '',
    },
    (v) => ({
      title: [rules.required('Podaj nazwę celu'), rules.maxLength(140)],
      deadline: [rules.date()],
      target: v.metric === 'time' ? [rules.required('Podaj czas docelowy'), rules.swimTime()] : [],
      baseline: v.metric === 'time' ? [rules.swimTime(), (x) => (x && v.target && parseSwimTime(x) <= parseSwimTime(v.target) ? 'Czas wyjściowy musi być wolniejszy od celu' : '')] : [],
      targetValue:
        v.metric === 'attendance'
          ? [rules.required('Podaj docelową frekwencję'), rules.number({ min: 1, max: 100 })]
          : v.metric === 'monthDistance'
            ? [rules.required('Podaj liczbę km'), rules.number({ min: 1, max: 2000 })]
            : v.metric === 'monthSessions'
              ? [rules.required('Podaj liczbę treningów'), rules.number({ min: 1, max: 200, integer: true })]
              : [],
      month: ['monthDistance', 'monthSessions'].includes(v.metric) ? [rules.required('Wybierz miesiąc')] : [],
    }),
  );
  const v = f.values;
  const pb = personalBests(state.results).get(resultKey(v.eventId, Number(v.pool)));

  const onSave = () => {
    if (!f.check()) return false;
    const goal = {
      ...(item || {}),
      type: v.type,
      title: v.title.trim(),
      description: v.description.trim(),
      deadline: v.deadline,
      status: v.status,
      isMain: v.isMain,
      metric: v.metric,
      progress: Number(v.progress) || 0,
      currentState: v.currentState.trim(),
      competitionId: v.competitionId,
      eventId: v.metric === 'time' ? v.eventId : '',
      pool: v.metric === 'time' ? Number(v.pool) : null,
      targetMs: v.metric === 'time' ? parseSwimTime(v.target) : null,
      baselineMs: v.metric === 'time' ? parseSwimTime(v.baseline) ?? pb?.timeMs ?? null : null,
      targetValue: ['attendance', 'monthDistance', 'monthSessions'].includes(v.metric) ? toNumber(v.targetValue) : null,
      month: ['monthDistance', 'monthSessions'].includes(v.metric) ? v.month : '',
      seasonId: v.metric === 'attendance' ? v.seasonId : '',
      achievedAt: v.status === 'achieved' ? item?.achievedAt || today() : '',
    };
    const saved = save('goals', goal);
    if (v.isMain) state.goals.filter((g) => g.isMain && g.id !== saved.id).forEach((g) => save('goals', { ...g, isMain: false }));
    ui.toast(v.status === 'achieved' && item?.status !== 'achieved' ? 'Cel osiągnięty! 🎯' : isNew ? 'Dodano cel' : 'Zapisano');
    return true;
  };

  const onDelete = async () => {
    if (await deleteRecord('goals', item.id, { title: 'Usunąć cel?', done: 'Usunięto cel' })) onClose();
  };

  return (
    <Sheet dirty={f.dirty} title={isNew ? 'Nowy cel' : 'Edytuj cel'} onClose={onClose} onSave={onSave} saveLabel={isNew ? 'Dodaj' : 'Zapisz'}>
      <FGroup title="Rodzaj celu">
        <FBlock>
          <div className="chips">
            {GOAL_TYPES.map((t) => (
              <Chip key={t.id} on={v.type === t.id} onClick={() => f.setMany({ type: t.id, metric: isNew ? DEFAULT_METRIC[t.id] ?? 'manual' : v.metric })}>
                {t.label}
              </Chip>
            ))}
          </div>
        </FBlock>
      </FGroup>

      <FGroup title="Cel">
        <TextField
          label="Nazwa"
          placeholder={v.type === 'time' ? 'np. 200 m motylkowym poniżej 2:05' : v.type === 'technique' ? 'np. 7 kopnięć pod wodą po nawrocie' : 'np. Poprawa rekordu na 200 m mot.'}
          error={f.errors.title}
          autoFocus={isNew}
          {...f.bind('title')}
        />
        <DateField label="Termin" error={f.errors.deadline} {...f.bind('deadline')} />
        <SelectField label="Status" options={Object.entries(GOAL_STATUS).map(([id, s]) => ({ value: id, label: s.label }))} {...f.bind('status')} />
        <SwitchField label="Główny cel sezonu" sub="Wyświetlany na pulpicie" checked={v.isMain} onChange={(x) => f.set('isMain', x)} />
        {(v.type === 'competition' || v.competitionId) && (
          <SelectField
            label="Zawody"
            placeholder="Wybierz zawody"
            options={[...state.competitions].sort((a, b) => a.startDate.localeCompare(b.startDate)).map((c) => ({ value: c.id, label: `${c.name} · ${formatDate(c.startDate, 'short')}` }))}
            {...f.bind('competitionId')}
          />
        )}
        <TextAreaField label="Opis" placeholder="Dlaczego ten cel jest ważny, jak go osiągnę?" rows={2} {...f.bind('description')} />
      </FGroup>

      <FGroup title="Pomiar realizacji">
        <SelectField label="Mierzony" options={GOAL_METRICS.map((m) => ({ value: m.id, label: m.label }))} {...f.bind('metric')} />
        {v.metric === 'time' && (
          <>
            <SelectField label="Konkurencja" options={events.map((e) => ({ value: e.id, label: eventName(e) }))} {...f.bind('eventId')} />
            <FRow label="Basen">
              <Segmented value={Number(v.pool)} onChange={(x) => f.set('pool', x)} options={[{ value: 25, label: '25 m' }, { value: 50, label: '50 m' }]} style={{ width: 150 }} />
            </FRow>
            <SwimTimeField label="Czas docelowy" placeholder="2:05.00" error={f.errors.target} {...f.bind('target')} />
            <SwimTimeField hint={false} label="Czas wyjściowy" placeholder={pb ? formatSwimTime(pb.timeMs) : 'np. 2:09.50'} error={f.errors.baseline} {...f.bind('baseline')} />
          </>
        )}
        {v.metric === 'attendance' && (
          <>
            <NumberField label="Docelowa frekwencja" suffix="%" error={f.errors.targetValue} {...f.bind('targetValue')} />
            <SelectField label="Sezon" options={state.seasons.map((s) => ({ value: s.id, label: s.name }))} {...f.bind('seasonId')} />
          </>
        )}
        {(v.metric === 'monthDistance' || v.metric === 'monthSessions') && (
          <>
            <FRow label="Miesiąc" error={f.errors.month}>
              <input className="input" type="month" {...f.bind('month')} />
            </FRow>
            <NumberField label={v.metric === 'monthDistance' ? 'Cel' : 'Liczba treningów'} suffix={v.metric === 'monthDistance' ? 'km' : ''} decimal error={f.errors.targetValue} {...f.bind('targetValue')} />
          </>
        )}
        {v.metric === 'manual' && (
          <FBlock label={`Poziom realizacji: ${v.progress}%`}>
            <input className="range" type="range" min="0" max="100" step="5" value={v.progress} onChange={(e) => f.set('progress', Number(e.target.value))} style={{ '--p': `${v.progress}%` }} aria-label="Poziom realizacji" />
          </FBlock>
        )}
        <TextField label="Aktualny stan" placeholder="np. 6 kopnięć, stabilnie" {...f.bind('currentState')} />
      </FGroup>
      <div className="fgroup-note">
        {v.metric === 'time'
          ? `Postęp liczy się automatycznie od czasu wyjściowego do celu na podstawie Twojego rekordu${pb ? ` (obecnie ${formatSwimTime(pb.timeMs)})` : ''}.`
          : v.metric === 'manual'
            ? 'Przesuń suwak, gdy zbliżysz się do celu.'
            : 'Postęp liczy się automatycznie z zapisanych treningów.'}
      </div>

      {!isNew && (
        <div style={{ marginTop: 26 }}>
          <Button variant="danger tinted" className="block" icon="Trash2" onClick={onDelete}>
            Usuń cel
          </Button>
        </div>
      )}
    </Sheet>
  );
}
