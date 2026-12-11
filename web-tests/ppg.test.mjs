// Tests for the camera PPG analyser using synthetic signals that mimic real fingertip
// recordings (pulse shape with dicrotic notch, heart-rate variability, breathing-related
// baseline wander, sensor noise, irregular camera frame timing).
// These signals exist only in this test file — the app never generates heart-rate data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PulseAnalyzer, spectralEstimate, summariseFrame } from '../web/js/sensors/ppg-dsp.js';

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function gauss(r) {
  return Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
}

/**
 * Generates camera frames. bpmAt(t) gives the heart rate; options add noise and artefacts.
 * Returns [{ t, frame }].
 */
function synth({ seconds, bpmAt, seed = 1, noise = 0.15, acPercent = 0.8, fps = 30,
  jitter = 0.004, motion = [], pulse = true, coverage = 0.95 }) {
  const r = rng(seed);
  // Beat times with ±3 % variability.
  const beats = [];
  let tb = 0.3;
  while (tb < seconds + 2) {
    beats.push(tb);
    tb += (60 / bpmAt(tb)) * (1 + 0.03 * gauss(r));
  }
  const shape = (t) => {
    // Sum over nearby beats: systolic peak + dicrotic wave.
    let v = 0;
    for (const b of beats) {
      const d = t - b;
      if (d < -0.3 || d > 1.2) continue;
      v += Math.exp(-((d - 0.12) ** 2) / (2 * 0.06 ** 2));
      v += 0.35 * Math.exp(-((d - 0.42) ** 2) / (2 * 0.08 ** 2));
    }
    return v;
  };
  const frames = [];
  let t = 0;
  while (t < seconds) {
    const resp = Math.sin(2 * Math.PI * 0.22 * t) * 0.6 + Math.sin(2 * Math.PI * 0.05 * t) * 1.5;
    let dcR = 205 + resp;
    let dcG = 48 + resp * 0.2;
    let ac = pulse ? shape(t) : 0;
    for (const m of motion) {
      if (t >= m.from && t < m.to) {
        dcR += 25 * Math.sin(2 * Math.PI * 1.3 * t) + 15 * gauss(r);
        dcG += 6 * Math.sin(2 * Math.PI * 1.3 * t);
      }
    }
    const red = dcR * (1 - (acPercent / 100) * ac) + noise * gauss(r);
    const green = dcG * (1 - (acPercent * 1.5 / 100) * ac) + noise * gauss(r);
    frames.push({ t, frame: { r: red, g: green, b: 20, coverage } });
    t += 1 / fps + jitter * gauss(r);
    if (t <= frames[frames.length - 1].t) t = frames[frames.length - 1].t + 0.005;
  }
  return frames;
}

/** Runs the analyser, estimating once per second. Returns [{ t, result }]. */
function run(frames) {
  const a = new PulseAnalyzer();
  const out = [];
  let next = 1;
  for (const { t, frame } of frames) {
    a.pushFrame(t, frame);
    if (t >= next) {
      out.push({ t, result: a.estimate() });
      next += 1;
    }
  }
  return out;
}

for (const bpm of [48, 62, 75, 95, 130, 165]) {
  test(`steady ${bpm} bpm is measured within ±3 bpm`, () => {
    const out = run(synth({ seconds: 30, bpmAt: () => bpm, seed: bpm }));
    const good = out.filter((o) => o.result.status === 'good');
    assert.ok(good.length >= 15, `expected readings, got ${good.length} (${out.map((o) => o.result.status).join(',')})`);
    for (const g of good) {
      assert.ok(Math.abs(g.result.bpm - bpm) <= 3, `got ${g.result.bpm.toFixed(1)} for ${bpm}`);
    }
    // First reading needs settling + minimum window.
    assert.ok(good[0].t >= 9, `first reading too early at ${good[0].t}`);
  });
}

test('no finger means no reading at all', () => {
  const frames = synth({ seconds: 20, bpmAt: () => 70, coverage: 0.3 });
  const out = run(frames);
  assert.ok(out.every((o) => o.result.status === 'noFinger' && o.result.bpm === null));
});

test('finger present but no pulse (e.g. pressed too hard) never produces a number', () => {
  for (const seed of [3, 4, 5, 6, 7]) {
    const out = run(synth({ seconds: 40, bpmAt: () => 70, pulse: false, noise: 0.4, seed }));
    const good = out.filter((o) => o.result.status === 'good');
    assert.equal(good.length, 0, `seed ${seed} produced ${good.map((g) => g.result.bpm.toFixed(0))}`);
  }
});

test('motion burst suppresses readings, then they recover', () => {
  const out = run(synth({ seconds: 50, bpmAt: () => 72, motion: [{ from: 20, to: 24 }], seed: 9 }));
  const during = out.filter((o) => o.t > 20.5 && o.t < 24);
  assert.ok(during.every((o) => o.result.status !== 'good' || Math.abs(o.result.bpm - 72) <= 3),
    `bad readings during motion: ${during.map((o) => `${o.result.status}:${o.result.bpm?.toFixed(0)}`)}`);
  const after = out.filter((o) => o.t > 36 && o.result.status === 'good');
  assert.ok(after.length >= 8, 'readings should resume after motion');
  for (const g of after) assert.ok(Math.abs(g.result.bpm - 72) <= 3);
});

test('a gradual rise 65 → 90 bpm is tracked', () => {
  const bpmAt = (t) => 65 + 25 * Math.min(1, Math.max(0, (t - 15) / 30));
  const out = run(synth({ seconds: 60, bpmAt, seed: 11 }));
  const good = out.filter((o) => o.result.status === 'good');
  assert.ok(good.length >= 30);
  for (const g of good) {
    // The window looks back ~10 s, so compare to the rate ~5 s earlier, with tolerance.
    assert.ok(Math.abs(g.result.bpm - bpmAt(g.t - 5)) <= 5, `t=${g.t.toFixed(0)} got ${g.result.bpm.toFixed(1)} expected ~${bpmAt(g.t - 5).toFixed(1)}`);
  }
});

test('noisier, weaker signal still measures or stays silent — never wrong', () => {
  const out = run(synth({ seconds: 40, bpmAt: () => 68, noise: 0.6, acPercent: 0.35, seed: 21 }));
  for (const o of out.filter((x) => x.result.status === 'good')) {
    assert.ok(Math.abs(o.result.bpm - 68) <= 4, `got ${o.result.bpm.toFixed(1)}`);
  }
});

test('spectral estimate prefers fundamental over dicrotic harmonic', () => {
  const fs = 30;
  const x = [];
  for (let i = 0; i < fs * 10; i++) {
    const t = i / fs;
    x.push(Math.sin(2 * Math.PI * 1.1 * t) * 0.6 + Math.sin(2 * Math.PI * 2.2 * t) * 1.0);
  }
  const est = spectralEstimate(x, fs, 40, 200);
  assert.ok(Math.abs(est.bpm - 66) < 1.5, `got ${est.bpm}`);
});

test('frame summary classifies fingertip pixels', () => {
  const lit = new Uint8ClampedArray([220, 60, 40, 255, 230, 70, 50, 255]);
  const room = new Uint8ClampedArray([120, 130, 140, 255, 30, 30, 30, 255]);
  assert.equal(summariseFrame(lit).coverage, 1);
  assert.equal(summariseFrame(room).coverage, 0);
});
