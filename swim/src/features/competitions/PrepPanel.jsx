import { useState } from 'react';
import { useStore } from '../../data/store.jsx';
import { Card, CardHead, EmptyState, List, Row } from '../../components/ui.jsx';
import { Icon } from '../../components/Icon.jsx';
import { BarChart } from '../../components/Charts.jsx';
import { competitionPrep } from '../../lib/analysis.js';
import { weeklySeries } from '../../lib/stats.js';
import { formatDate, plural } from '../../lib/dates.js';
import { formatDistance, formatNumber, formatSwimTime } from '../../lib/time.js';
import { uid } from '../../lib/id.js';
import { useUI } from '../../app/UIContext.jsx';
import { eventLabel, useEventsCatalog } from '../shared.jsx';
import { CompareTable, METRICS } from '../stats/Compare.jsx';

const SUGGESTED = ['Zgłoszenie i opłata startowa', 'Licencja i badania lekarskie', 'Strój startowy', 'Okulary i zapasowa para', 'Czepek', 'Klapki, ręczniki, dres', 'Jedzenie i woda', 'Dojazd i nocleg'];
const SHOWN = ['distance', 'sessions', 'duration', 'rate'];

/** Everything about an upcoming competition in one place, from the athlete's own records. */
export function PrepPanel({ comp }) {
  const { state } = useStore();
  const ui = useUI();
  const events = useEventsCatalog();
  const p = competitionPrep(state, comp);
  const weeks = weeklySeries(state.trainings, 8);
  const w = p.wellness;
  return (
    <>
      <h2 className="t-title2" style={{ margin: '10px 4px 0' }}>Przygotowania</h2>
      <List>
        <Row icon="CalendarClock" iconColor="var(--blue)" title="Do startu" value={p.days > 0 ? `${p.days} ${plural(p.days, ['dzień', 'dni', 'dni'])}` : 'dziś lub trwają'} />
        <Row icon="ListChecks" iconColor="var(--cat-swim)" title="W planie" value={p.ahead.sessions ? `${p.ahead.sessions} tren.${p.ahead.distance ? ` · ${formatDistance(p.ahead.distance, { forceKm: true })}` : ''}` : 'brak planu'} href="#/treningi?tab=dziennik&when=plan" />
        {w.count > 0 && <Row icon="HeartPulse" iconColor="var(--cat-recovery)" title="Tydzień" value={[w.sleepHours && `sen ${formatNumber(w.sleepHours, 1)} h`, w.energy && `energia ${formatNumber(w.energy, 1)}/5`].filter(Boolean).join(' · ') || `${w.count} wpisów`} href="#/samopoczucie" />}
      </List>

      {p.events.length > 0 && (
        <List header="Konkurencje i cele" footer="Cel czasowy ustawisz w Moich celach. Rekord dotyczy tej samej długości basenu.">
          {p.events.map((e) => (
            <Row key={`${e.eventId}${e.pool}`} title={eventLabel(events, e.eventId)} subtitle={e.pb ? `rekord ${formatSwimTime(e.pb.timeMs)} (${formatDate(e.pb.date, 'medium')})` : `brak wyniku na basenie ${e.pool} m`} href={`#/wyniki/${e.eventId}?pool=${e.pool}`}>
              {e.goalMs && (
                <div style={{ textAlign: 'right' }}>
                  <div className="metric sm" style={{ fontSize: 17 }}>{formatSwimTime(e.goalMs)}</div>
                  <div className="t-caption muted">{!e.pb ? 'cel' : e.pb.timeMs <= e.goalMs ? 'cel osiągnięty' : `cel, brakuje ${formatSwimTime(e.pb.timeMs - e.goalMs)}`}</div>
                </div>
              )}
            </Row>
          ))}
        </List>
      )}
      {p.goals.length > 0 && (
        <List header="Cele na te zawody">
          {p.goals.map((g) => (
            <Row key={g.id} icon="Target" iconColor="var(--green)" title={g.title} subtitle={g.currentState} onClick={() => ui.openEditor('goal', { item: g })} />
          ))}
        </List>
      )}

      <Card>
        <CardHead icon="ChartColumn" color="var(--cat-swim)" title="Objętość przed startem" />
        {p.last.sessions || p.before.sessions ? (
          <>
            <BarChart height={130} data={weeks.map((x) => ({ key: x.key, label: formatDate(x.from, 'short').replace('.', ''), value: x.distance / 1000, tip: `tydzień od ${formatDate(x.from, 'short')}, treningi: ${x.sessions}` }))} format={(v, axis) => (axis ? formatNumber(v, 1) : `${formatNumber(v, 1)} km`)} color="var(--cat-swim)" ariaLabel="Kilometry w ostatnich 8 tygodniach" />
            <CompareTable a={p.last} b={p.before} aLabel="Ostatnie 4 tyg." bLabel="Wcześniejsze 4" metrics={METRICS.filter((m) => SHOWN.includes(m.id))} />
          </>
        ) : (
          <EmptyState compact icon="ChartColumn" title="Brak wykonanych treningów z ostatnich 8 tygodni" />
        )}
      </Card>
      <Checklist comp={comp} />
    </>
  );
}

function Checklist({ comp }) {
  const { save } = useStore();
  const [text, setText] = useState('');
  const list = comp.checklist ?? [];
  const store = (checklist) => save('competitions', { ...comp, checklist });
  const add = () => {
    if (!text.trim()) return;
    store([...list, { id: uid('chk'), text: text.trim(), done: false }]);
    setText('');
  };
  const done = list.filter((x) => x.done).length;
  return (
    <List header={`Lista przygotowań${list.length ? ` · ${done} z ${list.length}` : ''}`}>
      {list.map((x) => (
        <div key={x.id} className="lrow check-row">
          <button type="button" role="checkbox" aria-checked={x.done} className={`check ${x.done ? 'on' : ''}`} aria-label={x.text} onClick={() => store(list.map((y) => (y.id === x.id ? { ...y, done: !y.done } : y)))}>
            {x.done && <Icon name="Check" size={14} stroke={3} />}
          </button>
          <span className={`lmain ${x.done ? 'done' : ''}`}>{x.text}</span>
          <button type="button" className="icon-btn ghost" aria-label={`Usuń: ${x.text}`} onClick={() => store(list.filter((y) => y.id !== x.id))}>
            <Icon name="CircleMinus" size={18} />
          </button>
        </div>
      ))}
      <form
        className="lrow check-add"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input className="input" style={{ textAlign: 'left' }} value={text} maxLength={80} placeholder="Dodaj pozycję" aria-label="Nowa pozycja listy" onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="btn plain sm" disabled={!text.trim()}>
          Dodaj
        </button>
      </form>
      {!list.length && <Row className="accent" icon="ListPlus" iconColor="var(--blue)" title="Wstaw typową listę" chevron={false} onClick={() => store(SUGGESTED.map((t) => ({ id: uid('chk'), text: t, done: false })))} />}
    </List>
  );
}
