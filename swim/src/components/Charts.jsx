import { useId, useMemo, useRef, useState, useLayoutEffect } from 'react';

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(320);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(120, e.contentRect.width)));
    ro.observe(el);
    setW(Math.max(120, el.clientWidth));
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function niceMax(v) {
  if (v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  const nf = [1, 2, 3, 4, 5, 6, 8, 10].find((x) => f <= x + 1e-9);
  return nf * exp;
}

/**
 * Vertical bar chart. data: [{ key, label, value, tip? }]; value null = no data (shown as a dash, not as zero).
 * Tap/hover a bar for its value; the latest bar is highlighted.
 */
export function BarChart({ data, height = 160, color = 'var(--blue)', format = (v) => v, goal, goalLabel, highlight = 'last', max: fixedMax, ariaLabel }) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState(null);
  const padL = 0;
  const padR = 34;
  const padT = 12;
  const padB = 22;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const max = fixedMax ?? niceMax(Math.max(goal || 0, ...data.map((d) => d.value), 0));
  const n = data.length || 1;
  const slot = innerW / n;
  const bw = Math.max(4, Math.min(28, slot * 0.58));
  const ticks = [0, max / 2, max];
  const labelEvery = Math.ceil(n / Math.max(1, Math.floor(innerW / 34)));
  const hi = highlight === 'last' ? n - 1 : highlight;

  return (
    <div className="chart" ref={ref} onMouseLeave={() => setActive(null)} role="img" aria-label={ariaLabel}>
      <svg height={height} viewBox={`0 0 ${width} ${height}`}>
        {ticks.map((t, i) => {
          const y = padT + innerH - (t / max) * innerH;
          return (
            <g key={i}>
              <line className="grid-line" x1={padL} x2={padL + innerW} y1={y} y2={y} style={i === 0 ? { strokeDasharray: 'none' } : undefined} />
              <text className="axis-text" x={width - padR + 6} y={y + 4}>
                {format(t, true)}
              </text>
            </g>
          );
        })}
        {goal > 0 && (
          <g>
            <line x1={padL} x2={padL + innerW} y1={padT + innerH - (goal / max) * innerH} y2={padT + innerH - (goal / max) * innerH} stroke="var(--green)" strokeWidth="1.5" strokeDasharray="5 4" />
            {goalLabel && (
              <text className="axis-text" x={padL + 2} y={padT + innerH - (goal / max) * innerH - 5} style={{ fill: 'var(--green)', fontWeight: 600 }}>
                {goalLabel}
              </text>
            )}
          </g>
        )}
        {data.map((d, i) => {
          const none = d.value == null;
          const h = max && !none ? (d.value / max) * innerH : 0;
          const x = padL + slot * i + (slot - bw) / 2;
          const y = padT + innerH - h;
          const isHi = active == null ? i === hi : i === active;
          return (
            <g key={d.key} onMouseEnter={() => setActive(i)} onClick={() => setActive(i === active ? null : i)} style={{ cursor: 'pointer' }}>
              <rect x={padL + slot * i} y={padT} width={slot} height={innerH} fill="transparent" />
              {none && <line x1={x + bw / 2 - 4} x2={x + bw / 2 + 4} y1={padT + innerH - 7} y2={padT + innerH - 7} stroke="var(--label-3)" strokeWidth="2" strokeLinecap="round" />}
              {!none && <rect
                className="bar-rect"
                x={x}
                y={h > 0 ? y : padT + innerH - 2}
                width={bw}
                height={Math.max(h, 2)}
                rx={Math.min(6, bw / 2)}
                fill={d.color || color}
                opacity={h > 0 ? (isHi ? 1 : 0.42) : 0.18}
              />}
              {i % labelEvery === 0 && (
                <text className="axis-text" x={Math.min(padL + innerW - 12, Math.max(14, x + bw / 2))} y={height - 5} textAnchor="middle" style={isHi ? { fill: 'var(--label)', fontWeight: 600 } : undefined}>
                  {d.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {active != null && data[active] && (
        <div className="tip" style={{ left: Math.min(width - 60, Math.max(60, padL + slot * active + slot / 2)), top: Math.max(44, padT + innerH - ((data[active].value ?? 0) / max) * innerH - 6) }}>
          <b>{data[active].value == null ? 'brak danych' : format(data[active].value)}</b>
          {data[active].tip || data[active].label}
        </div>
      )}
    </div>
  );
}

/**
 * Line chart over time. points: [{ id, t (ms timestamp), y, label, marker? }].
 * invert=true draws smaller values higher (swim times: faster = up).
 */
export function LineChart({ points, height = 200, color = 'var(--blue)', format = (v) => v, invert = false, target, targetLabel, formatX, ariaLabel }) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState(null);
  const gid = `lc${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const padL = 8;
  const padR = 56;
  const padT = 16;
  const padB = 24;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const geo = useMemo(() => {
    if (!points.length) return null;
    const ys = points.map((p) => p.y).concat(target ? [target] : []);
    let minY = Math.min(...ys);
    let maxY = Math.max(...ys);
    if (minY === maxY) {
      minY -= Math.max(1, minY * 0.02);
      maxY += Math.max(1, maxY * 0.02);
    }
    const pad = (maxY - minY) * 0.12;
    minY -= pad;
    maxY += pad;
    const t0 = points[0].t;
    const t1 = points[points.length - 1].t;
    const sx = (t) => (t1 === t0 ? padL + innerW / 2 : padL + ((t - t0) / (t1 - t0)) * innerW);
    const sy = (y) => {
      const r = (y - minY) / (maxY - minY);
      return padT + (invert ? r : 1 - r) * innerH;
    };
    const xy = points.map((p) => [sx(p.t), sy(p.y)]);
    // Monotone cubic (Fritsch–Carlson): smooth, but never overshoots the data.
    const nPts = xy.length;
    const dx = [];
    const m = [];
    for (let i = 0; i < nPts - 1; i++) {
      dx.push(xy[i + 1][0] - xy[i][0]);
      m.push(dx[i] === 0 ? 0 : (xy[i + 1][1] - xy[i][1]) / dx[i]);
    }
    const tan = xy.map((_, i) => {
      if (i === 0) return m[0] ?? 0;
      if (i === nPts - 1) return m[nPts - 2] ?? 0;
      return m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
    });
    let d = `M${xy[0][0]},${xy[0][1]}`;
    for (let i = 1; i < nPts; i++) {
      const [x0, y0] = xy[i - 1];
      const [x1, y1] = xy[i];
      const h = dx[i - 1];
      if (h === 0) {
        d += ` L${x1},${y1}`;
        continue;
      }
      d += ` C${x0 + h / 3},${y0 + (tan[i - 1] * h) / 3} ${x1 - h / 3},${y1 - (tan[i] * h) / 3} ${x1},${y1}`;
    }
    let len = 0;
    for (let i = 1; i < xy.length; i++) len += Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]) * 1.2;
    const area = `${d} L${xy[xy.length - 1][0]},${padT + innerH} L${xy[0][0]},${padT + innerH} Z`;
    const ticks = [minY + pad, (minY + maxY) / 2, maxY - pad];
    return { xy, d, area, len: Math.ceil(len) + 10, sy, ticks, t0, t1 };
  }, [points, width, height, invert, target, innerW, innerH]);

  if (!geo) return null;
  const nearest = (clientX) => {
    const rect = ref.current.getBoundingClientRect();
    const x = clientX - rect.left;
    let best = 0;
    geo.xy.forEach(([px], i) => {
      if (Math.abs(px - x) < Math.abs(geo.xy[best][0] - x)) best = i;
    });
    return best;
  };

  return (
    <div
      className="chart"
      ref={ref}
      role="img"
      aria-label={ariaLabel}
      onMouseMove={(e) => setActive(nearest(e.clientX))}
      onMouseLeave={() => setActive(null)}
      onTouchStart={(e) => setActive(nearest(e.touches[0].clientX))}
      onTouchMove={(e) => setActive(nearest(e.touches[0].clientX))}
    >
      <svg height={height} viewBox={`0 0 ${width} ${height}`}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {geo.ticks.map((t, i) => (
          <g key={i}>
            <line className="grid-line" x1={padL} x2={padL + innerW} y1={geo.sy(t)} y2={geo.sy(t)} />
            <text className="axis-text" x={width - padR + 8} y={geo.sy(t) + 4}>
              {format(t, true)}
            </text>
          </g>
        ))}
        {target && (
          <g>
            <line x1={padL} x2={padL + innerW} y1={geo.sy(target)} y2={geo.sy(target)} stroke="var(--green)" strokeWidth="1.5" strokeDasharray="5 4" />
            <text className="axis-text" x={padL + 2} y={geo.sy(target) - 6} style={{ fill: 'var(--green)', fontWeight: 600 }}>
              {targetLabel || 'Cel'}
            </text>
          </g>
        )}
        <path d={geo.area} fill={`url(#${gid})`} style={{ animation: 'fade-in .9s both' }} />
        <path className="line-path" d={geo.d} fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ '--len': geo.len }} />
        {geo.xy.map(([x, y], i) => (
          <circle
            key={points[i].id ?? i}
            cx={x}
            cy={y}
            r={active === i ? 6 : points[i].marker ? 4.5 : 3}
            fill={points[i].marker ? 'var(--pink)' : 'var(--card)'}
            stroke={points[i].marker ? 'var(--card)' : color}
            strokeWidth="2"
            style={{ transition: 'r .15s' }}
          />
        ))}
        {formatX && (
          <>
            <text className="axis-text" x={padL} y={height - 5}>
              {formatX(geo.t0)}
            </text>
            {geo.t1 !== geo.t0 && (
              <text className="axis-text" x={padL + innerW} y={height - 5} textAnchor="end">
                {formatX(geo.t1)}
              </text>
            )}
          </>
        )}
        {formatX && innerW > 260 && geo.t1 !== geo.t0 && (
          <text className="axis-text" x={padL + innerW / 2} y={height - 5} textAnchor="middle">
            {formatX((geo.t0 + geo.t1) / 2)}
          </text>
        )}
        {active != null && <line x1={geo.xy[active][0]} x2={geo.xy[active][0]} y1={padT} y2={padT + innerH} stroke="var(--separator-strong)" strokeWidth="1" />}
      </svg>
      {active != null && (
        <div className="tip" style={{ left: Math.min(width - 70, Math.max(70, geo.xy[active][0])), top: Math.max(40, geo.xy[active][1] - 8) }}>
          <b>{format(points[active].y)}</b>
          {points[active].label}
        </div>
      )}
    </div>
  );
}

/** Gradient arc with a light track and a small white marker on its tip. */
function Arc({ cx, r, stroke, value, color, colorTo, track, gradientId }) {
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <g>
      <defs>
        <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1={cx + r} y1={cx - r} x2={cx - r} y2={cx + r}>
          <stop offset="0%" style={{ stopColor: color }} />
          <stop offset="100%" style={{ stopColor: colorTo || color }} />
        </linearGradient>
      </defs>
      <circle cx={cx} cy={cx} r={r} fill="none" stroke={track} strokeWidth={stroke} />
      {v > 0 && <circle className="arc" cx={cx} cy={cx} r={r} fill="none" stroke={`url(#${gradientId})`} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} style={{ '--len': c }} />}
      {/* Tip marker; at zero it sits at the start in the ring's colour, so the ring never looks broken. */}
      <circle cx={cx + r} cy={cx} r={stroke * (v > 0 ? 0.2 : 0.32)} transform={`rotate(${v * 360} ${cx} ${cx})`} style={{ fill: v > 0 ? 'var(--arc-tip, #fff)' : color }} />
    </g>
  );
}

const useSvgId = () => `r${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

/** Concentric progress rings. rings: [{ value 0..1+, color, colorTo, track }] outer -> inner. */
export function Rings({ rings, size = 132, stroke = 10, gap = 6, children }) {
  const id = useSvgId();
  return (
    <div className="ring-box" style={{ width: size, height: size }}>
      <svg className="ring-svg" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        {rings.map((r, i) => (
          <Arc key={i} cx={size / 2} r={size / 2 - stroke / 2 - i * (stroke + gap)} stroke={stroke} gradientId={`${id}${i}`} {...r} />
        ))}
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  );
}

/** Single ring with centred label. */
export function Donut({ value, size = 96, stroke = 10, color = 'var(--green)', colorTo, track = 'var(--fill)', tip, children }) {
  const id = useSvgId();
  return (
    <div className="ring-box" style={{ width: size, height: size, '--arc-tip': tip }}>
      <svg className="ring-svg" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <Arc cx={size / 2} r={size / 2 - stroke / 2} stroke={stroke} value={value} color={color} colorTo={colorTo} track={track} gradientId={id} />
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  );
}

/** Horizontal stacked bar for shares, e.g. attendance breakdown. */
export function StackBar({ parts, height = 12 }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  return (
    <div style={{ display: 'flex', height, borderRadius: 99, overflow: 'hidden', background: 'var(--fill)', gap: total ? 2 : 0 }}>
      {total > 0 &&
        parts
          .filter((p) => p.value > 0)
          .map((p) => <div key={p.label} title={`${p.label}: ${p.value}`} style={{ flex: p.value, background: p.color, transition: 'flex .8s var(--ease-out)' }} />)}
    </div>
  );
}
