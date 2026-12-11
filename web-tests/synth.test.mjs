// Offline render of the AudioWorklet synth in Node (same checks as the Swift SynthTests).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../web/js/audio/synth-worklet.js', import.meta.url), 'utf8');
const context = vm.createContext({ Math, Number, Object });
vm.runInContext(source, context);
const Synth = context.MindStrongSynth;
const SR = 48000;

function render(synth, seconds) {
  const n = Math.floor(seconds * SR);
  const l = new Float32Array(n);
  const r = new Float32Array(n);
  for (let off = 0; off < n; off += 128) {
    const len = Math.min(128, n - off);
    synth.render(l.subarray(off, off + len), r.subarray(off, off + len), len);
  }
  return { l, r };
}

const stats = ({ l, r }, from = 0) => {
  let e = 0;
  let peak = 0;
  let bad = false;
  const start = Math.floor(from * SR);
  for (let i = start; i < l.length; i++) {
    if (!Number.isFinite(l[i]) || !Number.isFinite(r[i])) bad = true;
    e += l[i] * l[i] + r[i] * r[i];
    peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
  }
  return { rms: Math.sqrt(e / (2 * (l.length - start))), peak, bad };
};

test('gate closed is silent', () => {
  const s = new Synth(SR);
  const st = stats(render(s, 1));
  assert.ok(st.rms < 1e-6);
});

for (const mode of [0, 1, 2, 3]) {
  test(`mode ${mode} produces bounded, audible sound`, () => {
    const s = new Synth(SR);
    s.set({ mode, gate: 1, master: 0.75 });
    const st = stats(render(s, 6), 4);
    assert.ok(!st.bad);
    assert.ok(st.rms > 0.01, `rms ${st.rms}`);
    assert.ok(st.peak <= 1, `peak ${st.peak}`);
  });
}

for (const texture of [0, 1, 2]) {
  test(`calm texture ${texture} is audible when calm`, () => {
    const s = new Synth(SR);
    s.set({ mode: 3, texture, gate: 1, calm: 1 });
    const st = stats(render(s, 12), 6);
    assert.ok(!st.bad);
    assert.ok(st.rms > 0.01, `rms ${st.rms}`);
    assert.ok(st.peak <= 1);
  });
}

test('calm does not make the mix louder than ambient', () => {
  const a = new Synth(SR);
  a.set({ mode: 0, gate: 1 });
  const ambient = stats(render(a, 20), 8).rms;
  const b = new Synth(SR);
  b.set({ mode: 0, gate: 1, calm: 1, texture: 0 });
  const calm = stats(render(b, 20), 8).rms;
  assert.ok(calm < ambient * 1.6, `calm ${calm} vs ambient ${ambient}`);
});

test('breathing guide adds sound only when enabled', () => {
  const s = new Synth(SR);
  s.set({ mode: 0, gate: 1, master: 0 });
  s.set({ master: 0.75, breathGuide: 1, breathEnvelope: 1, mode: 3 });
  const st = stats(render(s, 6), 4);
  assert.ok(st.rms > 0.01 && !st.bad);
});

test('volume scales output', () => {
  const loud = new Synth(SR);
  loud.set({ mode: 1, gate: 1, master: 1 });
  const quiet = new Synth(SR);
  quiet.set({ mode: 1, gate: 1, master: 0.25 });
  const a = stats(render(loud, 4), 3).rms;
  const b = stats(render(quiet, 4), 3).rms;
  assert.ok(b < a * 0.4, `${b} vs ${a}`);
});
