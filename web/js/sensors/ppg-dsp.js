// Camera photoplethysmography (PPG) — signal processing.
//
// With a fingertip resting over the iPhone's rear camera (ideally with the flash on), every
// heartbeat pushes a little more blood into the fingertip, which absorbs a little more
// light. The camera sees this as a tiny periodic dip in brightness. This module turns the
// per-frame average colour into a heart-rate estimate.
//
// Honesty rules enforced here:
//  • No finger over the lens → no reading. Nothing is ever interpolated or guessed.
//  • A reading is published only when two independent estimates agree:
//      1. the dominant frequency of the last ~10 s (harmonic-aware spectrum), and
//      2. the median interval between individually detected beats,
//    and the beats are regular enough and the spectrum is clean enough.
//  • Sudden large swings (finger moved, pressure changed, exposure jump) reset the window.
//
// Pure JavaScript, no DOM: unit-tested in Node with synthetic signals (web-tests/).

import { Stats, clamp } from '../core/models.js';

const TWO_PI = 2 * Math.PI;

/** RBJ biquad (Direct Form I) used for the band-pass. */
class Biquad {
  constructor(type, fc, fs, q = Math.SQRT1_2) {
    const w0 = TWO_PI * fc / fs;
    const cos = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * q);
    let b0;
    let b1;
    let b2;
    if (type === 'lowpass') {
      b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2;
    } else {
      b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2;
    }
    const a0 = 1 + alpha;
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0;
    this.a1 = (-2 * cos) / a0; this.a2 = (1 - alpha) / a0;
    this.reset();
  }

  reset(value = 0) {
    this.x1 = value; this.x2 = value; this.y1 = 0; this.y2 = 0;
  }

  process(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x;
    this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

/** One colour channel: DC tracking, band-pass, ring buffer of the normalised AC signal. */
class ChannelPipeline {
  constructor(fs) {
    this.fs = fs;
    this.hp1 = new Biquad('highpass', 0.6, fs);
    this.hp2 = new Biquad('highpass', 0.6, fs);
    this.lp1 = new Biquad('lowpass', 4.0, fs);
    this.lp2 = new Biquad('lowpass', 4.0, fs);
    this.dc = null;
  }

  reset() {
    this.hp1.reset(); this.hp2.reset(); this.lp1.reset(); this.lp2.reset();
    this.dc = null;
  }

  /** Returns the AC component in per-mille of the DC level, inverted so a beat points up. */
  process(value) {
    if (this.dc === null) {
      this.dc = value;
      this.hp1.reset(value);
    }
    this.dc += (value - this.dc) * 0.02;
    const rel = (-(value - this.dc) / Math.max(this.dc, 1)) * 1000;
    const hp = this.hp2.process(this.hp1.process(rel));
    return this.lp2.process(this.lp1.process(hp));
  }
}

export const PPG_CONFIG = {
  /** Internal uniform sample rate after resampling camera frames (Hz). */
  fs: 30,
  /** Analysis window for each estimate (s). */
  windowSeconds: 10,
  /** Minimum clean data before the first estimate (s). */
  minimumSeconds: 7,
  /** Ignore this long after the finger lands or after an artefact (filter settling). */
  settleSeconds: 2.5,
  /** Fraction of the frame that must look like a lit fingertip. */
  minimumCoverage: 0.8,
  /** Heart-rate search band (bpm). */
  minBPM: 40,
  maxBPM: 200,
  /** Quality gates. */
  minimumSNR: 0.55,
  minimumRegularity: 0.65,
  maximumDisagreement: 0.1,
  minimumTemplateCorrelation: 0.6,
  /** Sample magnitude above this multiple of the typical amplitude is an artefact. */
  artifactFactor: 6,
};

/**
 * Decides per pixel whether it looks like light shining through a fingertip:
 * bright enough and strongly red (blood absorbs green and blue).
 */
export function classifyPixel(r, g, b) {
  return r > 50 && r > g * 1.35 && r > b * 1.35;
}

/**
 * Summarise an RGBA frame (Uint8ClampedArray from getImageData).
 * Returns channel means plus the fraction of fingertip-like pixels.
 */
export function summariseFrame(data) {
  let r = 0;
  let g = 0;
  let b = 0;
  let finger = 0;
  const n = data.length / 4;
  for (let i = 0; i < data.length; i += 4) {
    const pr = data[i];
    const pg = data[i + 1];
    const pb = data[i + 2];
    r += pr; g += pg; b += pb;
    if (classifyPixel(pr, pg, pb)) finger += 1;
  }
  return { r: r / n, g: g / n, b: b / n, coverage: finger / n };
}

/**
 * Frequency analysis with a Hann window at 1/6 bpm resolution. Each candidate fundamental
 * is scored together with its second harmonic, so the dicrotic notch (which puts energy at
 * 2× the heart rate) cannot fool it into doubling.
 */
export function spectralEstimate(x, fs, minBPM, maxBPM) {
  const n = x.length;
  if (n < fs * 4) return null;
  const mean = Stats.mean(x);
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    w[i] = (x[i] - mean) * (0.5 - 0.5 * Math.cos((TWO_PI * i) / (n - 1)));
  }
  // One power spectrum on a fixed grid (0.6 Hz … 5 Hz, 1/6 bpm steps); every lookup below
  // reuses it. Each bin is a single-frequency DFT computed with a rotating phasor.
  const df = 1 / 360;
  const base = 0.6;
  const nyquist = fs / 2;
  const top = Math.min(5, nyquist - 0.1);
  const bins = Math.floor((top - base) / df) + 1;
  const P = new Float64Array(bins);
  for (let k = 0; k < bins; k++) {
    const step = (TWO_PI * (base + k * df)) / fs;
    const cs = Math.cos(step);
    const sn = Math.sin(step);
    let c = 1;
    let s = 0;
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      re += w[i] * c;
      im -= w[i] * s;
      const c2 = c * cs - s * sn;
      s = s * cs + c * sn;
      c = c2;
    }
    P[k] = re * re + im * im;
  }
  const at = (f) => {
    const k = Math.round((f - base) / df);
    return k >= 0 && k < bins ? P[k] : 0;
  };
  let total = 0;
  for (let k = 0; k < bins; k++) total += P[k];
  if (total <= 0) return null;

  const kMin = Math.round((minBPM / 60 - base) / df);
  const kMax = Math.min(bins - 1, Math.round((maxBPM / 60 - base) / df));
  let best = -1;
  let bestScore = -1;
  for (let k = kMin; k <= kMax; k++) {
    const f = base + k * df;
    const score = P[k] + 0.5 * at(2 * f);
    if (score > bestScore) { bestScore = score; best = k; }
  }
  // The harmonic score can favour f/2 when a strong peak sits at f. If the chosen
  // fundamental bin itself carries little energy, prefer the doubled frequency.
  const doubledK = Math.round((2 * (base + best * df) - base) / df);
  if (doubledK <= kMax && P[best] < 0.25 * P[doubledK]) best = doubledK;
  // Conversely, a real pulse has no energy below its fundamental. Clear energy at half the
  // chosen frequency means the chosen peak is a harmonic and the true rate is half.
  const halfK = Math.round(((base + best * df) / 2 - base) / df);
  if (halfK >= kMin) {
    let halfPeak = 0;
    for (let k = Math.max(0, halfK - 3); k <= Math.min(bins - 1, halfK + 3); k++) halfPeak = Math.max(halfPeak, P[k]);
    if (halfPeak > 0.3 * P[best]) {
      best = halfK;
      for (let k = Math.max(0, halfK - 3); k <= Math.min(bins - 1, halfK + 3); k++) if (P[k] > P[best]) best = k;
    }
  }
  // Parabolic refinement.
  let f0 = base + best * df;
  if (best > 0 && best < bins - 1) {
    const a = P[best - 1];
    const b = P[best];
    const c = P[best + 1];
    const denom = a - 2 * b + c;
    if (denom < 0) f0 += clamp((0.5 * (a - c)) / denom, -0.5, 0.5) * df;
  }
  // Energy within ±0.1 Hz of the fundamental and its harmonics, relative to the band.
  const near = (fc) => {
    let sum = 0;
    const k0 = Math.round((fc - 0.1 - base) / df);
    const k1 = Math.round((fc + 0.1 - base) / df);
    for (let k = Math.max(0, k0); k <= Math.min(bins - 1, k1); k++) sum += P[k];
    return sum;
  };
  const signal = near(f0) + near(2 * f0) + near(3 * f0);
  return { bpm: f0 * 60, snr: clamp(signal / total, 0, 1) };
}

