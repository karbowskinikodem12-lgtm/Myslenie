// Camera pulse sensor: feeds rear-camera frames into the PPG analyser.
//
// Privacy: frames are reduced to a handful of average colour values inside this page.
// No image is stored, uploaded or kept beyond the current frame.
import { PulseAnalyzer, summariseFrame } from './ppg-dsp.js';
import { nowSeconds } from '../core/models.js';

export const cameraSupported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

export class CameraPulseSensor {
  /**
   * onReading({ bpm, date, quality })  — only for readings that passed every quality gate.
   * onStatus(status)                   — { status, bpm|null, quality, coverage, progress,
   *                                        torch, waveform, brightness, error? } ~4×/s
   */
  constructor({ onReading, onStatus }) {
    this.onReading = onReading || (() => {});
    this.onStatus = onStatus || (() => {});
    this.analyzer = new PulseAnalyzer();
    this.stream = null;
    this.video = null;
    this.canvas = null;
    this.ctx = null;
    this.running = false;
    this.torch = 'off';
    this.lastEstimateAt = 0;
    this.lastStatusAt = 0;
    this.lastVideoTime = -1;
    this.lastStatus = null;
  }

  /** videoElement: a <video playsinline muted> element that may be shown as a preview. */
  async start(videoElement, { useTorch = true } = {}) {
    if (this.running) return;
    if (!cameraSupported()) throw new Error('This browser cannot use the camera.');
    this.video = videoElement;
    const constraints = {
      audio: false,
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 30 },
      },
    };
    this.stream = await navigator.mediaDevices.getUserMedia(constraints);
    const track = this.stream.getVideoTracks()[0];
    track.addEventListener('ended', () => {
      if (this.running) this.emitStatus({ status: 'error', error: 'The camera stopped. Start the measurement again.' });
    });
    this.video.setAttribute('playsinline', '');
    this.video.muted = true;
    this.video.srcObject = this.stream;
    await this.video.play();
    this.canvas = document.createElement('canvas');
    this.canvas.width = 40;
    this.canvas.height = 30;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.analyzer = new PulseAnalyzer();
    this.running = true;
    if (useTorch) await this.setTorch(true);
    this.scheduleFrame();
  }

  async setTorch(on) {
    const track = this.stream && this.stream.getVideoTracks()[0];
    if (!track) return;
    try {
      const caps = track.getCapabilities ? track.getCapabilities() : {};
      if (caps && caps.torch === false) {
        this.torch = 'unavailable';
        return;
      }
      await track.applyConstraints({ advanced: [{ torch: on }] });
      // iOS does not always report the torch state back; whether light actually shines
      // through the finger is judged from the image brightness instead.
      this.torch = on ? 'requested' : 'off';
    } catch {
      this.torch = 'unavailable';
    }
  }

  scheduleFrame() {
    if (!this.running) return;
    if (this.video.requestVideoFrameCallback) {
      this.video.requestVideoFrameCallback(() => this.processFrame());
    } else {
      requestAnimationFrame(() => this.processFrame());
    }
  }

  processFrame() {
    if (!this.running) return;
    try {
      const v = this.video;
      if (v.readyState >= 2 && v.videoWidth > 0 && v.currentTime !== this.lastVideoTime) {
        this.lastVideoTime = v.currentTime;
        // Centre 60 % of the image: the part of the fingertip directly over the lens.
        const sw = v.videoWidth * 0.6;
        const sh = v.videoHeight * 0.6;
        this.ctx.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, 0, 0, 40, 30);
        const frame = summariseFrame(this.ctx.getImageData(0, 0, 40, 30).data);
        const t = performance.now() / 1000;
        this.analyzer.pushFrame(t, frame);
        if (t - this.lastEstimateAt >= 1) {
          this.lastEstimateAt = t;
          const est = this.analyzer.estimate();
          this.lastStatus = est;
          if (est.status === 'good' && est.bpm !== null) {
            this.onReading({ bpm: est.bpm, date: nowSeconds(), quality: est.quality });
          }
        }
        if (t - this.lastStatusAt >= 0.25) {
          this.lastStatusAt = t;
          this.emitStatus({ ...(this.lastStatus || this.analyzer.estimate()), brightness: frame.r });
        }
      }
    } catch (error) {
      this.emitStatus({ status: 'error', error: String(error && error.message ? error.message : error) });
    }
    this.scheduleFrame();
  }

  emitStatus(extra) {
    const coverage = this.analyzer.coverage;
    this.onStatus({
      bpm: null, quality: 0, progress: 0,
      ...extra,
      // Never show an old number once the finger has left the lens.
      ...(this.analyzer.status === 'noFinger' ? { status: extra.status === 'error' ? 'error' : 'noFinger', bpm: null } : {}),
      coverage,
      torch: this.torch,
      waveform: this.analyzer.waveform(5),
    });
  }

  stop() {
    this.running = false;
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
    }
    this.stream = null;
    if (this.video) {
      this.video.pause();
      this.video.srcObject = null;
    }
    this.torch = 'off';
  }
}
