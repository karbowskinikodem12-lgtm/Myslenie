import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Page } from '../../components/Page.jsx';
import { Card, EmptyState, IconButton, List, Row, Button, Pill } from '../../components/ui.jsx';
import { Icon } from '../../components/Icon.jsx';
import { categoryColor, MISSED_REASONS, MOODS, strokeLabel, STROKES, SWIM_BLOCKS, TRAINING_KINDS } from '../../data/constants.js';
import { addDays, capitalize, formatDate, today } from '../../lib/dates.js';
import { formatDistance, formatDuration, formatNumber, formatSwimTime } from '../../lib/time.js';
import { blocksDistance, strokeDistances, swimDistance } from '../../lib/stats.js';
import { StackBar } from '../../components/Charts.jsx';
import { freshCopy } from '../../data/trainingOps.js';
import { useDeleteTraining } from './actions.js';
import { CategoryIcon, StatusPill, trainingCategory, trainingSubLabel, trainingTitle } from '../shared.jsx';
import { goBack, navigate } from '../../router.jsx';

export function TrainingDetail({ id }) {
  const { state, save } = useStore();
  const ui = useUI();
  const deleteTraining = useDeleteTraining();
  const t = state.trainings.find((x) => x.id === id);
  const back = { href: '#/treningi', label: 'Treningi' };

  if (!t)
    return (
      <Page title="Trening" back={back}>
        <Card>
          <EmptyState icon="SearchX" title="Nie znaleziono treningu" text="Mógł zostać usunięty." />
        </Card>
      </Page>
    );

  const cat = trainingCategory(t);
  const color = categoryColor(cat);
  const replacement = state.trainings.find((x) => x.postponedFrom === t.id);
  const original = t.postponedFrom ? state.trainings.find((x) => x.id === t.postponedFrom) : null;

  const onDelete = async () => {
    if (await deleteTraining(t)) goBack('/treningi');
  };
  const schedule = t.scheduleId && state.schedules.find((s) => s.id === t.scheduleId);
  const canMove = t.status === 'planned' || t.status === 'missed';

  const more = () =>
    ui.actions({
      title: trainingTitle(t),
      actions: [
        { label: 'Edytuj', onClick: () => ui.openEditor('training', { item: t }) },
        { label: 'Zmień termin', onClick: () => ui.openEditor('reschedule', { item: t }) },
        { label: 'Zmień status', onClick: () => ui.openEditor('status', { item: t }) },
        {
          label: 'Duplikuj plan',
          onClick: () => {
            const copy = save('trainings', freshCopy(t, { date: t.date < today() ? today() : t.date }));
            ui.toast('Utworzono kopię');
            navigate(`/treningi/${copy.id}`);
            ui.openEditor('reschedule', { item: copy });
          },
        },
        { label: 'Usuń', destructive: true, onClick: onDelete },
      ],
    });

  const actions = (
    <>
      <IconButton icon="Pencil" label="Edytuj" onClick={() => ui.openEditor('training', { item: t })} />
      <IconButton icon="Ellipsis" label="Więcej" onClick={more} />
    </>
  );

  const distPlanned = t.swim?.plannedDistance;
  const distDone = t.swim?.actualDistance;

  return (
    <Page title={trainingTitle(t)} eyebrow={`${capitalize(formatDate(t.date, 'long'))}${t.time ? ` · ${t.time}` : ''}`} back={back} actions={actions}>
      <div className="stack stagger">
        <Card className="pad-lg detail-hero" style={{ '--c': color, '--i': 0 }}>
          <div className="row" style={{ marginBottom: 16 }}>
            <CategoryIcon category={cat} size={44} />
            <div className="grow">
              <div className="t-headline">{TRAINING_KINDS[t.kind].label}</div>
              <div className="t-footnote muted">{trainingSubLabel(t)}{t.swim?.pool ? ` · ${t.swim.pool}` : ''}{t.recovery?.place || t.dry?.place ? ` · ${t.recovery?.place || t.dry?.place}` : ''}</div>
            </div>
            <StatusPill status={t.status} reason={t.missedReason} />
          </div>
          <div className="metric-grid">
            <Metric label="Czas" value={t.durationMin ? formatDuration(t.durationMin) : '—'} />
            {t.kind === 'swim' && <Metric label={t.status === 'done' ? 'Dystans' : 'Plan'} value={(t.status === 'done' ? distDone : distPlanned) ? formatDistance(t.status === 'done' ? distDone : distPlanned) : '—'} sub={t.status === 'done' && !distDone ? 'uzupełnij dystans' : t.status === 'done' && distPlanned && distPlanned !== distDone ? `plan ${formatDistance(distPlanned)}` : ''} />}
            <Metric label="Kalorie" value={t.calories ? `${formatNumber(t.calories)} kcal` : '—'} />
            <Metric label="Tętno" value={t.hrAvg ? `${t.hrAvg} bpm` : '—'} sub={t.hrMax ? `maks. ${t.hrMax}` : ''} />
          </div>
        </Card>

        {canMove && (
          <Button variant="tinted" className="block" icon="CalendarClock" onClick={() => ui.openEditor('reschedule', { item: t })}>
            Zmień termin
          </Button>
        )}

        {t.status === 'planned' && (
          <Card style={{ '--i': 1 }}>
            <div className="t-subhead" style={{ fontWeight: 600, marginBottom: 10 }}>{t.date <= today() ? 'Jak poszło?' : 'Zmiana planów?'}</div>
            <div className="grid-2">
              {t.date <= today() && (
                <Button variant="tinted" color="var(--green)" icon="Check" onClick={() => ui.openEditor('status', { item: t, initialStatus: 'done' })}>
                  Wykonany
                </Button>
              )}
              <Button variant="tinted" color="var(--red)" icon="X" onClick={() => ui.openEditor('status', { item: t, initialStatus: 'missed' })}>
                Opuszczony
              </Button>
              <Button variant="tinted" color="var(--gray)" icon="Ban" onClick={() => ui.openEditor('status', { item: t, initialStatus: 'cancelled' })}>
                Odwołany
              </Button>
              <Button variant="tinted" color="var(--orange)" icon="CalendarClock" onClick={() => ui.openEditor('status', { item: t, initialStatus: 'postponed' })}>
                Przełożony
              </Button>
            </div>
          </Card>
        )}

        {(t.status === 'missed' || t.status === 'cancelled' || t.status === 'postponed') && (
          <List style={{ '--i': 1 }}>
            {t.status === 'missed' && <Row icon="UserX" iconColor="var(--red)" title="Powód nieobecności" value={MISSED_REASONS.find((r) => r.id === t.missedReason)?.label ?? 'Nie podano'} />}
            {t.status === 'cancelled' && <Row icon="Ban" iconColor="var(--gray)" title="Odwołany przez klub" value="nie wpływa na frekwencję" />}
            {t.status === 'postponed' && (
              <Row icon="CalendarClock" iconColor="var(--orange)" title="Nowy termin" value={t.postponedTo ? `${formatDate(t.postponedTo, 'medium')}${t.postponedTime ? ` ${t.postponedTime}` : ''}` : '—'} href={replacement ? `#/treningi/${replacement.id}` : undefined} />
            )}
            {t.statusNote && <Row title="Uwagi" subtitle={t.statusNote} />}
          </List>
        )}
        {original && (
          <List>
            <Row icon="History" iconColor="var(--orange)" title="Przełożony z" value={formatDate(original.date, 'medium')} href={`#/treningi/${original.id}`} />
          </List>
        )}

        {schedule && (
          <List footer="Zmiana tego treningu dotyczy tylko jednego dnia. Aby zmienić wszystkie, edytuj grafik.">
            <Row icon="Repeat" iconColor="var(--indigo)" title={schedule.name} subtitle="Stały grafik" onClick={() => ui.openEditor('schedule', { item: schedule })} />
          </List>
        )}

        {t.status === 'done' && <SessionSummary t={t} />}

        {(t.mood || t.fatigue || t.quality || t.notes || t.techniqueNotes) && (
          <Card style={{ '--i': 2 }}>
            <div className="card-head">
              <span className="label">
                <Icon name="NotebookPen" size={17} /> Dziennik
              </span>
            </div>
            <div className="grid-3" style={{ marginBottom: t.notes || t.techniqueNotes ? 14 : 0 }}>
              <Meter label="Samopoczucie" value={t.mood} max={5} color="var(--green)" text={MOODS.find((m) => m.v === Number(t.mood))?.label} />
              <Meter label="Zmęczenie" value={t.fatigue} max={10} color="var(--orange)" />
              <Meter label="Jakość" value={t.quality} max={5} color="var(--blue)" />
            </div>
            {t.notes && (
              <div className="note-block">
                <div className="t-upper muted">Notatki</div>
                <p>{t.notes}</p>
              </div>
            )}
            {t.techniqueNotes && (
              <div className="note-block">
                <div className="t-upper muted">Technika</div>
                <p>{t.techniqueNotes}</p>
              </div>
            )}
          </Card>
        )}

        {t.kind === 'swim' && <SwimPlan t={t} />}
        {t.kind === 'dry' && <DryPlan t={t} />}
        {t.milestone && (
          <List>
            <Row icon="Flag" iconColor="var(--indigo)" title="W historii kariery" subtitle={t.milestoneTitle || trainingTitle(t)} href="#/kariera" />
          </List>
        )}
        <Button variant="danger tinted" className="block" icon="Trash2" onClick={onDelete}>
          Usuń trening
        </Button>
      </div>
    </Page>
  );
}