/**
 * Beat detection: local maxima above an adaptive threshold. When an expected rate is known
 * (from the spectrum), a beat must be the highest point within ±35 % of the expected
 * interval, which rejects dicrotic notches and noise wiggles. Returns beat times (s),
 * the median-interval rate and how regular the intervals are.
 */
export function detectBeats(x, times, fs, minBPM, maxBPM, expectedBPM = null) {
  const n = x.length;
  const amp = Stats.median(x.map(Math.abs)) || 0;
  const threshold = amp * 0.3;
  const expectedIBI = expectedBPM ? 60 / expectedBPM : null;
  const minGap = expectedIBI ? expectedIBI * 0.6 : 60 / maxBPM;
  const halfWin = Math.max(2, Math.round(fs * (expectedIBI ? expectedIBI * 0.35 : 0.15)));
  const beats = [];
  for (let i = 1; i < n - 1; i++) {
    const v = x[i];
    if (v <= threshold) continue;
    let isMax = true;
    for (let k = Math.max(0, i - halfWin); k <= Math.min(n - 1, i + halfWin); k++) {
      if (x[k] > v) { isMax = false; break; }
    }
    if (!isMax) continue;
    // Peaks too close to the window edges may be partial.
    if (i < halfWin / 2 || i > n - 1 - halfWin / 2) continue;
    // Sub-sample peak position (parabolic) for more precise intervals.
    const a = x[i - 1];
    const c = x[i + 1];
    const denom = a - 2 * v + c;
    const offset = denom < 0 ? clamp((0.5 * (a - c)) / denom, -0.5, 0.5) : 0;
    const t = times[i] + offset / fs;
    if (beats.length && t - beats[beats.length - 1] < minGap) continue;
    beats.push(t);
  }
  const intervals = [];
  for (let i = 1; i < beats.length; i++) {
    const ibi = beats[i] - beats[i - 1];
    if (ibi >= 60 / maxBPM && ibi <= 60 / minBPM) intervals.push(ibi);
  }
  if (intervals.length < 3) return { beats, bpm: null, regularity: 0 };
  const median = Stats.median(intervals);
  const regular = intervals.filter((v) => Math.abs(v - median) / median < 0.2).length;
  return { beats, bpm: 60 / median, regularity: regular / intervals.length };
}

