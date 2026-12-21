import { useEffect, useState } from 'react';
import { countdown } from '../lib/stats.js';
import { plural } from '../lib/dates.js';

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Live days / hours / minutes / seconds to a Date. */
export function Countdown({ target, plain }) {
  const now = useNow(1000);
  const c = countdown(target, now);
  if (c.total <= 0) return <div className="t-headline">Start już trwa – powodzenia!</div>;
  const cells = [
    [c.days, plural(c.days, ['dzień', 'dni', 'dni'])],
    [c.hours, 'godz.'],
    [c.minutes, 'min'],
    [c.seconds, 'sek'],
  ];
  return (
    <div className={`countdown ${plain ? 'plain' : ''}`} role="timer" aria-label={`${c.days} dni ${c.hours} godzin ${c.minutes} minut`}>
      {cells.map(([v, l]) => (
        <div className="cell" key={l}>
          <b>{String(v).padStart(2, '0')}</b>
          <span>{l}</span>
        </div>
      ))}
    </div>
  );
}
