import { useMemo, useState } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Page } from '../../components/Page.jsx';
import { Button, Card, CardHead, EmptyState, IconButton, List, Row, StatTile } from '../../components/ui.jsx';
import { LineChart } from '../../components/Charts.jsx';
import { SelectField } from '../../components/Form.jsx';
import { wellnessAverages } from '../../lib/analysis.js';
import { addDays, formatDate, parseDate, relativeDay, today, toISODate } from '../../lib/dates.js';
import { formatNumber } from '../../lib/time.js';
import { MOODS } from '../../data/constants.js';

const FIELDS = {
  sleepHours: { label: 'Sen', unit: ' h', color: 'var(--indigo)', icon: 'Moon' },
  mood: { label: 'Nastrój', unit: '/5', color: 'var(--green)', icon: 'HeartPulse' },
  energy: { label: 'Energia', unit: '/5', color: 'var(--blue)', icon: 'Zap' },
  soreness: { label: 'Ból mięśni', unit: '/5', color: 'var(--orange)', icon: 'Activity' },
  stress: { label: 'Stres', unit: '/5', color: 'var(--purple)', icon: 'Gauge' },
  sleepQuality: { label: 'Jakość snu', unit: '/5', color: 'var(--indigo)', icon: 'Moon' },
  restingHr: { label: 'Tętno spoczynkowe', unit: ' bpm', color: 'var(--red)', icon: 'Activity' },
};

export function wellnessLine(w) {
  return [w.mood && MOODS.find((m) => m.v === Number(w.mood))?.label, w.sleepHours && `sen ${formatNumber(w.sleepHours, 1)} h`, w.energy && `energia ${w.energy}/5`, w.soreness && `ból mięśni ${w.soreness}/5`, w.stress && `stres ${w.stress}/5`, w.restingHr && `tętno ${w.restingHr}`].filter(Boolean).join(' · ') || w.notes || 'wpis';
}

export function WellnessPage() {
  const { state } = useStore();
  const ui = useUI();
  const [metric, setMetric] = useState('sleepHours');
  const [limit, setLimit] = useState(20);
  const list = useMemo(() => [...state.wellness].sort((a, b) => b.date.localeCompare(a.date)), [state.wellness]);
  const now = today();
  const todayEntry = list.find((w) => w.date === now);
  const a = wellnessAverages(state.wellness, addDays(now, -6), now);
  const b = wellnessAverages(state.wellness, addDays(now, -13), addDays(now, -7));
  const points = list.filter((w) => Number(w[metric]) > 0 && w.date >= addDays(now, -60)).reverse();
  const m = FIELDS[metric];
  const add = () => ui.openEditor('wellness', todayEntry ? { item: todayEntry } : {});

  return (
    <Page title="Samopoczucie" back={{ href: '#/wiecej', label: 'Więcej' }} actions={<IconButton icon="Plus" variant="solid" label="Dodaj wpis" onClick={() => ui.openEditor('wellness', { defaults: todayEntry ? { date: addDays(now, -1) } : {} })} />}>
      <div className="stack">
        <Card>
          <CardHead icon="HeartPulse" color="var(--cat-recovery)" title="Dziś" />
          <p className="t-subhead" style={{ marginBottom: 12 }}>{todayEntry ? wellnessLine(todayEntry) : 'Nie ma jeszcze wpisu z dzisiaj. Zajmie to kilka sekund.'}</p>
          <Button variant="tinted" color="var(--cat-recovery)" icon={todayEntry ? 'Pencil' : 'Plus'} onClick={add}>
            {todayEntry ? 'Zmień wpis' : 'Zapisz, jak się czujesz'}
          </Button>
        </Card>
        {list.length === 0 ? (
          <Card>
            <EmptyState icon="HeartPulse" color="var(--cat-recovery)" title="Dziennik jest pusty" text="Zapisuj sen, energię, ból mięśni i stres, a zobaczysz, jak zmieniają się w cyklu treningowym." />
          </Card>
        ) : (
          <>
            <div>
              <div className="list-header">Ostatnie 7 dni</div>
              <div className="grid-auto tiles-sm">
                {['sleepHours', 'mood', 'energy', 'soreness', 'stress', 'restingHr'].filter((k) => a[k] != null).map((k) => (
                  <StatTile key={k} icon={FIELDS[k].icon} color={FIELDS[k].color} label={FIELDS[k].label} value={formatNumber(a[k], k === 'restingHr' ? 0 : 1)} unit={FIELDS[k].unit.trim()} sub={b[k] != null ? `wcześniej ${formatNumber(b[k], k === 'restingHr' ? 0 : 1)}` : 'brak wcześniejszych'} />
                ))}
              </div>
              <div className="list-footer">Średnie z wpisów ({a.count}), obok średnie z poprzednich 7 dni ({b.count}). To Twoje notatki, nie ocena zdrowia. Przy bólu lub złym samopoczuciu porozmawiaj z trenerem lub lekarzem.</div>
            </div>
            <Card>
              <div className="list" style={{ boxShadow: 'none', background: 'var(--fill-3)', marginBottom: 12 }}>
                <SelectField label="Wykres" value={metric} onChange={(e) => setMetric(e.target.value)} options={Object.entries(FIELDS).map(([value, x]) => ({ value, label: x.label }))} />
              </div>
              {points.length > 1 ? (
                <LineChart
                  key={metric}
                  height={170}
                  color={m.color}
                  points={points.map((w) => ({ id: w.id, t: parseDate(w.date).getTime(), y: Number(w[metric]), label: formatDate(w.date, 'medium') }))}
                  format={(v) => `${formatNumber(v, 1)}${m.unit === '/5' ? '' : m.unit}`}
                  formatX={(t) => formatDate(toISODate(new Date(t)), 'short')}
                  ariaLabel={`${m.label}, ostatnie 60 dni`}
                />
              ) : (
                <EmptyState compact icon="ChartLine" title="Potrzebne są co najmniej 2 wpisy" text="Wykres obejmuje ostatnie 60 dni." />
              )}
            </Card>
            <List header={`Historia · ${list.length}`}>
              {list.slice(0, limit).map((w) => (
                <Row key={w.id} title={relativeDay(w.date)} subtitle={wellnessLine(w)} onClick={() => ui.openEditor('wellness', { item: w })} />
              ))}
            </List>
            {list.length > limit && (
              <Button variant="tinted" className="block" onClick={() => setLimit((n) => n + 30)}>
                Pokaż starsze ({list.length - limit})
              </Button>
            )}
          </>
        )}
      </div>
    </Page>
  );
}
