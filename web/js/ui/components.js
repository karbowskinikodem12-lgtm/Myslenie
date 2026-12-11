// Shared UI building blocks: icons, formatting, charts, the sound orb and the pulse waveform.

const P = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/>',
  heart: '<path d="M12 20s-7.5-4.6-9-9.3C1.9 7.2 4.2 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.8 1.2-1.7 2.8-2.8 4.8-2.8 3 0 5.3 2.7 4.2 6.2C19.5 15.4 12 20 12 20Z"/>',
  pulse: '<path d="M2 12h4l2.5-6 4 12 2.5-6H22"/>',
  sound: '<path d="M4 9v6M8 6v12M12 3v18M16 7v10M20 10v4"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="0.8" fill="currentColor"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  play: '<path d="M7 4.5v15l12.5-7.5L7 4.5Z" fill="currentColor"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  camera: '<path d="M4 8h3l2-2.5h6L17 8h3v11H4Z"/><circle cx="12" cy="13" r="3.5"/>',
  flash: '<path d="M13 2 5 14h6l-1 8 8-12h-6l1-8Z"/>',
  move: '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  warn: '<path d="M12 3 2 20h20L12 3Z"/><path d="M12 10v4M12 17v.5"/>',
  waves: '<path d="M2 9c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2"/>',
  rain: '<path d="M7 15a4.5 4.5 0 1 1 1.3-8.8A6 6 0 0 1 19.5 9a3.5 3.5 0 0 1-.5 6.9"/><path d="M8 18l-1 2.5M12 17l-1 3M16 18l-1 2.5"/>',
  wind: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8"/>',
  sparkles: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="M19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7L19 16Z"/>',
  pad: '<path d="M2 12c2-5 4-5 6 0s4 5 6 0 4-5 6 0"/>',
  bell: '<path d="M4 15c0-5 3.5-9 8-9s8 4 8 9H4Z"/><path d="M2 18h20M12 3v3"/>',
  hush: '<path d="M3 10h4M3 14h7M14 10h7M17 14h4M10 18h8"/>',
  lungs: '<path d="M12 4v8M12 12c-2 0-3-2-3-4M12 12c2 0 3-2 3-4"/><path d="M9 8C6 8 4 13 4 17c0 2 2 3 4 2 1.5-.7 2-2 2-4M15 8c3 0 5 5 5 9 0 2-2 3-4 2-1.5-.7-2-2-2-4"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  thumbUp: '<path d="M7 11v9H4v-9h3Zm0 0 4-7c1.5 0 2.5 1 2.2 2.6L12.5 10H19a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 17.8 20H7"/>',
  thumbDown: '<path d="M17 13V4h3v9h-3Zm0 0-4 7c-1.5 0-2.5-1-2.2-2.6L11.5 14H5a2 2 0 0 1-2-2.3l1.2-6A2 2 0 0 1 6.2 4H17"/>',
  minus: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
  phone: '<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M11 18.5h2"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
};

export function icon(name, size = 20, extra = '') {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${P[name] || ''}</svg>`;
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

export const Format = {
  bpm: (v) => (v === null || v === undefined ? '—' : Math.round(v).toString()),
  delta: (v) => (v === null || v === undefined ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toFixed(1)}`),
  clock(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const m = Math.floor(s / 60);
    return `${m}:${String(s % 60).padStart(2, '0')}`;
  },
  minutes(seconds) {
    const m = Math.round(seconds / 60);
    if (m < 1) return '< 1 min';
    if (m < 60) return `${m} min`;
    return `${Math.floor(m / 60)} h ${m % 60} min`;
  },
  date(seconds) {
    return new Date(seconds * 1000).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  },
  time(seconds) {
    return new Date(seconds * 1000).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  },
  relative(seconds) {
    const diff = Date.now() / 1000 - seconds;
    if (diff < 90) return 'just now';
    if (diff < 3600) return `${Math.round(diff / 60)} min ago`;
    if (diff < 86400) return `${Math.round(diff / 3600)} h ago`;
    const days = Math.round(diff / 86400);
    return days === 1 ? 'yesterday' : `${days} days ago`;
  },
};