/**
 * Template-matching signal quality (a standard PPG quality index): real heartbeats in a
 * short window all have nearly the same shape, noise peaks do not. Each beat segment is
 * correlated with the average beat; returns the mean correlation (−1…1).
 */
export function beatTemplateCorrelation(x, times, beats, bpm, fs) {
  if (!bpm || beats.length < 4) return 0;
  const ibi = 60 / bpm;
  const before = Math.round(0.3 * ibi * fs);
  const after = Math.round(0.5 * ibi * fs);
  const length = before + after + 1;
  const t0 = times[0];
  const segments = [];
  for (const b of beats) {
    const centre = Math.round((b - t0) * fs);
    const start = centre - before;
    if (start < 0 || start + length > x.length) continue;
    segments.push(x.slice(start, start + length));
  }
  if (segments.length < 3) return 0;
  const template = new Array(length).fill(0);
  for (const seg of segments) for (let i = 0; i < length; i++) template[i] += seg[i] / segments.length;
  const corr = (a, b) => {
    const ma = Stats.mean(a);
    const mb = Stats.mean(b);
    let num = 0;
    let da = 0;
    let dbb = 0;
    for (let i = 0; i < a.length; i++) {
      num += (a[i] - ma) * (b[i] - mb);
      da += (a[i] - ma) ** 2;
      dbb += (b[i] - mb) ** 2;
    }
    return da > 0 && dbb > 0 ? num / Math.sqrt(da * dbb) : 0;
  };
  return Stats.mean(segments.map((seg) => corr(seg, template)));
}

