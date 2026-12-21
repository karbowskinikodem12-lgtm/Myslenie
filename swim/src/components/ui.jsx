import { useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './Icon.jsx';

export function Card({ as: As = 'div', className = '', children, ...rest }) {
  return (
    <As className={`card ${className}`} {...rest}>
      {children}
    </As>
  );
}

export function CardHead({ icon, color, title, right, href }) {
  return (
    <div className="card-head">
      <span className="label" style={{ color }}>
        {icon && <Icon name={icon} size={17} stroke={2.3} />}
        {title}
      </span>
      {right}
      {href && (
        <span className="more">
          <Icon name="ChevronRight" size={18} />
        </span>
      )}
    </div>
  );
}

export function StatTile({ icon, color = 'var(--blue)', label, value, unit, sub, style }) {
  return (
    <div className="stat-tile" style={style}>
      <div className="k">
        {icon && (
          <span style={{ color }}>
            <Icon name={icon} size={15} stroke={2.4} />
          </span>
        )}
        {label}
      </div>
      <div className="metric sm">
        {value}
        {unit && <span className="unit">{unit}</span>}
      </div>
      {sub && <div className="sub">{sub}</div>}
    </div>
  );
}

export function List({ header, footer, children, className = '', style }) {
  return (
    <div style={style}>
      {header && <div className="list-header">{header}</div>}
      <div className={`list ${className}`}>{children}</div>
      {footer && <div className="list-footer">{footer}</div>}
    </div>
  );
}

export function Row({ icon, iconColor, iconNode, title, subtitle, value, chevron, onClick, href, className = '', children, ...rest }) {
  const content = (
    <>
      {iconNode}
      {icon && (
        <span className="icon-chip" style={{ background: iconColor }}>
          <Icon name={icon} size={17} stroke={2.2} />
        </span>
      )}
      <div className="lmain">
        <div className="ltitle">{title}</div>
        {subtitle && <div className="lsub">{subtitle}</div>}
      </div>
      {children}
      {value != null && value !== '' && <div className="lvalue">{value}</div>}
      {(chevron ?? (onClick || href)) && (
        <span className="chev">
          <Icon name="ChevronRight" size={18} />
        </span>
      )}
    </>
  );
  const cls = `lrow ${icon || iconNode ? 'has-icon' : ''} ${className}`;
  if (href)
    return (
      <a className={cls} href={href} {...rest}>
        {content}
      </a>
    );
  if (onClick)
    return (
      <button type="button" className={cls} onClick={onClick} {...rest}>
        {content}
      </button>
    );
  return (
    <div className={cls} {...rest}>
      {content}
    </div>
  );
}

export function Button({ variant = '', size = '', icon, children, className = '', color, style, ...rest }) {
  return (
    <button type="button" className={`btn ${variant} ${size} ${className}`} style={color ? { '--c': color, ...style } : style} {...rest}>
      {icon && <Icon name={icon} size={size === 'sm' ? 15 : 18} stroke={2.4} />}
      {children}
    </button>
  );
}

export function IconButton({ icon, label, variant = '', size = 18, ...rest }) {
  return (
    <button type="button" className={`icon-btn ${variant}`} aria-label={label} title={label} {...rest}>
      <Icon name={icon} size={size} stroke={2.4} />
    </button>
  );
}

/** iOS segmented control with a sliding thumb. */
export function Segmented({ options, value, onChange, size = '', style, ariaLabel }) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setW((el.clientWidth - 4) / options.length);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [options.length]);
  return (
    <div className={`segmented ${size}`} ref={ref} style={style} role="group" aria-label={ariaLabel}>
      <span className="thumb" style={{ width: w, transform: `translateX(${idx * w}px)`, opacity: w ? 1 : 0 }} />
      {options.map((o) => (
        <button key={String(o.value)} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chip({ on, color, onClick, children, dot }) {
  return (
    <button type="button" className={`chip ${on ? 'on' : ''}`} style={color ? { '--c': color } : undefined} onClick={onClick} aria-pressed={!!on}>
      {dot && <span className="dot" style={{ '--c': color }} />}
      {children}
    </button>
  );
}

export function Pill({ color, solid, children, className = '', icon }) {
  return (
    <span className={`pill ${solid ? 'solid' : ''} ${className}`} style={color ? { '--c': color } : undefined}>
      {icon && <Icon name={icon} size={12} stroke={2.6} />}
      {children}
    </span>
  );
}

export function ProgressBar({ value, color, height }) {
  const pct = Math.round(Math.max(0, Math.min(1, value || 0)) * 100);
  return (
    <div className="bar" style={height ? { height } : undefined} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${pct}%`, '--c': color }} />
    </div>
  );
}

export function EmptyState({ icon = 'Inbox', color, title, text, action, onAction, compact }) {
  return (
    <div className={`empty ${compact ? 'compact' : ''}`} style={color ? { '--c': color } : undefined}>
      <div className="empty-icon">
        <Icon name={icon} size={compact ? 22 : 30} stroke={2} />
      </div>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action && (
        <Button icon="Plus" onClick={onAction} size={compact ? 'sm' : ''}>
          {action}
        </Button>
      )}
    </div>
  );
}

export function Avatar({ photo, name = '', size = 40 }) {
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || '';
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {photo ? <img src={photo} alt="" /> : initials || <Icon name="User" size={size * 0.55} />}
    </span>
  );
}

export function Notice({ icon = 'Info', color, title, text, action, onAction }) {
  return (
    <div className="notice" style={color ? { '--c': color } : undefined}>
      <span className="icon-chip">
        <Icon name={icon} size={17} stroke={2.3} />
      </span>
      <div className="grow">
        <div className="t-subhead" style={{ fontWeight: 600 }}>
          {title}
        </div>
        {text && <div className="t-footnote muted">{text}</div>}
      </div>
      {action && (
        <Button size="sm" variant="tinted" color={color} onClick={onAction}>
          {action}
        </Button>
      )}
    </div>
  );
}

export function Medal({ place }) {
  const p = Number(place);
  if (!p) return null;
  return <span className={`medal ${p <= 3 ? `p${p}` : 'px'}`}>{p}</span>;
}

export function SectionTitle({ title, action, onAction, href }) {
  return (
    <div className="section-title">
      <h2>{title}</h2>
      {href ? <a href={href}>{action}</a> : action ? <button type="button" onClick={onAction}>{action}</button> : null}
    </div>
  );
}
