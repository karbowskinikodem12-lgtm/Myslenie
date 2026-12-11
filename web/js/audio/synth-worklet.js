// Real-time soundscape synthesiser — a line-by-line port of SoundscapeSynth.swift.
//
// Generates every sound procedurally: four ambient beds (ocean, rain, wind, deep space),
// three calming textures (warm pad, singing bowls, soft hush) and the breathing guide.
// Nothing is pre-recorded, so the adaptive engine can morph the mix continuously:
//   calm = 0  → the chosen ambient bed, bright and present
//   calm ↑    → the bed is low-passed and lowered, the calming texture fades in
//   breathing → a soft tone and "air" swell follow the breathing pattern
//
// Runs inside an AudioWorklet (audio thread). Also loadable in Node for offline tests:
// it only registers the processor when `registerProcessor` exists.

const TWO_PI = 2 * Math.PI;

class Xorshift {
  constructor(seed) { this.s = seed >>> 0; }
  next() {
    let s = this.s;
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    this.s = s;
    return s;
  }
  white() { return (this.next() >>> 8) * (2 / 16777215) - 1; }
  unit() { return (this.next() >>> 8) * (1 / 16777215); }
}

class Pink {
  constructor() { this.b0 = 0; this.b1 = 0; this.b2 = 0; }
  process(w) {
    this.b0 = 0.99765 * this.b0 + w * 0.0990460;
    this.b1 = 0.96300 * this.b1 + w * 0.2965164;
    this.b2 = 0.57000 * this.b2 + w * 1.0526913;
    return (this.b0 + this.b1 + this.b2 + w * 0.1848) * 0.22;
  }
}

class Brown {
  constructor() { this.y = 0; }
  process(w) {
    this.y = (this.y + 0.02 * w) / 1.02;
    return this.y * 3.5;
  }
}

class OnePole {
  constructor() { this.y = 0; }
  lowpass(x, a) {
    this.y += a * (x - this.y);
    return this.y;
  }
  static coef(cutoff, sr) { return 1 - Math.exp((-TWO_PI * Math.min(cutoff, sr * 0.45)) / sr); }
}

/** Topology-preserving state-variable filter (Simper / Zavalishin). */
class SVF {
  constructor() { this.ic1 = 0; this.ic2 = 0; this.low = 0; this.band = 0; }
  process(v0, g, k) {
    const a1 = 1 / (1 + g * (g + k));
    const a2 = g * a1;
    const a3 = g * a2;
    const v3 = v0 - this.ic2;
    const v1 = a1 * this.ic1 + a2 * v3;
    const v2 = this.ic2 + a2 * this.ic1 + a3 * v3;
    this.ic1 = 2 * v1 - this.ic1;
    this.ic2 = 2 * v2 - this.ic2;
    this.low = v2;
    this.band = v1;
    return v1;
  }
  static g(cutoff, sr) { return Math.tan((Math.PI * Math.min(cutoff, sr * 0.45)) / sr); }
}

class Osc {
  constructor(phase = 0) { this.phase = phase; }
  next(inc) {
    const v = Math.sin(this.phase);
    this.phase += inc;
    if (this.phase >= TWO_PI) this.phase -= TWO_PI;
    return v;
  }
}

const COSMOS_F = [55.0, 82.41, 110.0, 164.81, 220.0, 329.63, 659.26];
const COSMOS_A = [0.50, 0.34, 0.28, 0.17, 0.11, 0.06, 0.025];
const COSMOS_R = [0.021, 0.034, 0.047, 0.029, 0.061, 0.083, 0.11];
const PAD_F = [65.41, 98.0, 130.81, 196.0, 261.63];
const PAD_A = [0.42, 0.33, 0.24, 0.14, 0.06];
const BOWL_F = [196.0, 220.0, 261.63, 293.66, 329.63];
const BLOCK = 32;

/** Smooth saturation (rational tanh approximation), never exceeds ±1. */
function softClip(x) {
  const c = Math.min(Math.max(x, -3), 3);
  return (c * (27 + c * c)) / (27 + 9 * c * c);
}