/**
 * Streaming analyser. Feed camera frame summaries with timestamps (seconds); call
 * `estimate(now)` about once a second.
 */
export class PulseAnalyzer {
  constructor(config = {}) {
    this.cfg = { ...PPG_CONFIG, ...config };
    this.red = new ChannelPipeline(this.cfg.fs);
    this.green = new ChannelPipeline(this.cfg.fs);
    this.reset('noFinger');
  }

  reset(status) {
    this.red.reset();
    this.green.reset();
    this.times = [];
    this.redAC = [];
    this.greenAC = [];
    this.lastRaw = null;
    this.nextGridTime = null;
    this.cleanSince = null;
    this.status = status;
    this.coverage = 0;
    this.lastEstimate = null;
    this.brightness = 0;
  }

  /** frame: { r, g, b, coverage } channel means 0–255 and fingertip-pixel fraction. */
  pushFrame(t, frame) {
    this.coverage = frame.coverage;
    this.brightness = frame.r;
    const fingerPresent = frame.coverage >= this.cfg.minimumCoverage;
    if (!fingerPresent) {
      if (this.status !== 'noFinger') this.reset('noFinger');
      return;
    }
    if (this.status === 'noFinger') {
      this.reset('settling');
      this.cleanSince = t;
    }
    if (this.lastRaw && t <= this.lastRaw.t) return;
    if (this.lastRaw && t - this.lastRaw.t > 0.5) {
      // A long gap (tab hidden, camera stall): start over rather than bridge the gap.
      this.reset('settling');
      this.cleanSince = t;
    }
    const dt = 1 / this.cfg.fs;
    if (this.nextGridTime === null) this.nextGridTime = t;
    const prev = this.lastRaw || { t, r: frame.r, g: frame.g };
    // Linear interpolation onto a uniform grid.
    while (this.nextGridTime <= t) {
      const span = t - prev.t;
      const a = span > 0 ? (this.nextGridTime - prev.t) / span : 1;
      const r = prev.r + (frame.r - prev.r) * a;
      const g = prev.g + (frame.g - prev.g) * a;
      this.pushGridSample(this.nextGridTime, r, g);
      this.nextGridTime += dt;
    }
    this.lastRaw = { t, r: frame.r, g: frame.g };
  }

  pushGridSample(t, r, g) {
    const rv = this.red.process(r);
    const gv = this.green.process(g);
    // Artefact check against the typical amplitude of the recent clean signal.
    if (t - this.cleanSince > this.cfg.settleSeconds && this.redAC.length > this.cfg.fs * 3) {
      const recentR = this.redAC.slice(-this.cfg.fs * 4).map(Math.abs);
      const recentG = this.greenAC.slice(-this.cfg.fs * 4).map(Math.abs);
      const typR = Stats.median(recentR) || 0;
      const typG = Stats.median(recentG) || 0;
      const k = this.cfg.artifactFactor;
      if ((typR > 0 && Math.abs(rv) > k * typR * 1.5 && Math.abs(rv) > 2)
        || (typG > 0 && Math.abs(gv) > k * typG * 1.5 && Math.abs(gv) > 2)) {
        this.times = [];
        this.redAC = [];
        this.greenAC = [];
        this.cleanSince = t;
        this.status = 'artifact';
        this.lastEstimate = null;
        return;
      }
    }
    if (t - this.cleanSince < this.cfg.settleSeconds) {
      if (this.status !== 'artifact') this.status = 'settling';
      return;
    }
    this.times.push(t);
    this.redAC.push(rv);
    this.greenAC.push(gv);
    const max = this.cfg.fs * (this.cfg.windowSeconds + 1);
    if (this.times.length > max) {
      const drop = this.times.length - max;
      this.times.splice(0, drop);
      this.redAC.splice(0, drop);
      this.greenAC.splice(0, drop);
    }
  }

