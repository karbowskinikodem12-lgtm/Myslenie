// Session and calibration controllers: wire sensors → adaptive engine → audio → storage.
import { AdaptiveController } from './core/adaptive.js';
import { BaselineCalibrator } from './core/baseline.js';
import { SessionRecorder } from './core/sessions.js';
import { SENSITIVITY, nowSeconds } from './core/models.js';
import { BREATHING_PATTERNS, breathPhase, modeById, textureById } from './core/catalog.js';
import { CameraPulseSensor } from './sensors/camera-pulse.js';
import { MotionMonitor } from './sensors/motion.js';
import { audioEngine } from './audio/engine.js';

export const motion = new MotionMonitor();

/** Keeps the screen awake while measuring (the camera needs the page in the foreground). */
class ScreenAwake {
  constructor() {
    this.lock = null;
    this.wanted = false;
    document.addEventListener('visibilitychange', () => {
      if (this.wanted && document.visibilityState === 'visible') this.acquire();
    });
  }

  async acquire() {
    this.wanted = true;
    try {
      if ('wakeLock' in navigator) this.lock = await navigator.wakeLock.request('screen');
    } catch { /* not allowed right now; the UI reminds the user */ }
  }

  release() {
    this.wanted = false;
    if (this.lock) this.lock.release().catch(() => {});
    this.lock = null;
  }

  get supported() { return 'wakeLock' in navigator; }
}
export const screenAwake = new ScreenAwake();

async function prepareMotion(settings) {
  if (!settings.useMotionSensor) return;
  if (motion.permission === 'unknown') await motion.requestPermission();
  motion.start();
}

export class SessionRunner {
  /**
   * options: { state, video, useHeartRate, onUpdate }
   * onUpdate(snapshot) is called whenever something visible changes.
   */
  constructor({ state, video, useHeartRate, onUpdate }) {
    this.state = state;
    this.video = video;
    this.useHeartRate = useHeartRate;
    this.onUpdate = onUpdate;
    this.phase = 'idle';
    this.sensorStatus = null;
    this.error = null;
    this.breathing = null;
    this.output = null;
    this.record = null;
  }

  async start() {
    const settings = this.state.settings;
    this.phase = 'starting';
    this.emit();
    this.mode = settings.soundMode;
    this.texture = this.state.nextCalmTexture();
    this.pattern = BREATHING_PATTERNS[settings.breathingPattern] || BREATHING_PATTERNS.longExhale;
    const audio = audioEngine();
    // Audio and motion permission must start inside the user's tap.
    const audioStarted = audio.start({
      mode: modeById(this.mode).index, texture: textureById(this.texture).index, volume: settings.volume,
    });
    const motionReady = prepareMotion(settings);
    screenAwake.acquire();
    try {
      await audioStarted;
    } catch (e) {
      this.error = `Sound could not start: ${e.message || e}`;
    }
    await motionReady;
    if (this.phase !== 'starting') return; // ended while starting

    this.startedAt = nowSeconds();
    this.plannedSeconds = settings.sessionMinutes > 0 ? settings.sessionMinutes * 60 : 0;
    this.adaptive = new AdaptiveController({
      baseline: this.state.baseline,
      sensitivity: SENSITIVITY[settings.sensitivity] || SENSITIVITY.balanced,
      startDate: this.startedAt,
    });
    this.recorder = new SessionRecorder(this.startedAt);
    this.lastTick = this.startedAt;
    this.output = this.adaptive.update(this.startedAt, null);

    if (this.useHeartRate) {
      this.sensor = new CameraPulseSensor({
        onReading: (r) => this.onReading(r),
        onStatus: (s) => { this.sensorStatus = s; this.emit(); },
      });
      try {
        await this.sensor.start(this.video, { useTorch: settings.useTorch });
      } catch (e) {
        this.sensor = null;
        this.error = cameraErrorText(e);
      }
    }
    if (this.phase !== 'starting') {
      this.sensor?.stop();
      return;
    }
    this.phase = 'running';
    this.timer = setInterval(() => this.tick(), 1000);
    this.emit();
  }

  onReading(reading) {
    if (this.phase !== 'running') return;
    this.adaptive.ingest(reading);
    this.recorder.record(reading);
  }

  tick() {
    if (this.phase !== 'running') return;
    const now = nowSeconds();
    const dt = now - this.lastTick;
    this.lastTick = now;
    const movement = this.state.settings.useMotionSensor ? motion.current() : null;
    this.movement = movement;
    this.output = this.adaptive.update(now, movement);
    audioEngine().setCalm(this.output.calmLevel);
    this.recorder.tick(dt, this.output, !!this.breathing);
    if (this.plannedSeconds > 0 && now - this.startedAt >= this.plannedSeconds) {
      this.finish(true);
      return;
    }
    this.emit();
  }

  get elapsed() {
    return this.startedAt ? nowSeconds() - this.startedAt : 0;
  }