/** HR line chart (SVG). series: [{t, bpm}], options: { baseline, height } */
export function lineChart(series, { baseline = null, height = 150, color = '#4da3ff', timeAxis = true } = {}) {
  if (!series || series.length < 2) {
    return `<div class="empty small">Not enough heart-rate data to draw a chart.</div>`;
  }
  const w = 320;
  const h = height;
  const pad = { l: 30, r: 8, t: 10, b: 20 };
  const ts = series.map((p) => p.t);
  const vs = series.map((p) => p.bpm);
  let lo = Math.min(...vs, baseline ?? Infinity);
  let hi = Math.max(...vs, baseline ?? -Infinity);
  lo = Math.floor(lo - 3);
  hi = Math.ceil(hi + 3);
  const t0 = Math.min(...ts);
  const t1 = Math.max(...ts);
  const x = (t) => pad.l + ((t - t0) / Math.max(1, t1 - t0)) * (w - pad.l - pad.r);
  const y = (v) => pad.t + (1 - (v - lo) / Math.max(1, hi - lo)) * (h - pad.t - pad.b);
  // Break the line where data is missing (gaps > 30 s) instead of drawing through them.
  let d = '';
  for (let i = 0; i < series.length; i++) {
    const gap = i > 0 && series[i].t - series[i - 1].t > 30;
    d += `${i === 0 || gap ? 'M' : 'L'}${x(series[i].t).toFixed(1)},${y(series[i].bpm).toFixed(1)} `;
  }
  const grid = [lo, Math.round((lo + hi) / 2), hi].map((v) => `
    <line x1="${pad.l}" x2="${w - pad.r}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(120,160,255,0.1)"/>
    <text x="${pad.l - 6}" y="${y(v) + 3}" text-anchor="end">${v}</text>`).join('');
  const base = baseline !== null ? `
    <line x1="${pad.l}" x2="${w - pad.r}" y1="${y(baseline)}" y2="${y(baseline)}" stroke="#35d39a" stroke-dasharray="4 4" stroke-width="1.2"/>
    <text x="${w - pad.r}" y="${y(baseline) - 4}" text-anchor="end" style="fill:#35d39a">baseline</text>` : '';
  const dur = t1 - t0;
  const xLabels = !timeAxis ? '' : `<text x="${pad.l}" y="${h - 4}">0:00</text><text x="${w - pad.r}" y="${h - 4}" text-anchor="end">${Format.clock(dur)}</text>`;
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Heart rate chart">
    <defs><linearGradient id="lg" x1="0" x2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="#3ee0ff"/></linearGradient></defs>
    ${grid}${base}
    <path d="${d}" fill="none" stroke="url(#lg)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
    ${xLabels}
  </svg>`;
}

/** Bars for the last seven days. days: [{day, minutes}] */
export function barChart(days) {
  const w = 320;
  const h = 130;
  const max = Math.max(10, ...days.map((d) => d.minutes));
  const bw = 28;
  const gap = (w - bw * 7) / 8;
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Minutes per day, last seven days">
    <defs><linearGradient id="bg" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#2f7bff"/><stop offset="1" stop-color="#3ee0ff"/></linearGradient></defs>
    ${days.map((d, i) => {
      const bh = Math.max(d.minutes > 0 ? 4 : 2, (d.minutes / max) * (h - 34));
      const x = gap + i * (bw + gap);
      const label = new Date(d.day * 1000).toLocaleDateString(undefined, { weekday: 'narrow' });
      return `<rect x="${x}" y="${h - 18 - bh}" width="${bw}" height="${bh}" rx="7" fill="${d.minutes > 0 ? 'url(#bg)' : 'rgba(255,255,255,0.08)'}"/>
        ${d.minutes > 0 ? `<text x="${x + bw / 2}" y="${h - 22 - bh}" text-anchor="middle">${Math.round(d.minutes)}</text>` : ''}
        <text x="${x + bw / 2}" y="${h - 4}" text-anchor="middle">${label}</text>`;
    }).join('')}
  </svg>`;
}

/** Progress ring (SVG) with text in the middle. */
export function ring(progress, inner, { size = 180, stroke = 10 } = {}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return `<svg class="progress-ring" viewBox="0 0 ${size} ${size}">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#4da3ff" stroke-width="${stroke}" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - progress)}" transform="rotate(-90 ${size / 2} ${size / 2})" style="transition: stroke-dashoffset 0.5s"/>
    <foreignObject x="0" y="0" width="${size}" height="${size}"><div xmlns="http://www.w3.org/1999/xhtml" style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">${inner}</div></foreignObject>
  </svg>`;
}