/** Figures derived from this session, set against the athlete's own last 30 days. */
function SessionSummary({ t }) {
  const { state } = useStore();
  const min = Number(t.durationMin) || 0;
  const dist = swimDistance(t);
  const strokes = strokeDistances(t.swim?.blocks);
  const written = strokes.reduce((s, [, m]) => s + m, 0);
  const recent = state.trainings.filter((x) => x.id !== t.id && x.kind === t.kind && x.status === 'done' && x.date < t.date && x.date >= addDays(t.date, -30));
  const avg = (get) => {
    const xs = recent.map(get).filter((x) => x > 0);
    return xs.length >= 3 ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  };
  const vs = (value, mean) => (value && mean ? `${value >= mean ? '+' : '−'}${Math.abs(Math.round(((value - mean) / mean) * 100))}%` : '');
  const items = [
    dist && min && ['Średnio na 100 m', formatSwimTime(((min * 60) / dist) * 100 * 1000).replace(/\.\d+$/, ''), 'cały czas, z przerwami'],
    dist && ['Dystans wobec 30 dni', vs(dist, avg(swimDistance)) || '—', avg(swimDistance) ? `średnio ${formatDistance(Math.round(avg(swimDistance)))}` : 'za mało danych'],
    min && ['Czas wobec 30 dni', vs(min, avg((x) => Number(x.durationMin))) || '—', avg((x) => Number(x.durationMin)) ? `średnio ${formatDuration(avg((x) => Number(x.durationMin)))}` : 'za mało danych'],
    t.calories && min && ['Kalorie na godzinę', `${formatNumber((t.calories / min) * 60)} kcal`, 'z wpisanych danych'],
    t.swim?.plannedDistance && dist && ['Realizacja planu', `${Math.round((dist / t.swim.plannedDistance) * 100)}%`, `plan ${formatDistance(t.swim.plannedDistance)}`],
  ].filter(Boolean);
  if (!items.length) return null;
  return (
    <Card>
      <div className="card-head">
        <span className="label">
          <Icon name="Gauge" size={17} /> Podsumowanie jednostki
        </span>
      </div>
      <div className="metric-grid">
        {items.map(([label, value, sub]) => (
          <Metric key={label} label={label} value={value} sub={sub} />
        ))}
      </div>
      {strokes.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <div className="t-footnote muted" style={{ marginBottom: 6 }}>Rozpisane serie według stylu</div>
          <StackBar parts={strokes.map(([id, m], i) => ({ label: strokeLabel(id), value: m, color: STROKE_COLORS[i % STROKE_COLORS.length] }))} />
          <div className="legend" style={{ marginTop: 8 }}>
            {strokes.map(([id, m], i) => (
              <span key={id}>
                <i className="dot" style={{ '--c': STROKE_COLORS[i % STROKE_COLORS.length] }} />
                {strokeLabel(id)} {formatDistance(m)} ({Math.round((m / written) * 100)}%)
              </span>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

const STROKE_COLORS = ['var(--blue)', 'var(--orange)', 'var(--green)', 'var(--purple)', 'var(--pink)', 'var(--teal)', 'var(--indigo)', 'var(--gray)'];

function Metric({ label, value, sub }) {
  return (
    <div>
      <div className="t-footnote muted">{label}</div>
      <div className="metric sm">{value}</div>
      {sub && <div className="t-caption muted">{sub}</div>}
    </div>
  );
}

function Meter({ label, value, max, color, text }) {
  const v = Number(value) || 0;
  return (
    <div>
      <div className="t-footnote muted">{label}</div>
      <div className="metric sm" style={{ color: v ? color : 'var(--label-3)' }}>
        {v || '—'}
        <span className="unit">/{max}</span>
      </div>
      <div className="meter-dots">
        {Array.from({ length: max }, (_, i) => (
          <i key={i} style={{ background: i < v ? color : undefined }} />
        ))}
      </div>
      {text && <div className="t-caption muted" style={{ marginTop: 4 }}>{text}</div>}
    </div>
  );
}

function SwimPlan({ t }) {
  const blocks = t.swim?.blocks ?? [];
  const strokes = t.swim?.strokes ?? [];
  return (
    <>
      {strokes.length > 0 && (
        <div className="chips" style={{ padding: '0 2px' }}>
          {strokes.map((s) => (
            <Pill key={s} color="var(--cat-swim)">
              {STROKES.find((x) => x.id === s)?.label}
            </Pill>
          ))}
          {t.swim?.poolLength && <Pill color="var(--gray)">Basen {t.swim.poolLength} m</Pill>}
        </div>
      )}
      <Card>
        <div className="card-head">
          <span className="label">
            <Icon name="ListOrdered" size={17} /> Jednostka treningowa
          </span>
          {blocks.length > 0 && <span className="t-footnote muted num" style={{ marginLeft: 'auto' }}>{formatDistance(blocksDistance(blocks))}</span>}
        </div>
        {blocks.length === 0 ? (
          <EmptyState compact icon="ListOrdered" title="Brak rozpisanych serii" text="Edytuj trening, aby dodać rozgrzewkę, część główną, technikę i schłodzenie." />
        ) : (
          <div className="plan-blocks">
            {blocks.map((b) => (
              <div key={b.id} className="plan-block">
                <div className="row between">
                  <b>{SWIM_BLOCKS.find((x) => x.id === b.type)?.label ?? 'Część'}</b>
                  <span className="t-footnote muted num">{formatDistance(blocksDistance([b]))}</span>
                </div>
                {b.sets.map((s) => (
                  <div key={s.id} className="plan-set">
                    <span className="num set-main">
                      {Number(s.rounds) > 1 ? `${s.rounds} × ` : ''}
                      {s.reps || 1} × {s.distance || 0} m
                    </span>
                    <span>{strokeLabel(s.stroke)}</span>
                    {s.interval && <span className="muted">start co {s.interval}</span>}
                    {s.rest && <span className="muted">przerwa {s.rest}</span>}
                    {s.notes && <span className="muted">· {s.notes}</span>}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}

function DryPlan({ t }) {
  const ex = t.dry?.exercises ?? [];
  return (
    <Card className="flush">
      <div className="card-head" style={{ padding: '16px 16px 0' }}>
        <span className="label">
          <Icon name="Dumbbell" size={17} /> Ćwiczenia
        </span>
      </div>
      {ex.length === 0 ? (
        <EmptyState compact icon="Dumbbell" color="var(--cat-dry)" title="Brak ćwiczeń" text="Edytuj trening, aby dodać ćwiczenia z seriami, powtórzeniami i obciążeniem." />
      ) : (
        <div className="table-scroll">
          <table className="ex-table">
            <thead>
              <tr>
                <th>Ćwiczenie</th>
                <th>Serie</th>
                <th>Powt.</th>
                <th>Obciąż.</th>
                <th>Czas</th>
              </tr>
            </thead>
            <tbody>
              {ex.map((e) => (
                <tr key={e.id}>
                  <td>
                    <b>{e.name}</b>
                    {e.notes && <div className="t-caption muted">{e.notes}</div>}
                  </td>
                  <td className="num">{e.sets || '—'}</td>
                  <td className="num">{e.reps || '—'}</td>
                  <td className="num">{e.load ? `${e.load} kg` : '—'}</td>
                  <td className="num">{e.time || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
