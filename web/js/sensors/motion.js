// Phone movement from the accelerometer and gyroscope (DeviceMotion).
// Used for two things: movement pauses adaptation (moving raises heart rate for physical
// reasons), and calibration samples taken while moving are discarded.
import { clamp } from '../core/models.js';

export class MotionMonitor {
  constructor() {
    this.level = null;
    this.available = typeof window !== 'undefined' && 'DeviceMotionEvent' in window;
    this.permission = 'unknown';
    this.handler = (event) => this.onMotion(event);
    this.lastEventAt = 0;
    this.prevGravity = null;
  }

  /** Must be called from a user gesture on iOS. Returns 'granted' | 'denied' | 'unavailable'. */
  async requestPermission() {
    if (!this.available) {
      this.permission = 'unavailable';
      return this.permission;
    }
    try {
      if (typeof DeviceMotionEvent.requestPermission === 'function') {
        this.permission = await DeviceMotionEvent.requestPermission();
      } else {
        this.permission = 'granted';
      }
    } catch {
      this.permission = 'denied';
    }
    return this.permission;
  }

  start() {
    if (!this.available || this.permission !== 'granted') return false;
    window.addEventListener('devicemotion', this.handler);
    return true;
  }

  stop() {
    window.removeEventListener('devicemotion', this.handler);
    this.level = null;
  }

  onMotion(event) {
    let acc = null;
    if (event.acceleration && event.acceleration.x !== null) {
      const a = event.acceleration;
      acc = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
    } else if (event.accelerationIncludingGravity) {
      // Approximate by differencing gravity-included acceleration.
      const g = event.accelerationIncludingGravity;
      if (this.prevGravity) {
        acc = Math.hypot((g.x || 0) - this.prevGravity.x, (g.y || 0) - this.prevGravity.y, (g.z || 0) - this.prevGravity.z) * 2;
      }
      this.prevGravity = { x: g.x || 0, y: g.y || 0, z: g.z || 0 };
    }
    const r = event.rotationRate;
    const rot = r ? Math.hypot(r.alpha || 0, r.beta || 0, r.gamma || 0) : 0;
    if (acc === null) return;
    // Same scale as the iOS app: 0.08 g of acceleration or ~170°/s of rotation = full movement.
    const raw = clamp(Math.max(acc / 0.78, rot / 170), 0, 1);
    this.level = this.level === null ? raw : this.level + (raw - this.level) * 0.08;
    this.lastEventAt = performance.now();
  }

  /** Current level 0…1, or null when no recent motion data exists. */
  current() {
    if (this.level === null || performance.now() - this.lastEventAt > 2000) return null;
    return this.level;
  }
}