class SoundscapeSynth {
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.controls = { master: 0.75, calm: 0, mode: 0, texture: 0, breathGuide: 0, breathEnvelope: 0, gate: 0 };
    this.meter = { rms: 0, calm: 0, breath: 0, motion: 0, gate: 0 };
    this.sMaster = 0.75; this.sCalm = 0; this.sBreathGuide = 0; this.sBreathEnv = 0; this.sGate = 0;
    this.modeGain = [1, 0, 0, 0];
    this.textureGain = [1, 0, 0];
    this.time = 0;
    this.rngL = new Xorshift(0x9E3779B9);
    this.rngR = new Xorshift(0x85EBCA6B);
    this.rngC = new Xorshift(0xC2B2AE35);
    // Ocean
    this.wavePhase = 0; this.wavePeriod = 9; this.swell = 0;
    this.oceanBrownL = new Brown(); this.oceanBrownR = new Brown();
    this.oceanLPL = new OnePole(); this.oceanLPR = new OnePole();
    this.oceanLP2L = new OnePole(); this.oceanLP2R = new OnePole();
    this.foamPinkL = new Pink(); this.foamPinkR = new Pink();
    this.foamLPL = new OnePole(); this.foamLPR = new OnePole();
    // Rain
    this.rainPinkL = new Pink(); this.rainPinkR = new Pink();
    this.rainSVFL = new SVF(); this.rainSVFR = new SVF();
    this.rainBodyL = new OnePole(); this.rainBodyR = new OnePole();
    this.dropEnvL = 0; this.dropEnvR = 0;
    this.dropHPL = new OnePole(); this.dropHPR = new OnePole();
    // Wind
    this.gust = 0.4; this.gustTarget = 0.4; this.gustTimer = 0;
    this.windSVFL = new SVF(); this.windSVFR = new SVF();
    this.windBrownL = new Brown(); this.windBrownR = new Brown();
    this.windLPL = new OnePole(); this.windLPR = new OnePole();
    // Deep space
    this.cosmosOscL = COSMOS_F.map((_, i) => new Osc(i * 0.9));
    this.cosmosOscR = COSMOS_F.map((_, i) => new Osc(i * 1.7));
    this.cosmosLevels = COSMOS_F.map(() => 0.5);
    this.cosmosBrown = new Brown(); this.cosmosLP = new OnePole();
    // Warm pad
    this.padOscL = PAD_F.map(() => new Osc()); this.padOscR = PAD_F.map(() => new Osc());
    this.padBreath = 1;
    // Singing bowls
    this.bowls = [0, 1, 2].map(() => ({
      p1: new Osc(), p2: new Osc(), p3: new Osc(), pb: new Osc(),
      e1: 0, e2: 0, e3: 0, attack: 1, frequency: 220, pan: 0.5,
    }));
    this.nextBowl = 0; this.bowlTimer = 1.5; this.lastBowlFrequency = 2;
    // Soft hush
    this.hushBrownL = new Brown(); this.hushBrownR = new Brown();
    this.hushLP1L = new OnePole(); this.hushLP1R = new OnePole();
    this.hushLP2L = new OnePole(); this.hushLP2R = new OnePole();
    // Breathing guide
    this.guideOsc1 = new Osc(); this.guideOsc2 = new Osc();
    this.guidePink = new Pink(); this.guideSVF = new SVF(); this.guideLP = new OnePole();
    // Softening filter on the ambient bed
    this.softL1 = new OnePole(); this.softL2 = new OnePole();
    this.softR1 = new OnePole(); this.softR2 = new OnePole();
    this.meterRMS = 0;
  }

  set(values) {
    const c = this.controls;
    for (const key of Object.keys(values)) {
      if (key in c && Number.isFinite(values[key])) c[key] = values[key];
    }
    c.master = Math.min(Math.max(c.master, 0), 1);
    c.calm = Math.min(Math.max(c.calm, 0), 1);
    c.breathEnvelope = Math.min(Math.max(c.breathEnvelope, 0), 1);
  }

  render(left, right, frames) {
    let offset = 0;
    while (offset < frames) {
      const count = Math.min(BLOCK, frames - offset);
      this.renderBlock(left, right, offset, count);
      offset += count;
    }
  }

  renderBlock(left, right, offset, count) {
    const c = this.controls;
    const sr = this.sr;
    const dt = count / sr;
    this.time += dt;
    const smooth = (value, target, tau) => value + (target - value) * (1 - Math.exp(-dt / tau));

    this.sMaster = smooth(this.sMaster, c.master, 0.08);
    this.sCalm = smooth(this.sCalm, c.calm, 0.6);
    this.sBreathGuide = smooth(this.sBreathGuide, c.breathGuide, 0.8);
    this.sBreathEnv = smooth(this.sBreathEnv, c.breathEnvelope, 0.12);
    this.sGate = smooth(this.sGate, c.gate, c.gate > 0.5 ? 1.2 : 0.7);
    for (let i = 0; i < 4; i++) this.modeGain[i] = smooth(this.modeGain[i], c.mode === i ? 1 : 0, 2.0);
    for (let i = 0; i < 3; i++) this.textureGain[i] = smooth(this.textureGain[i], c.texture === i ? 1 : 0, 2.0);

    // Ocean wave cycle: slow build, break, long wash
    this.wavePhase += dt / this.wavePeriod;
    if (this.wavePhase >= 1) {
      this.wavePhase -= 1;
      this.wavePeriod = 7 + 4 * this.rngC.unit();
    }
    const waveShape = this.wavePhase < 0.55
      ? (this.wavePhase / 0.55) ** 2
      : Math.exp(-(this.wavePhase - 0.55) * 5.5);
    this.swell = smooth(this.swell, waveShape, 0.35);

    // Wind gusts
    this.gustTimer -= dt;
    if (this.gustTimer <= 0) {
      this.gustTimer = 2 + 4 * this.rngC.unit();
      this.gustTarget = 0.15 + 0.85 * this.rngC.unit();
    }
    this.gust = smooth(this.gust, this.gustTarget, 2.2);

    // Bowl strikes
    if (this.textureGain[1] > 0.001 && this.sCalm > 0.002) {
      this.bowlTimer -= dt;
      if (this.bowlTimer <= 0) {
        this.bowlTimer = 8 + 5 * this.rngC.unit();
        this.strikeBowl();
      }
    }

    // Coefficients for this block
    const t = this.time % 10000;
    const swell = this.swell;
    const gust = this.gust;
    const oceanA = OnePole.coef(180 + 1500 * swell, sr);
    const foamA = OnePole.coef(1800, sr);
    const rainG = SVF.g(2600, sr);
    const rainBodyA = OnePole.coef(700, sr);
    const dropHPA = OnePole.coef(2500, sr);
    const dropDecay = Math.exp(-1 / (0.006 * sr));
    const dropProbability = (28 + 10 * Math.sin(t * 0.21)) / sr;
    const windCutoff = 260 + 900 * gust;
    const windGL = SVF.g(windCutoff, sr);
    const windGR = SVF.g(windCutoff * 1.08, sr);
    const windLPA = OnePole.coef(160, sr);
    const cosmosLPA = OnePole.coef(260, sr);
    const hushA = OnePole.coef(320, sr);
    const hushSwell = 0.65 + 0.35 * Math.sin((TWO_PI * t) / 14);
    this.padBreath = 0.78 + 0.22 * Math.sin((TWO_PI * t) / 12);
    const softA = OnePole.coef(14000 * 0.1 ** this.sCalm, sr);
    const guideG = SVF.g(260 + 650 * this.sBreathEnv, sr);
    const guideLPA = OnePole.coef(900, sr);
    const bowlDecay1 = Math.exp(-6.9 / (10 * sr));
    const bowlDecay2 = Math.exp(-6.9 / (5 * sr));
    const bowlDecay3 = Math.exp(-6.9 / (2.2 * sr));
    const bowlAttackStep = 1 / (0.04 * sr);
    for (let i = 0; i < 7; i++) {
      this.cosmosLevels[i] = 0.55 + 0.45 * Math.sin(TWO_PI * COSMOS_R[i] * t + i * 1.3);
    }

    const [g0, g1, g2, g3] = this.modeGain;
    const [tg0, tg1, tg2] = this.textureGain;
    const ambientGain = 1 - 0.55 * this.sCalm;
    const calmGain = Math.max(this.sCalm, 0) ** 0.8 * 0.95;
    const guideLevel = this.sBreathGuide;
    const breathShape = Math.max(this.sBreathEnv, 0) ** 1.5;
    const incPerHz = TWO_PI / sr;
    const gain = this.sMaster * this.sGate;
    const rngL = this.rngL;
    const rngR = this.rngR;
    const rngC = this.rngC;
    let energy = 0;

    for (let n = 0; n < count; n++) {
      let ambL = 0;
      let ambR = 0;

      if (g0 > 0.0005) {
        const bl = this.oceanBrownL.process(rngL.white());
        const br = this.oceanBrownR.process(rngR.white());
        const lpl = this.oceanLP2L.lowpass(this.oceanLPL.lowpass(bl, oceanA), oceanA);
        const lpr = this.oceanLP2R.lowpass(this.oceanLPR.lowpass(br, oceanA), oceanA);
        const amplitude = 0.22 + 0.78 * swell;
        const pl = this.foamPinkL.process(rngL.white());
        const pr = this.foamPinkR.process(rngR.white());
        const s3 = swell * swell * swell * 0.5;
        const foamL = (pl - this.foamLPL.lowpass(pl, foamA)) * s3;
        const foamR = (pr - this.foamLPR.lowpass(pr, foamA)) * s3;
        ambL += g0 * (lpl * amplitude * 0.9 + foamL);
        ambR += g0 * (lpr * amplitude * 0.9 + foamR);
      }

      if (g1 > 0.0005) {
        const pl = this.rainPinkL.process(rngL.white());
        const pr = this.rainPinkR.process(rngR.white());
        const bandL = this.rainSVFL.process(pl, rainG, 1.4);
        const bandR = this.rainSVFR.process(pr, rainG, 1.4);
        const bodyL = this.rainBodyL.lowpass(pl, rainBodyA);
        const bodyR = this.rainBodyR.lowpass(pr, rainBodyA);
        if (rngC.unit() < dropProbability) this.dropEnvL = Math.max(this.dropEnvL, 0.15 + 0.85 * rngC.unit());
        if (rngC.unit() < dropProbability) this.dropEnvR = Math.max(this.dropEnvR, 0.15 + 0.85 * rngC.unit());
        const wl = rngL.white() * this.dropEnvL;
        const wr = rngR.white() * this.dropEnvR;
        const dropL = wl - this.dropHPL.lowpass(wl, dropHPA);
        const dropR = wr - this.dropHPR.lowpass(wr, dropHPA);
        this.dropEnvL *= dropDecay;
        this.dropEnvR *= dropDecay;
        ambL += g1 * (bandL * 0.4 + bodyL * 0.36 + dropL * 0.3);
        ambR += g1 * (bandR * 0.4 + bodyR * 0.36 + dropR * 0.3);
      }

      if (g2 > 0.0005) {
        const wl = rngL.white();
        const wr = rngR.white();
        const bandL = this.windSVFL.process(wl, windGL, 0.35);
        const bandR = this.windSVFR.process(wr, windGR, 0.35);
        const rumbleL = this.windLPL.lowpass(this.windBrownL.process(wl), windLPA);
        const rumbleR = this.windLPR.lowpass(this.windBrownR.process(wr), windLPA);
        const amplitude = 0.25 + 0.75 * gust;
        ambL += g2 * (bandL * 0.21 * amplitude + rumbleL * 0.65);
        ambR += g2 * (bandR * 0.21 * amplitude + rumbleR * 0.65);
      }

      if (g3 > 0.0005) {
        let sl = 0;
        let sr2 = 0;
        for (let i = 0; i < 7; i++) {
          const f = COSMOS_F[i];
          const a = COSMOS_A[i] * this.cosmosLevels[i];
          sl += a * this.cosmosOscL[i].next(f * incPerHz);
          sr2 += a * this.cosmosOscR[i].next((f + 0.13 + i * 0.04) * incPerHz);
        }
        const bed = this.cosmosLP.lowpass(this.cosmosBrown.process(rngC.white()), cosmosLPA);
        ambL += g3 * (sl * 0.32 + bed * 0.35);
        ambR += g3 * (sr2 * 0.32 + bed * 0.35);
      }

      // Softening filter (closes as calm rises)
      ambL = this.softL2.lowpass(this.softL1.lowpass(ambL, softA), softA) * ambientGain;
      ambR = this.softR2.lowpass(this.softR1.lowpass(ambR, softA), softA) * ambientGain;

      let calmL = 0;
      let calmR = 0;
      if (calmGain > 0.0005) {
        if (tg0 > 0.0005) {
          let pl = 0;
          let pr = 0;
          for (let i = 0; i < 5; i++) {
            const f = PAD_F[i];
            const a = PAD_A[i];
            const vl = this.padOscL[i].next(f * incPerHz);
            const vr = this.padOscR[i].next((f + 0.22) * incPerHz);
            pl += a * (vl + 0.18 * vl * vl * vl);
            pr += a * (vr + 0.18 * vr * vr * vr);
          }
          calmL += tg0 * pl * this.padBreath * 0.2;
          calmR += tg0 * pr * this.padBreath * 0.2;
        }
        if (tg1 > 0.0005) {
          let bl = 0;
          let br = 0;
          for (let v = 0; v < 3; v++) {
            const bowl = this.bowls[v];
            if (bowl.e1 <= 0.0001) continue;
            const f = bowl.frequency;
            bowl.attack = Math.min(1, bowl.attack + bowlAttackStep);
            const s = bowl.e1 * (bowl.p1.next(f * incPerHz) + 0.6 * bowl.pb.next((f + 0.7) * incPerHz))
              + bowl.e2 * bowl.p2.next(f * 2.71 * incPerHz)
              + bowl.e3 * bowl.p3.next(f * 5.15 * incPerHz);
            const value = s * bowl.attack;
            bl += value * (1 - bowl.pan);
            br += value * bowl.pan;
            bowl.e1 *= bowlDecay1;
            bowl.e2 *= bowlDecay2;
            bowl.e3 *= bowlDecay3;
          }
          calmL += tg1 * bl * 0.26;
          calmR += tg1 * br * 0.26;
        }
        if (tg2 > 0.0005) {
          const hl = this.hushLP2L.lowpass(this.hushLP1L.lowpass(this.hushBrownL.process(rngL.white()), hushA), hushA);
          const hr = this.hushLP2R.lowpass(this.hushLP1R.lowpass(this.hushBrownR.process(rngR.white()), hushA), hushA);
          calmL += tg2 * hl * hushSwell * 0.55;
          calmR += tg2 * hr * hushSwell * 0.55;
        }
        calmL *= calmGain;
        calmR *= calmGain;
      }

      let guide = 0;
      if (guideLevel > 0.0005) {
        const tone = this.guideOsc1.next(174.61 * incPerHz) + 0.35 * this.guideOsc2.next(261.63 * incPerHz);
        const band = this.guideSVF.process(this.guidePink.process(rngC.white()), guideG, 0.8);
        const air = this.guideLP.lowpass(band, guideLPA);
        guide = guideLevel * (tone * breathShape * 0.11 + air * this.sBreathEnv * 0.3);
      }

      const outL = softClip((ambL + calmL + guide) * 1.4) * gain;
      const outR = softClip((ambR + calmR + guide) * 1.4) * gain;
      left[offset + n] = outL;
      right[offset + n] = outR;
      energy += 0.5 * (outL * outL + outR * outR);
    }

    const blockRMS = Math.sqrt(energy / Math.max(count, 1));
    this.meterRMS += (blockRMS - this.meterRMS) * (1 - Math.exp(-dt / 0.12));
    const motion = g0 * swell + g2 * gust + g1 * 0.45 + g3 * (0.4 + 0.2 * this.cosmosLevels[0]);
    this.meter.rms = this.meterRMS;
    this.meter.calm = this.sCalm;
    this.meter.breath = this.sBreathEnv * this.sBreathGuide;
    this.meter.motion = Math.min(1, motion);
    this.meter.gate = this.sGate;
  }

  strikeBowl() {
    let index = Math.floor(this.rngC.unit() * BOWL_F.length) % BOWL_F.length;
    if (index === this.lastBowlFrequency) index = (index + 2) % BOWL_F.length;
    this.lastBowlFrequency = index;
    const bowl = this.bowls[this.nextBowl];
    this.nextBowl = (this.nextBowl + 1) % this.bowls.length;
    const velocity = 0.6 + 0.4 * this.rngC.unit();
    bowl.frequency = BOWL_F[index];
    bowl.e1 = velocity;
    bowl.e2 = velocity * 0.32;
    bowl.e3 = velocity * 0.12;
    bowl.attack = 0;
    bowl.pan = 0.25 + 0.5 * this.rngC.unit();
  }
}

if (typeof registerProcessor === 'function') {
  class SoundscapeProcessor extends AudioWorkletProcessor {
    constructor() {
      super();
      // `sampleRate` is a global inside AudioWorkletGlobalScope.
      // eslint-disable-next-line no-undef
      this.synth = new SoundscapeSynth(sampleRate);
      this.framesSinceMeter = 0;
      this.port.onmessage = (event) => this.synth.set(event.data || {});
    }

    process(_inputs, outputs) {
      const out = outputs[0];
      const left = out[0];
      const right = out[1] || out[0];
      this.synth.render(left, right, left.length);
      this.framesSinceMeter += left.length;
      // eslint-disable-next-line no-undef
      if (this.framesSinceMeter >= sampleRate / 20) {
        this.framesSinceMeter = 0;
        this.port.postMessage(this.synth.meter);
      }
      return true;
    }
  }
  registerProcessor('mindstrong-soundscape', SoundscapeProcessor);
} else if (typeof globalThis !== 'undefined') {
  globalThis.MindStrongSynth = SoundscapeSynth;
}