  startBreathing() {
    if (this.phase !== 'running' || this.breathing) return;
    this.adaptive.acceptBreathingSuggestion();
    this.breathing = { startedAt: performance.now() / 1000, phase: breathPhase(this.pattern, 0) };
    audioEngine().setBreathGuide(true);
    const loop = () => {
      if (!this.breathing) return;
      const elapsed = performance.now() / 1000 - this.breathing.startedAt;
      this.breathing.phase = breathPhase(this.pattern, elapsed);
      audioEngine().setBreathEnvelope(this.breathing.phase.envelope);
      this.breathingFrame = requestAnimationFrame(loop);
    };
    loop();
    this.emit();
  }

  stopBreathing() {
    if (!this.breathing) return;
    this.breathing = null;
    cancelAnimationFrame(this.breathingFrame);
    audioEngine().setBreathGuide(false);
    audioEngine().setBreathEnvelope(0);
    this.emit();
  }

  dismissBreathing() {
    this.adaptive.dismissBreathingSuggestion(nowSeconds());
    this.emit();
  }

  setMode(mode) {
    this.mode = mode;
    audioEngine().setMode(modeById(mode).index);
    this.emit();
  }

  /** Ends the session. Sessions shorter than 30 s are not saved. Returns the record or null. */
  finish(save = true) {
    if (this.phase === 'finished') return this.record;
    const wasRunning = this.phase === 'running';
    this.phase = 'finished';
    clearInterval(this.timer);
    this.stopBreathing();
    this.sensor?.stop();
    motion.stop();
    screenAwake.release();
    audioEngine().stop();
    audioEngine().setCalm(0);
    const end = nowSeconds();
    if (save && wasRunning && end - this.startedAt >= 30) {
      this.record = this.recorder.finish(end, this.mode, this.texture, this.adaptive.baseline, this.adaptive.totals);
      this.state.addSession(this.record, this.recorder.settledBPM);
    }
    this.emit();
    return this.record;
  }

  emit() {
    this.onUpdate?.(this);
  }
}

export class CalibrationRunner {
  constructor({ state, video, onUpdate }) {
    this.state = state;
    this.video = video;
    this.onUpdate = onUpdate;
    this.phase = 'idle';
    this.sensorStatus = null;
    this.error = null;
    this.outcome = null;
    this.lastBPM = null;
  }

  async start() {
    this.phase = 'starting';
    this.emit();
    await prepareMotion(this.state.settings);
    screenAwake.acquire();
    this.sensor = new CameraPulseSensor({
      onReading: (r) => {
        if (this.phase !== 'running') return;
        this.lastBPM = r.bpm;
        const m = this.state.settings.useMotionSensor ? motion.current() : null;
        this.calibrator.add(r, m);
      },
      onStatus: (s) => { this.sensorStatus = s; this.emit(); },
    });
    this.calibrator = new BaselineCalibrator(nowSeconds());
    try {
      await this.sensor.start(this.video, { useTorch: this.state.settings.useTorch });
    } catch (e) {
      this.error = cameraErrorText(e);
      this.cancel();
      return;
    }
    if (this.phase !== 'starting') {
      this.sensor.stop();
      return;
    }
    // Restart the clock once the camera is actually running.
    this.calibrator = new BaselineCalibrator(nowSeconds());
    this.phase = 'running';
    this.timer = setInterval(() => this.tick(), 500);
    this.emit();
  }

  tick() {
    if (this.phase !== 'running') return;
    if (this.calibrator.isFinished(nowSeconds())) {
      this.stopSensors();
      this.outcome = this.calibrator.outcome();
      this.phase = 'finished';
      this.calibrator = this.calibrator; // keep for counts
    }
    this.emit();
  }

  get progress() { return this.calibrator ? this.calibrator.progress(nowSeconds()) : 0; }
  get inWarmup() { return this.calibrator ? this.calibrator.isInWarmup(nowSeconds()) : true; }
  get remaining() {
    return this.calibrator ? Math.max(0, this.calibrator.config.duration - this.calibrator.elapsed(nowSeconds())) : 0;
  }

  apply() {
    if (this.outcome?.ok) this.state.applyCalibration(this.outcome.estimate);
    this.phase = 'applied';
    this.emit();
  }

  stopSensors() {
    clearInterval(this.timer);
    this.sensor?.stop();
    motion.stop();
    screenAwake.release();
  }

  cancel() {
    this.stopSensors();
    this.phase = 'cancelled';
    this.emit();
  }

  emit() { this.onUpdate?.(this); }
}

export function cameraErrorText(e) {
  const name = e && e.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Camera access was not allowed. On iPhone: Settings › Apps › Safari › Camera › Allow (or tap “aA” in the address bar › Website Settings).';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No usable camera was found on this device.';
  if (name === 'NotReadableError') return 'The camera is busy in another app. Close it and try again.';
  return `The camera could not start (${(e && e.message) || e}).`;
}
