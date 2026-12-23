import { useStore } from '../data/store.jsx';
import { allEvents } from '../data/schema.js';
import { categoryColor, DRY_CATEGORIES, eventName, RECOVERY_CATEGORIES, TRAINING_KINDS, TRAINING_STATUS, MISSED_REASONS, COMPETITION_PRIORITY } from '../data/constants.js';
import { Icon } from '../components/Icon.jsx';
import { Pill, Row } from '../components/ui.jsx';
import { formatDistance, formatDuration } from '../lib/time.js';
import { formatDate, relativeDay, diffDays, today, plural } from '../lib/dates.js';
import { competitionEnd } from '../lib/stats.js';

export function useEventsCatalog() {
  const { state } = useStore();
  return allEvents(state);
}

export function trainingCategory(t) {
  if (t.kind === 'recovery') return RECOVERY_CATEGORIES.find((c) => c.id === t.recovery?.category)?.calendar ?? 'recovery';
  return t.kind;
}

export function trainingSubLabel(t) {
  if (t.kind === 'dry') return DRY_CATEGORIES.find((c) => c.id === t.dry?.category)?.label ?? 'Trening na sucho';
  if (t.kind === 'recovery') return RECOVERY_CATEGORIES.find((c) => c.id === t.recovery?.category)?.label ?? 'Regeneracja';
  return t.swim?.poolLength ? `Basen ${t.swim.poolLength} m` : 'Trening w wodzie';
}

export function trainingTitle(t) {
  return t.title?.trim() || (t.kind === 'swim' ? 'Trening w wodzie' : trainingSubLabel(t));
}

export const KIND_ICON = { swim: 'Waves', dry: 'Dumbbell', recovery: 'HeartPulse' };
export const CATEGORY_ICON = { swim: 'Waves', dry: 'Dumbbell', physio: 'Stethoscope', massage: 'HandHeart', recovery: 'Leaf', competition: 'Medal', rest: 'Moon', other: 'Flag' };

export function trainingMeta(t, { withDate = false } = {}) {
  const parts = [];
  if (withDate) parts.push(`${relativeDay(t.date)}${t.time ? ` ${t.time}` : ''}`);
  else if (t.time) parts.push(t.time);
  if (t.durationMin) parts.push(formatDuration(t.durationMin));
  if (t.kind === 'swim') {
    const d = t.status === 'done' ? t.swim?.actualDistance : t.swim?.plannedDistance;
    if (d) parts.push(formatDistance(d));
    if (t.swim?.pool) parts.push(t.swim.pool);
  }
  if (t.kind !== 'swim') parts.push(trainingSubLabel(t));
  return parts.join(' · ');
}

export function StatusPill({ status, reason }) {
  const s = TRAINING_STATUS[status] ?? TRAINING_STATUS.planned;
  const label = status === 'missed' && reason ? `${s.label} · ${MISSED_REASONS.find((r) => r.id === reason)?.label ?? ''}` : s.label;
  return <Pill color={s.color}>{label}</Pill>;
}

export function CategoryIcon({ category, size = 30, soft }) {
  const color = categoryColor(category);
  return (
    <span className={`icon-chip ${soft ? 'soft' : ''}`} style={soft ? { '--c': color, width: size, height: size } : { background: color, width: size, height: size }}>
      <Icon name={CATEGORY_ICON[category] ?? 'Circle'} size={size * 0.56} stroke={2.2} />
    </span>
  );
}

export function TrainingRow({ t, withDate, showStatus = true, onClick }) {
  const cat = trainingCategory(t);
  const pending = t.status === 'planned' && t.date < today();
  return (
    <Row
      href={onClick ? undefined : `#/treningi/${t.id}`}
      onClick={onClick}
      iconNode={<CategoryIcon category={cat} />}
      title={trainingTitle(t)}
      subtitle={trainingMeta(t, { withDate })}
    >
      {showStatus && (t.status !== 'planned' || pending) && (pending ? <Pill color="var(--orange)" icon="Clock">Uzupełnij</Pill> : <StatusPill status={t.status} />)}
    </Row>
  );
}

export function competitionCountdownLabel(c) {
  const n = diffDays(today(), c.startDate);
  if (n > 0) return `za ${n} ${plural(n, ['dzień', 'dni', 'dni'])}`;
  if (today() <= competitionEnd(c)) return 'trwają';
  return formatDate(c.startDate, 'medium');
}

export function CompetitionRow({ c, results = [] }) {
  const count = results.filter((r) => r.competitionId === c.id).length;
  const dateLabel = c.endDate && c.endDate !== c.startDate ? `${formatDate(c.startDate, 'short')} – ${formatDate(c.endDate, 'medium')}` : formatDate(c.startDate, 'medium');
  return (
    <Row
      href={`#/zawody/${c.id}`}
      iconNode={<CategoryIcon category="competition" />}
      title={
        <span className="row" style={{ gap: 6 }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</span>
          {c.priority === 'main' && (
            <span style={{ color: 'var(--cat-competition)', display: 'inline-flex' }}>
              <Icon name="Star" size={14} fill="currentColor" />
            </span>
          )}
        </span>
      }
      subtitle={[dateLabel, c.city, c.poolLength ? `${c.poolLength} m` : '', count ? `${count} ${plural(count, ['start', 'starty', 'startów'])}` : ''].filter(Boolean).join(' · ')}
    >
      {competitionEnd(c) >= today() && <Pill color={c.priority === 'main' ? 'var(--cat-competition)' : 'var(--blue)'} className="gold">{competitionCountdownLabel(c)}</Pill>}
    </Row>
  );
}

export function priorityLabel(p) {
  return COMPETITION_PRIORITY[p]?.label ?? '';
}

export function eventLabel(events, id, opts) {
  return eventName(events.find((e) => e.id === id), opts);
}
