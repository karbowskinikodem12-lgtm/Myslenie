import { useMemo } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Page } from '../../components/Page.jsx';
import { Card, Chip, EmptyState, IconButton, List, Row, Segmented, Button, Pill } from '../../components/ui.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useRoute, setQuery, navigate } from '../../router.jsx';
import { addDays, addMonths, capitalize, endOfMonth, formatDate, monthGrid, parseDate, startOfMonth, startOfWeek, today, weekDays, WEEKDAY_SHORT } from '../../lib/dates.js';
import { CALENDAR_CATEGORIES, categoryColor, TRAINING_STATUS } from '../../data/constants.js';
import { calendarItems } from './calendarItems.js';
import { CategoryIcon } from '../shared.jsx';
import { formatDistance, formatDuration } from '../../lib/time.js';
import { totals } from '../../lib/stats.js';
import { useNow } from '../../components/Countdown.jsx';

export function useAddMenu() {
  const ui = useUI();
  return (date, time) =>
    ui.actions({
      title: 'Dodaj do kalendarza',
      message: date ? capitalize(formatDate(date, 'long')) : undefined,
      actions: [
        { label: 'Trening w wodzie', onClick: () => ui.openEditor('training', { defaults: { kind: 'swim', date, time } }) },
        { label: 'Trening na sucho', onClick: () => ui.openEditor('training', { defaults: { kind: 'dry', date, time } }) },
        { label: 'Fizjoterapia / masaż / regeneracja', onClick: () => ui.openEditor('training', { defaults: { kind: 'recovery', date, time } }) },
        { label: 'Stały grafik', onClick: () => ui.openEditor('schedule') },
        { label: 'Zawody', onClick: () => ui.openEditor('competition', { defaults: { startDate: date } }) },
        { label: 'Dzień odpoczynku / wydarzenie', onClick: () => ui.openEditor('event', { defaults: { date, time } }) },
      ],
    });
}

export function openCalendarItem(item, ui) {
  if (item.source === 'training') navigate(`/treningi/${item.ref.id}`);
  else if (item.source === 'competition') navigate(`/zawody/${item.ref.id}`);
  else ui.openEditor('event', { item: item.ref });
}

export function CalendarPage() {
  const { state } = useStore();
  const ui = useUI();
  const { query } = useRoute();
  const addMenu = useAddMenu();
  const view = ['month', 'week', 'day'].includes(query.view) ? query.view : 'month';
  const date = query.d && parseDate(query.d) ? query.d : today();
  // Selected categories (none = all) live in the address, like the date and the view.
  const only = useMemo(() => (query.f ? query.f.split(',').filter((id) => CALENDAR_CATEGORIES.some((c) => c.id === id)) : []), [query.f]);
  const toggle = (id) => {
    const next = only.includes(id) ? only.filter((x) => x !== id) : [...only, id];
    setQuery({ f: next.length === CALENDAR_CATEGORIES.length ? '' : next.join(',') });
  };

  const range = useMemo(() => {
    if (view === 'month') {
      const g = monthGrid(date);
      return [g[0], g[41]];
    }
    if (view === 'week') {
      const w = weekDays(date);
      return [w[0], w[6]];
    }
    return [date, date];
  }, [view, date]);

  const items = useMemo(() => calendarItems(state, range[0], range[1]).filter((i) => !only.length || only.includes(i.category)), [state, range, only]);

  const step = (dir) => {
    const next = view === 'month' ? addMonths(startOfMonth(date), dir) : view === 'week' ? addDays(date, 7 * dir) : addDays(date, dir);
    setQuery({ d: next });
  };

  const heading =
    view === 'month'
      ? capitalize(formatDate(date, 'month'))
      : view === 'week'
        ? `${formatDate(startOfWeek(date), 'short')} – ${formatDate(addDays(startOfWeek(date), 6), 'medium')}`
        : capitalize(formatDate(date, 'long'));

  return (
    <Page title="Kalendarz" actions={<IconButton icon="Plus" variant="solid" label="Dodaj" onClick={() => addMenu(date)} />}>
      <div className="stack">
        <Segmented
          value={view}
          onChange={(v) => setQuery({ view: v === 'month' ? '' : v })}
          options={[
            { value: 'month', label: 'Miesiąc' },
            { value: 'week', label: 'Tydzień' },
            { value: 'day', label: 'Dzień' },
          ]}
          size="lg"
        />
        <div className="week-nav">
          <IconButton icon="ChevronLeft" label="Wstecz" onClick={() => step(-1)} />
          <div className="grow t-title3" style={{ textAlign: 'center' }}>
            {heading}
          </div>
          {date !== today() && (
            <Button size="sm" variant="gray" onClick={() => setQuery({ d: '' })}>
              Dziś
            </Button>
          )}
          <IconButton icon="ChevronRight" label="Dalej" onClick={() => step(1)} />
        </div>
        <div className="chips scroll">
          <Chip on={!only.length} onClick={() => setQuery({ f: '' })}>
            Wszystko
          </Chip>
          {CALENDAR_CATEGORIES.map((c) => (
            <Chip key={c.id} dot color={c.color} on={only.includes(c.id)} onClick={() => toggle(c.id)}>
              {c.label}
            </Chip>
          ))}
        </div>

        {view === 'month' && <MonthView date={date} items={items} onAdd={addMenu} />}
        {view !== 'month' && <PlanStrip items={items} href={view === 'week' ? `#/tydzien?w=${startOfWeek(date)}` : undefined} />}
        {view === 'week' && <TimeGrid days={weekDays(date)} items={items} onAdd={addMenu} compact />}
        {view === 'week' && weekDays(date).filter((d) => items.some((i) => i.date === d)).map((d) => <DayList key={d} date={d} items={items} onAdd={addMenu} />)}
        {view === 'day' && <TimeGrid days={[date]} items={items} onAdd={addMenu} />}
        {view === 'day' && <DayList date={date} items={items} onAdd={addMenu} />}
      </div>
    </Page>
  );
}