  /** Seconds of clean, usable signal currently in the window. */
  get cleanSeconds() {
    return this.times.length / this.cfg.fs;
  }

  /**
   * Returns { status, bpm|null, quality 0…1, coverage, progress 0…1, hint }.
   * status: noFinger | settling | artifact | searching | good
   */
  estimate() {
    const cfg = this.cfg;
    if (this.status === 'noFinger') {
      return { status: 'noFinger', bpm: null, quality: 0, coverage: this.coverage, progress: 0 };
    }
    const seconds = this.cleanSeconds;
    const progress = clamp(seconds / cfg.minimumSeconds, 0, 1);
    if (seconds < cfg.minimumSeconds) {
      const status = this.status === 'artifact' ? 'artifact' : 'settling';
      return { status, bpm: null, quality: 0, coverage: this.coverage, progress };
    }
    const n = Math.min(this.times.length, cfg.fs * cfg.windowSeconds);
    const times = this.times.slice(-n);
    const candidates = [this.redAC.slice(-n), this.greenAC.slice(-n)].map((x) => {
      const spec = spectralEstimate(x, cfg.fs, cfg.minBPM, cfg.maxBPM);
      if (!spec) return null;
      const beats = detectBeats(x, times, cfg.fs, cfg.minBPM, cfg.maxBPM, spec ? spec.bpm : null);
      const disagreement = beats.bpm ? Math.abs(beats.bpm - spec.bpm) / spec.bpm : 1;
      const template = beatTemplateCorrelation(x, times, beats.beats, beats.bpm, cfg.fs);
      const quality = clamp(
        0.4 * clamp((spec.snr - 0.3) / 0.5, 0, 1)
        + 0.2 * beats.regularity
        + 0.3 * clamp((template - 0.5) / 0.4, 0, 1)
        + 0.1 * clamp(1 - disagreement / 0.2, 0, 1),
        0, 1,
      );
      return { spec, beats, disagreement, template, quality };
    }).filter(Boolean);
    if (!candidates.length) {
      return { status: 'searching', bpm: null, quality: 0, coverage: this.coverage, progress: 1 };
    }
    candidates.sort((a, b) => b.quality - a.quality);
    const best = candidates[0];
    const accepted = best.spec.snr >= cfg.minimumSNR
      && best.beats.regularity >= cfg.minimumRegularity
      && best.template >= cfg.minimumTemplateCorrelation
      && best.disagreement <= cfg.maximumDisagreement;
    if (!accepted) {
      this.status = 'searching';
      return {
        status: 'searching', bpm: null, quality: best.quality, coverage: this.coverage, progress: 1,
      };
    }
    this.status = 'good';
    // Average the two agreeing estimates.
    const bpm = (best.spec.bpm + best.beats.bpm) / 2;
    this.lastEstimate = bpm;
    return {
      status: 'good', bpm, quality: best.quality, coverage: this.coverage, progress: 1,
      lastBeat: best.beats.beats[best.beats.beats.length - 1] ?? null,
    };
  }

  /** The most recent ~seconds of the cleaner channel, for drawing the live waveform. */
  waveform(seconds = 5) {
    const n = Math.min(this.times.length, Math.round(this.cfg.fs * seconds));
    if (n < 2) return [];
    const r = this.redAC.slice(-n);
    const g = this.greenAC.slice(-n);
    const ampR = Stats.median(r.map(Math.abs)) || 1;
    const ampG = Stats.median(g.map(Math.abs)) || 1;
    // Show whichever channel currently has the larger relative pulse.
    const use = ampG > ampR * 1.2 ? g : r;
    const amp = (use === g ? ampG : ampR) * 3;
    return use.map((v) => clamp(v / amp, -1, 1));
  }
}

export const PPG_STATUS_TEXT = {
  noFinger: 'Cover the rear camera and flash with your fingertip',
  settling: 'Finger detected — hold still…',
  artifact: 'Movement detected — keep your finger still',
  searching: 'Looking for a clear pulse — rest your finger lightly',
  good: 'Pulse detected',
};
