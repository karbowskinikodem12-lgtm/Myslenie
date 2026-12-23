import { useState } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Page } from '../../components/Page.jsx';
import { Card, CardHead, EmptyState, List, ProgressBar, StatTile, Row, Button } from '../../components/ui.jsx';
import { Donut, StackBar, BarChart } from '../../components/Charts.jsx';
import { SelectField } from '../../components/Form.jsx';
import { attendance, monthlySeries, pendingTrainings, trainingsInRange } from '../../lib/stats.js';
import { MISSED_REASONS, TRAINING_KINDS } from '../../data/constants.js';
import { currentSeason } from '../../data/schema.js';
import { capitalize, endOfMonth, formatDate, startOfMonth, today, plural } from '../../lib/dates.js';
import { TrainingRow, trainingTitle } from '../shared.jsx';
import { Regularity } from './Regularity.jsx';
import { navigate } from '../../router.jsx';

export function AttendancePage() {
  const { state } = useStore();
  const ui = useUI();
  const season = currentSeason(state);
  const [scope, setScope] = useState(season.id);

  const ranges = [
    ...state.seasons.map((s) => ({ value: s.id, label: s.name, from: s.startDate, to: s.endDate })),
    { value: 'month', label: 'Bieżący miesiąc', from: startOfMonth(today()), to: endOfMonth(today()) },
    { value: 'all', label: 'Cała historia', from: '', to: '' },
  ];
  const range = ranges.find((r) => r.value === scope) ?? ranges[0];
  const list = trainingsInRange(state.trainings, range.from, range.to);
  const a = attendance(list);
  const pending = pendingTrainings(list);
  const missed = list.filter((t) => t.status === 'missed').sort((x, y) => y.date.localeCompare(x.date));
  const reasonMax = Math.max(1, ...Object.values(a.reasons));
  const monthFrom = range.from || state.trainings.map((t) => t.date).sort()[0] || today();
  const monthTo = range.to && range.to < today() ? range.to : today();
  const months = list.length ? monthlySeries(state.trainings, monthFrom, monthTo).slice(-12) : [];

  return (
    <Page title="Frekwencja i regularność" back={{ href: '#/treningi', label: 'Treningi' }}>
      <div className="stack stagger">
        <div className="list" style={{ '--i': 0 }}>
          <SelectField label="Okres" value={scope} onChange={(e) => setScope(e.target.value)} options={ranges} />
        </div>

        <Card className="pad-lg" style={{ '--i': 1 }}>
          <div className="att-hero">
            <Donut value={a.rate ?? 0} size={156} stroke={12} colorTo={a.rate == null ? undefined : a.rate >= 0.9 ? 'var(--mint)' : a.rate >= 0.75 ? 'var(--yellow)' : 'var(--pink)'} color={a.rate == null ? 'var(--fill)' : a.rate >= 0.9 ? 'var(--green)' : a.rate >= 0.75 ? 'var(--orange)' : 'var(--red)'}>
              <div>
                <div className="metric lg">{a.rate == null ? '—' : `${Math.round(a.rate * 100)}`}<span className="unit">%</span></div>
                <div className="t-caption muted">frekwencja</div>
              </div>
            </Donut>
            <div className="grow">
              <div className="t-title3" style={{ marginBottom: 6 }}>
                {a.done} z {a.done + a.missed} {plural(a.done + a.missed, ['treningu', 'treningów', 'treningów'])}
              </div>
              <p className="t-footnote muted" style={{ marginBottom: 12 }}>
                Frekwencja = wykonane ÷ (wykonane + opuszczone). Treningi odwołane przez klub i przełożone nie obniżają wyniku. Opuszczonych zajęć nie trzeba nadrabiać.
              </p>
              <StackBar
                parts={[
                  { label: 'Wykonane', value: a.done, color: 'var(--green)' },
                  { label: 'Opuszczone', value: a.missed, color: 'var(--red)' },
                  { label: 'Odwołane', value: a.cancelled, color: 'var(--gray)' },
                  { label: 'Przełożone', value: a.postponed, color: 'var(--orange)' },
                  { label: 'Do uzupełnienia', value: a.pending, color: 'var(--yellow)' },
                  { label: 'Nadchodzące', value: a.upcoming, color: 'var(--blue)' },
                ]}
              />
              <div className="legend" style={{ marginTop: 8 }}>
                {[
                  ['Wykonane', 'var(--green)'],
                  ['Opuszczone', 'var(--red)'],
                  ['Odwołane', 'var(--gray)'],
                  ['Przełożone', 'var(--orange)'],
                  ['Do uzupełnienia', 'var(--yellow)'],
                  ['Nadchodzące', 'var(--blue)'],
                ].map(([l, c]) => (
                  <span key={l}>
                    <i className="dot" style={{ '--c': c }} />
                    {l}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </Card>

        <div className="grid-auto tiles-sm" style={{ '--i': 2 }}>
          <StatTile icon="ListChecks" label="Zaplanowane" value={a.scheduled} color="var(--blue)" sub="wszystkie w okresie" />
          <StatTile icon="CircleCheck" label="Wykonane" value={a.done} color="var(--green)" />
          <StatTile icon="CircleX" label="Opuszczone" value={a.missed} color="var(--red)" sub="nieobecność zawodnika" />
          <StatTile icon="Ban" label="Odwołane" value={a.cancelled} color="var(--gray)" sub="przez klub" />
          <StatTile icon="CalendarClock" label="Przełożone" value={a.postponed} color="var(--orange)" />
          <StatTile icon="Hourglass" label="Do uzupełnienia" value={a.pending} color="var(--yellow)" sub="miniony, bez statusu" />
        </div>

        {pending.length > 0 && (
          <List header={`Do uzupełnienia · ${pending.length}`} footer="Oznacz, czy trening się odbył. Do tego czasu nie wpływa on na frekwencję.">
            {pending.slice(0, 12).map((t) => (
              <TrainingRow key={t.id} t={t} withDate showStatus={false} onClick={() => ui.openEditor('status', { item: t })} />
            ))}
          </List>
        )}

        <div className="dash-grid">
          <Card>
            <CardHead icon="UserX" color="var(--red)" title="Powody nieobecności" />
            {a.missed === 0 ? (
              <EmptyState compact icon="PartyPopper" color="var(--green)" title="Brak nieobecności" text="Żaden trening nie został opuszczony w tym okresie." />
            ) : (
              <div className="stack" style={{ gap: 12 }}>
                {MISSED_REASONS.map((r) => (
                  <div key={r.id}>
                    <div className="row between t-subhead" style={{ marginBottom: 5 }}>
                      <span>{r.label}</span>
                      <span className="num muted">{a.reasons[r.id] || 0}</span>
                    </div>
                    <ProgressBar value={(a.reasons[r.id] || 0) / reasonMax} color="var(--red)" />
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card>
            <CardHead icon="Layers" title="Według rodzaju" />
            <div className="stack" style={{ gap: 12 }}>
              {Object.entries(TRAINING_KINDS).map(([k, info]) => {
                const ka = attendance(list.filter((t) => t.kind === k));
                return (
                  <div key={k}>
                    <div className="row between t-subhead" style={{ marginBottom: 5 }}>
                      <span>{info.label}</span>
                      <span className="num muted">
                        {ka.rate == null ? '—' : `${Math.round(ka.rate * 100)}%`} · {ka.done}/{ka.done + ka.missed}
                      </span>
                    </div>
                    <ProgressBar value={ka.rate ?? 0} color={`var(--cat-${k})`} />
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        {list.length > 0 && <Regularity trainings={state.trainings} from={range.from} to={range.to} target={state.settings.weeklySessionsTarget} />}

        {months.length > 1 && (
          <Card>
            <CardHead icon="ChartColumn" color="var(--green)" title="Frekwencja w miesiącach" />
            <BarChart
              data={months.map((m) => ({ key: m.key, label: capitalize(formatDate(m.key, 'monthShort')).replace('.', ''), value: m.rate == null ? null : Math.round(m.rate * 100), tip: capitalize(formatDate(m.key, 'month')) }))}
              color="var(--green)"
              format={(v) => `${Math.round(v)}%`}
              max={100}
              ariaLabel="Frekwencja miesięczna"
            />
          </Card>
        )}

        {missed.length > 0 && (
          <List header="Opuszczone treningi">
            {missed.slice(0, 30).map((t) => (
              <Row
                key={t.id}
                href={`#/treningi/${t.id}`}
                icon="CircleX"
                iconColor="var(--red)"
                title={trainingTitle(t)}
                subtitle={`${formatDate(t.date, 'medium')} · ${MISSED_REASONS.find((r) => r.id === t.missedReason)?.label ?? 'bez powodu'}${t.statusNote ? ` · ${t.statusNote}` : ''}`}
              />
            ))}
          </List>
        )}

        {list.length === 0 && (
          <Card>
            <EmptyState icon="CalendarCheck" title="Brak treningów w tym okresie" text="Zaplanuj treningi, a frekwencja policzy się automatycznie." action="Dodaj trening" onAction={() => ui.openEditor('training')} />
          </Card>
        )}
        <Button variant="plain" onClick={() => navigate('/treningi?tab=dziennik')}>
          Pokaż wszystkie treningi
        </Button>
      </div>
    </Page>
  );
}
