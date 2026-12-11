// Core models and statistics — a direct port of MindStrong/Core (Swift).
// Pure JavaScript with no DOM access, so it runs in the browser and in Node tests.
// All times are in seconds (Date.now() / 1000).

/** Physiologically plausible heart rate. Anything outside is treated as a sensor glitch. */
export const PLAUSIBLE_MIN = 25;
export const PLAUSIBLE_MAX = 230;
export const isPlausible = (bpm) => Number.isFinite(bpm) && bpm >= PLAUSIBLE_MIN && bpm <= PLAUSIBLE_MAX;

export const clamp = (x, lo, hi) => Math.min(Math.max(x, lo), hi);
export const nowSeconds = () => Date.now() / 1000;

/**
 * How sensitive the adaptive engine is to sustained changes. All thresholds are multiples
 * of the user's own variability — there are no universal bpm cut-offs.
 */
export const SENSITIVITY = {
  gentle: {
    id: 'gentle', title: 'Gentle', explanation: 'Reacts only to large, long-lasting changes.',
    elevationUnits: 3.0, sustainSeconds: 40, breathingOfferSeconds: 150,
  },
  balanced: {
    id: 'balanced', title: 'Balanced', explanation: 'A middle ground for most people.',
    elevationUnits: 2.2, sustainSeconds: 25, breathingOfferSeconds: 100,
  },
  responsive: {
    id: 'responsive', title: 'Responsive', explanation: 'Reacts to smaller, shorter changes.',
    elevationUnits: 1.6, sustainSeconds: 15, breathingOfferSeconds: 70,
  },
};

export const Stats = {
  mean(v) {
    if (!v.length) return null;
    let s = 0;
    for (const x of v) s += x;
    return s / v.length;
  },
  median(v) {
    if (!v.length) return null;
    const s = [...v].sort((a, b) => a - b);
    const m = s.length >> 1;
    return s.length % 2 === 0 ? (s[m - 1] + s[m]) / 2 : s[m];
  },
  /** Percentile with linear interpolation, p in 0…1. */
  percentile(v, p) {
    if (!v.length) return null;
    const s = [...v].sort((a, b) => a - b);
    const pos = clamp(p, 0, 1) * (s.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return s[lo] + (s[hi] - s[lo]) * (pos - lo);
  },
  /** Median absolute deviation. */
  mad(v) {
    const med = Stats.median(v);
    if (med === null) return null;
    return Stats.median(v.map((x) => Math.abs(x - med)));
  },
  standardDeviation(v) {
    if (v.length < 2) return null;
    const m = Stats.mean(v);
    let acc = 0;
    for (const x of v) acc += (x - m) * (x - m);
    return Math.sqrt(acc / (v.length - 1));
  },
  slope(x, y) {
    if (x.length !== y.length || x.length < 2) return null;
    const mx = Stats.mean(x);
    const my = Stats.mean(y);
    let num = 0;
    let den = 0;
    for (let i = 0; i < x.length; i++) {
      num += (x[i] - mx) * (y[i] - my);
      den += (x[i] - mx) * (x[i] - mx);
    }
    return den > 0 ? num / den : null;
  },
};