/** Draws the live PPG waveform (values −1…1) into a canvas. */
export function drawWave(canvas, values, { color = '#ff5f73', good = false } = {}) {
  if (!canvas) return;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(120,160,255,0.12)';
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();
  if (!values || values.length < 2) return;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = good ? color : 'rgba(159,176,214,0.6)';
  ctx.shadowColor = good ? color : 'transparent';
  ctx.shadowBlur = good ? 8 : 0;
  ctx.beginPath();
  values.forEach((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = h / 2 - v * (h / 2 - 4);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

/**
 * The sound orb: concentric, softly deforming rings. Brightness follows the audio level,
 * colour drifts from electric blue to teal/violet as the calm level rises, and the whole
 * orb swells with the breathing guide. Returns { update(meter), stop() }.
 */
export function createOrb(canvas) {
  let meter = { rms: 0.05, calm: 0, breath: 0, motion: 0.3, gate: 0 };
  let level = 0;
  let calm = 0;
  let breath = 0;
  let running = true;
  let frame = 0;
  const start = performance.now();
  const draw = () => {
    if (!running) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === 0) { frame = requestAnimationFrame(draw); return; }
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const t = (performance.now() - start) / 1000;
    level += (Math.min(1, meter.rms * 6 * Math.max(meter.gate, 0.25)) - level) * 0.08;
    calm += (meter.calm - calm) * 0.05;
    breath += (meter.breath - breath) * 0.15;
    const cx = w / 2;
    const cy = h / 2;
    const base = Math.min(w, h) * (0.26 + 0.05 * breath + 0.03 * level);
    // Colour: blue (#2f7bff) → teal (#3ee0ff) → violet (#8a7dff) with calm.
    const mix = (a, b, k) => a + (b - a) * k;
    const hue = calm < 0.5 ? mix(218, 190, calm * 2) : mix(190, 248, (calm - 0.5) * 2);
    const glow = ctx.createRadialGradient(cx, cy, base * 0.2, cx, cy, base * 1.9);
    glow.addColorStop(0, `hsla(${hue}, 100%, 65%, ${0.35 + level * 0.3})`);
    glow.addColorStop(0.5, `hsla(${hue}, 100%, 55%, ${0.10 + level * 0.1})`);
    glow.addColorStop(1, 'hsla(220, 100%, 50%, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, base * 1.9, 0, Math.PI * 2);
    ctx.fill();
    const rings = 5;
    for (let r = 0; r < rings; r++) {
      const k = r / rings;
      const radius = base * (0.55 + k * 0.75);
      const wobble = (2 + 6 * meter.motion * (1 - calm * 0.6)) * (0.4 + level);
      ctx.beginPath();
      for (let i = 0; i <= 96; i++) {
        const a = (i / 96) * Math.PI * 2;
        const n = Math.sin(a * 3 + t * (0.6 + r * 0.15)) * 0.5
          + Math.sin(a * 5 - t * (0.4 + r * 0.1) + r) * 0.3
          + Math.sin(a * 2 + t * 0.3 + r * 2) * 0.2;
        const rr = radius + n * wobble;
        const x = cx + Math.cos(a) * rr;
        const y = cy + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = `hsla(${hue + r * 6}, 100%, ${62 + r * 4}%, ${0.55 - k * 0.4})`;
      ctx.lineWidth = 1.6 - k * 0.8;
      ctx.stroke();
    }
    const core = ctx.createRadialGradient(cx, cy - base * 0.2, 0, cx, cy, base * 0.6);
    core.addColorStop(0, `hsla(${hue}, 100%, 80%, ${0.5 + level * 0.4})`);
    core.addColorStop(1, `hsla(${hue}, 100%, 50%, 0.04)`);
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, base * 0.6, 0, Math.PI * 2);
    ctx.fill();
    frame = requestAnimationFrame(draw);
  };
  draw();
  return {
    update(m) { if (m) meter = m; },
    stop() { running = false; cancelAnimationFrame(frame); },
  };
}

/** Bottom sheet helper. Returns { el, close }. */
export function openSheet(html, { onClose } = {}) {
  const root = document.getElementById('overlay-root');
  const backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop';
  const sheet = document.createElement('div');
  sheet.className = 'sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.innerHTML = `<div class="grabber"></div><div>${html}</div>`;
  root.append(backdrop, sheet);
  const close = () => {
    backdrop.remove();
    sheet.remove();
    onClose?.();
  };
  backdrop.addEventListener('click', close);
  return { el: sheet, close };
}

export function rangeFill(input) {
  const min = Number(input.min || 0);
  const max = Number(input.max || 100);
  input.style.setProperty('--fill', `${((Number(input.value) - min) / (max - min)) * 100}%`);
}
