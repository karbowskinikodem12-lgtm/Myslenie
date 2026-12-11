// Audio engine: AudioContext + the synth worklet + a gentle reverb that widens as calm rises.

let shared = null;

export function audioEngine() {
  if (!shared) shared = new AudioEngine();
  return shared;
}

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.node = null;
    this.ready = null;
    this.meter = { rms: 0, calm: 0, breath: 0, motion: 0, gate: 0 };
    this.stopTimer = null;
    this.playing = false;
    this.values = { master: 0.75, calm: 0, mode: 0, texture: 0, breathGuide: 0, breathEnvelope: 0, gate: 0 };
  }

  /** Must be called from a user gesture the first time (iOS autoplay rules). */
  async ensure() {
    if (this.ready) return this.ready;
    this.ready = (async () => {
      // Let sound play even when the ring/silent switch is on (Safari 16.4+).
      try {
        if (navigator.audioSession) navigator.audioSession.type = 'playback';
      } catch { /* not supported */ }
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx({ latencyHint: 'playback' });
      // Resume while still inside the user's tap (iOS only unlocks audio there).
      this.ctx.resume().catch(() => {});
      await this.ctx.audioWorklet.addModule(new URL('./synth-worklet.js', import.meta.url));
      this.node = new AudioWorkletNode(this.ctx, 'mindstrong-soundscape', {
        numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2],
      });
      this.node.port.onmessage = (e) => { this.meter = e.data; };
      this.dry = this.ctx.createGain();
      this.wet = this.ctx.createGain();
      this.reverb = this.ctx.createConvolver();
      this.reverb.buffer = this.impulse(2.8);
      this.node.connect(this.dry).connect(this.ctx.destination);
      this.node.connect(this.reverb).connect(this.wet).connect(this.ctx.destination);
      this.setReverb(0);
      this.send(this.values);
    })();
    return this.ready;
  }

  impulse(seconds) {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * seconds);
    const buffer = this.ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / rate;
        const decay = Math.exp(-t * 2.4);
        lp += 0.25 * ((Math.random() * 2 - 1) - lp); // soften the tail
        data[i] = lp * decay * (i < rate * 0.012 ? i / (rate * 0.012) : 1);
      }
    }
    return buffer;
  }

  send(values) {
    Object.assign(this.values, values);
    if (this.node) this.node.port.postMessage(values);
  }

  setReverb(calm) {
    if (!this.ctx) return;
    const wet = (22 + 23 * calm) / 100;
    const t = this.ctx.currentTime;
    this.dry.gain.setTargetAtTime(1 - wet * 0.6, t, 0.5);
    this.wet.gain.setTargetAtTime(wet * 0.9, t, 0.5);
  }

  async start({ mode, texture, volume }) {
    await this.ensure();
    clearTimeout(this.stopTimer);
    if (this.ctx.state !== 'running') await this.ctx.resume();
    this.send({ mode, texture, master: volume, gate: 1 });
    this.playing = true;
  }

  /** Fades out, then suspends the context to save battery. */
  stop() {
    if (!this.ctx) return;
    this.send({ gate: 0, breathGuide: 0 });
    this.playing = false;
    clearTimeout(this.stopTimer);
    this.stopTimer = setTimeout(() => {
      if (!this.playing && this.ctx.state === 'running') this.ctx.suspend();
    }, 2500);
  }

  setCalm(calm) {
    this.send({ calm });
    this.setReverb(calm);
  }

  setMode(mode) { this.send({ mode }); }
  setTexture(texture) { this.send({ texture }); }
  setVolume(master) { this.send({ master }); }
  setBreathGuide(on) { this.send({ breathGuide: on ? 1 : 0 }); }
  setBreathEnvelope(breathEnvelope) { this.send({ breathEnvelope }); }
}