/** Plan and completion of the visible period, from the same records as the journal. */
function PlanStrip({ items, href }) {
  const list = items.filter((i) => i.source === 'training').map((i) => i.ref);
  if (!list.length) return null;
  const planned = list.filter((t) => t.status !== 'cancelled' && t.status !== 'postponed');
  const tt = totals(list);
  const plannedM = planned.reduce((s, t) => s + (t.kind === 'swim' ? Number(t.swim?.plannedDistance) || 0 : 0), 0);
  const body = (
    <>
      <span>
        Wykonane <b className="num">{tt.sessions}</b> z {planned.length}
      </span>
      {(plannedM > 0 || tt.distance > 0) && (
        <span>
          <b className="num">{formatDistance(tt.distance, { forceKm: true })}</b> z {formatDistance(plannedM, { forceKm: true })}
        </span>
      )}
      {tt.duration > 0 && <span className="num">{formatDuration(tt.duration)}</span>}
      {href && <Icon name="ChevronRight" size={16} />}
    </>
  );
  return href ? (
    <a className="plan-strip" href={href} aria-label="Podsumowanie tygodnia">
      {body}
    </a>
  ) : (
    <div className="plan-strip">{body}</div>
  );
}

function MonthView({ date, items, onAdd }) {
  const grid = monthGrid(date);
  const month = date.slice(0, 7);
  const byDay = useMemo(() => {
    const m = new Map();
    for (const i of items) {
      if (!m.has(i.date)) m.set(i.date, []);
      m.get(i.date).push(i);
    }
    return m;
  }, [items]);
  const rows = grid.slice(35, 42).every((d) => d.slice(0, 7) !== month) ? 5 : 6;

  return (
    <>
      <Card className="month-card">
        <div className="month-grid head">
          {WEEKDAY_SHORT.map((w) => (
            <div key={w} className="mg-dow">
              {w}
            </div>
          ))}
        </div>
        <div className="month-grid">
          {grid.slice(0, rows * 7).map((d) => {
            const list = byDay.get(d) ?? [];
            const out = d.slice(0, 7) !== month;
            const sel = d === date;
            return (
              <button
                key={d}
                type="button"
                className={`mg-cell ${out ? 'out' : ''} ${sel ? 'sel' : ''} ${d === today() ? 'today' : ''}`}
                onClick={() => setQuery({ d })}
                onDoubleClick={() => setQuery({ d, view: 'day' })}
                aria-label={`${formatDate(d, 'long')}, ${list.length} wydarzeń`}
              >
                <span className="mg-num">{parseDate(d).getDate()}</span>
                <span className="mg-dots">
                  {list.slice(0, 4).map((i) => (
                    <i key={i.id} style={{ background: categoryColor(i.category), opacity: i.muted ? 0.35 : 1 }} />
                  ))}
                </span>
                <span className="mg-labels">
                  {list.slice(0, 3).map((i) => (
                    <span key={i.id} className={`mg-ev ${i.muted ? 'muted-ev' : ''}`} style={{ '--c': categoryColor(i.category) }}>
                      {i.time && !i.allDay ? <b>{i.time}</b> : null} {i.title}
                    </span>
                  ))}
                  {list.length > 3 && <span className="mg-more">+{list.length - 3}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </Card>
      <DayList date={date} items={items.filter((i) => i.date === date)} onAdd={onAdd} />
    </>
  );
}

function DayList({ date, items, onAdd }) {
  const ui = useUI();
  const list = items.filter((i) => i.date === date);
  return (
    <div>
      <div className="section-title" style={{ marginTop: 6 }}>
        <h2 className="t-title3" style={{ fontSize: 20 }}>
          {capitalize(formatDate(date, 'long'))}
        </h2>
        <button type="button" onClick={() => onAdd(date)}>
          Dodaj
        </button>
      </div>
      {list.length === 0 ? (
        <Card>
          <EmptyState compact icon="CalendarPlus" title="Wolny dzień" text="Nic nie zaplanowano." action="Dodaj" onAction={() => onAdd(date)} />
        </Card>
      ) : (
        <List>
          {list.map((i) => (
            <div key={i.id} className="row-with-action">
            <Row
              onClick={() => openCalendarItem(i, ui)}
              iconNode={<CategoryIcon category={i.category} />}
              title={i.title}
              subtitle={[i.allDay ? 'Cały dzień' : i.time, !i.allDay && i.source !== 'competition' && i.durationMin ? formatDuration(i.durationMin) : '', CALENDAR_CATEGORIES.find((c) => c.id === i.category)?.label].filter(Boolean).join(' · ')}
            >
              {i.source === 'training' && i.status !== 'planned' && <Pill color={TRAINING_STATUS[i.status].color}>{TRAINING_STATUS[i.status].label}</Pill>}
              {i.main && <Pill color="var(--cat-competition)" className="gold" icon="Star">Główne</Pill>}
            </Row>
            {i.source === 'training' && (i.status === 'planned' || i.status === 'missed') && <IconButton icon="CalendarClock" variant="ghost" label={`Zmień termin: ${i.title}`} onClick={() => ui.openEditor('reschedule', { item: i.ref })} />}
            </div>
          ))}
        </List>
      )}
    </div>
  );
}

const HOUR_PX = 48;

function TimeGrid({ days, items, onAdd, compact }) {
  const ui = useUI();
  const toMin = (t) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  };
  // 6:00–22:00, extended when something starts earlier or ends later.
  const timed = items.filter((i) => i.time && !i.allDay && days.includes(i.date));
  const START_H = Math.min(6, ...timed.map((i) => Math.floor(toMin(i.time) / 60)));
  const END_H = Math.min(23, Math.max(21, ...timed.map((i) => Math.ceil((toMin(i.time) + i.durationMin) / 60) - 1)));
  const hours = [];
  for (let h = START_H; h <= END_H; h++) hours.push(h);
  return (
    <Card className="flush timegrid-card">
      <div className="tg-head" style={{ gridTemplateColumns: `44px repeat(${days.length}, minmax(0,1fr))` }}>
        <span />
        {days.map((d, i) => (
          <button key={d} type="button" className={`tg-day ${d === today() ? 'today' : ''}`} onClick={() => setQuery({ d, view: 'day' })}>
            <span>{compact ? WEEKDAY_SHORT[i] : capitalize(formatDate(d, 'weekday'))}</span>
            <b>{parseDate(d).getDate()}</b>
          </button>
        ))}
      </div>
      <div className="tg-allday" style={{ gridTemplateColumns: `44px repeat(${days.length}, minmax(0,1fr))` }}>
        <span className="t-caption muted" style={{ alignSelf: 'center', textAlign: 'right', paddingRight: 6 }}>
          cały
        </span>
        {days.map((d) => (
          <div key={d} className="tg-allday-cell">
            {items
              .filter((i) => i.date === d && (i.allDay || !i.time))
              .map((i) => (
                <button key={i.id} type="button" className="tg-pill" style={{ '--c': categoryColor(i.category) }} onClick={() => openCalendarItem(i, ui)}>
                  {i.title}
                </button>
              ))}
          </div>
        ))}
      </div>
      <div className="tg-body" style={{ gridTemplateColumns: `44px repeat(${days.length}, minmax(0,1fr))`, height: (END_H - START_H + 1) * HOUR_PX }}>
        <div className="tg-hours">
          {hours.map((h) => (
            <span key={h} style={{ top: (h - START_H) * HOUR_PX }}>
              {String(h).padStart(2, '0')}:00
            </span>
          ))}
        </div>
        {days.map((d) => (
          <div
            key={d}
            className="tg-col"
            onClick={(e) => {
              if (e.target !== e.currentTarget) return;
              const y = e.nativeEvent.offsetY;
              const h = Math.min(END_H, Math.max(START_H, START_H + Math.floor(y / HOUR_PX)));
              onAdd(d, `${String(h).padStart(2, '0')}:00`);
            }}
          >
            {hours.map((h) => (
              <i key={h} className="tg-line" style={{ top: (h - START_H) * HOUR_PX }} />
            ))}
            {d === today() && <NowLine startH={START_H} endH={END_H} />}
            {layout(items.filter((i) => i.date === d && i.time && !i.allDay)).map(({ i, col, cols }) => {
              const top = ((toMin(i.time) - START_H * 60) / 60) * HOUR_PX;
              const height = Math.max(22, (i.durationMin / 60) * HOUR_PX - 2);
              return (
                <button
                  key={i.id}
                  type="button"
                  className={`tg-ev ${i.muted ? 'muted-ev' : ''}`}
                  style={{ '--c': categoryColor(i.category), top: Math.max(0, top), height, left: `calc(${(col / cols) * 100}% + 2px)`, width: `calc(${100 / cols}% - 4px)` }}
                  onClick={() => openCalendarItem(i, ui)}
                  title={`${i.time} ${i.title}`}
                >
                  <b>{i.title}</b>
                  {!compact && <span>{i.time} · {formatDuration(i.durationMin)}</span>}
                  {compact && height > 34 && <span>{i.time}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Side-by-side columns for overlapping events. */
function layout(list) {
  const sorted = [...list].sort((a, b) => a.time.localeCompare(b.time));
  const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const out = [];
  let cluster = [];
  let clusterEnd = -1;
  const flush = () => {
    const cols = [];
    for (const i of cluster) {
      const s = toMin(i.time);
      let c = cols.findIndex((end) => end <= s);
      if (c === -1) {
        c = cols.length;
        cols.push(0);
      }
      cols[c] = s + i.durationMin;
      out.push({ i, col: c, cols: 0 });
    }
    out.slice(out.length - cluster.length).forEach((o) => (o.cols = cols.length));
    cluster = [];
  };
  for (const i of sorted) {
    const s = toMin(i.time);
    if (cluster.length && s >= clusterEnd) flush();
    cluster.push(i);
    clusterEnd = Math.max(clusterEnd, s + i.durationMin);
  }
  if (cluster.length) flush();
  return out;
}

function NowLine({ startH: START_H, endH: END_H }) {
  const now = useNow(60000);
  const m = now.getHours() * 60 + now.getMinutes();
  if (m < START_H * 60 || m > (END_H + 1) * 60) return null;
  return <i className="tg-now" style={{ top: ((m - START_H * 60) / 60) * HOUR_PX }} />;
}
