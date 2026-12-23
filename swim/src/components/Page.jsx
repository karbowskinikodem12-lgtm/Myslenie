import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon.jsx';
import { goBack, previousScreen } from '../router.jsx';

/** iOS page: large title that collapses into a translucent nav bar on scroll. */
export function Page({ title, eyebrow, back: parent, actions, children, className = '' }) {
  // Where the athlete came from; the parent screen when the page was opened directly.
  const [prev] = useState(previousScreen);
  const back = parent && (prev ? { href: prev.hash, label: prev.label } : parent);
  const onBack = (e) => {
    if (!prev || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    goBack();
  };
  const sentinel = useRef(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setCompact(!e.isIntersecting), { rootMargin: '-40px 0px 0px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    document.title = title ? `${title} · Swim Elite Pro` : 'Swim Elite Pro';
  }, [title]);
  return (
    <div className={`page ${className}`}>
      <div className={`navbar ${compact ? 'show' : ''}`} aria-hidden={!compact}>
        {back && (
          <a className="back-link nav-back" href={back.href} onClick={onBack} tabIndex={compact ? undefined : -1}>
            <Icon name="ChevronLeft" size={24} stroke={2.4} />
            {back.label}
          </a>
        )}
        <span style={{ maxWidth: '55%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>
        {actions && <div className="nav-actions">{actions}</div>}
      </div>
      {back && (
        <a className="back-link" href={back.href} onClick={onBack}>
          <Icon name="ChevronLeft" size={24} stroke={2.4} />
          {back.label}
        </a>
      )}
      <header className="page-head">
        <div style={{ minWidth: 0 }}>
          {eyebrow && <div className="eyebrow">{eyebrow}</div>}
          <h1>{title}</h1>
        </div>
        {actions && <div className="actions">{actions}</div>}
      </header>
      <div ref={sentinel} style={{ height: 1, marginTop: -1 }} />
      {children}
    </div>
  );
}
