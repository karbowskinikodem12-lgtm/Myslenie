// Adaptive engine — port of AdaptiveController.swift.
//
// Turns a stream of *real* heart-rate samples (plus an optional movement level) into a calm
// level for the soundscape:
//  • Personal: every threshold comes from the user's own baseline and variability.
//  • Sustained, not reactive: brief spikes are ignored; only persistent changes matter.
//  • Movement-aware: while moving, a higher heart rate is expected, so the engine holds.
//  • Honest: with no fresh data the engine freezes and says so. It never invents data.
//  • Humble: heart rate reflects physiological arousal, not thoughts or emotions.
import { clamp, isPlausible } from './models.js';
import { estimateBaseline, elevatedThreshold, recoveredThreshold, elevationScale } from './baseline.js';

export const STATE_TEXT = {
  waitingForSignal: {
    title: 'Waiting for heart rate',
    detail: 'Sound is playing normally. Adaptation starts once a real pulse reading arrives.',
  },
  signalLost: {
    title: 'Signal paused',
    detail: 'No recent pulse reading. The soundscape is held steady until the signal returns.',
  },
  settling: {
    title: 'Settling in',
    detail: 'Getting a sense of your heart rate right now. Just breathe naturally.',
  },
  steady: { title: 'Steady', detail: 'Your heart rate is within your usual resting range.' },
  rising: {
    title: 'Softening the sound',
    detail: 'Your heart rate has stayed above your usual range, so calmer layers are fading in.',
  },
  elevated: {
    title: 'Sustained elevation',
    detail: "Your heart rate has been raised for a while. Slow breathing may help, if you'd like.",
  },
  recovering: {
    title: 'Returning to baseline',
    detail: 'Heart rate is easing back. The original soundscape is gradually returning.',
  },
  moving: {
    title: 'Movement detected',
    detail: 'You seem to be moving, which naturally raises heart rate. Adaptation is paused.',
  },
};

export const ADAPTIVE_CONFIG = {
  smoothingTau: 8,
  staleAfter: 20,
  provisionalWindow: 90,
  provisionalMinimumSamples: 6,
  settleSeconds: 20,
  calmRampSeconds: 60,
  recoveryConfirmSeconds: 10,
  restoreSeconds: 90,
  movementThreshold: 0.3,
  movementGraceSeconds: 45,
  calmRiseRate: 0.03,
  calmFallRate: 0.012,
  breathingCooldown: 300,
};

export class AdaptiveController {
  constructor({ baseline, sensitivity, startDate, config = ADAPTIVE_CONFIG }) {
    this.config = config;
    this.baseline = baseline || null;
    this.sensitivity = sensitivity;
    this.startDate = startDate;
    this.totals = {
      secondsWithSignal: 0, secondsWithoutSignal: 0, secondsElevated: 0, secondsMoving: 0,
      calmEpisodes: 0, recoveryDurations: [], breathingOffers: 0,
    };
    this.lastTick = null;
    this.lastSample = null;
    this.smoothed = null;
    this.provisionalValues = [];
    this.phase = 'waitingForSignal';
    this.aboveSeconds = 0;
    this.belowSeconds = 0;
    this.calmTarget = 0;
    this.calmLevel = 0;
    this.recoveryStartLevel = 0;
    this.recoverySeconds = 0;
    this.episodeStart = null;
    this.episodeRecovered = false;
    this.lastMovementAt = null;
    this.breathingSuggested = false;
    this.breathingOfferedThisEpisode = false;
    this.breathingDismissedAt = null;
  }

  /** Feed a real heart-rate sample { bpm, date }. Older or duplicate samples are ignored. */
  ingest(sample) {
    if (!isPlausible(sample.bpm)) return;
    if (this.lastSample && sample.date <= this.lastSample.date) return;
    if (this.smoothed !== null && this.lastSample) {
      const gap = Math.max(0.5, sample.date - this.lastSample.date);
      const alpha = 1 - Math.exp(-gap / this.config.smoothingTau);
      this.smoothed += alpha * (sample.bpm - this.smoothed);
    } else {
      this.smoothed = sample.bpm;
    }
    this.lastSample = sample;
    if ((!this.baseline || this.baseline.isProvisional)
      && sample.date - this.startDate <= this.config.provisionalWindow * 2) {
      this.provisionalValues.push(sample.bpm);
    }
  }

  dismissBreathingSuggestion(date) {
    this.breathingSuggested = false;
    this.breathingDismissedAt = date;
  }

  acceptBreathingSuggestion() {
    this.breathingSuggested = false;
  }

  /** Advance the engine. Call about once per second. movement: 0…1 or null. */
  update(now, movement) {
    const cfg = this.config;
    const sens = this.sensitivity;
    const dt = this.lastTick === null ? 0 : clamp(now - this.lastTick, 0, 5);
    this.lastTick = now;

    // 1. Movement
    if (movement != null && movement >= cfg.movementThreshold) this.lastMovementAt = now;
    const isMoving = this.lastMovementAt !== null && now - this.lastMovementAt < cfg.movementGraceSeconds;

    // 2. Signal freshness
    if (!this.lastSample || this.smoothed === null) {
      this.totals.secondsWithoutSignal += dt;
      this.phase = 'waitingForSignal';
      return this.output(now);
    }
    if (now - this.lastSample.date > cfg.staleAfter) {
      this.totals.secondsWithoutSignal += dt;
      this.phase = 'signalLost';
      return this.output(now);
    }
    this.totals.secondsWithSignal += dt;
    if (isMoving) this.totals.secondsMoving += dt;

    // 3. Baseline (calibrated or provisional)
    const elapsed = now - this.startDate;
    if (!this.baseline || this.baseline.isProvisional) {
      if (!this.baseline) {
        const estimate = elapsed >= cfg.provisionalWindow
          ? estimateBaseline(this.provisionalValues, { minimumSamples: cfg.provisionalMinimumSamples })
          : null;
        if (estimate) {
          this.baseline = {
            restingBPM: estimate.restingBPM, variability: estimate.variability, updatedAt: now,
            sampleCount: estimate.sampleCount, isProvisional: true, calibrationCount: 0, history: [],
          };
        } else {
          this.phase = 'settling';
          return this.output(now);
        }
      }
    } else if (elapsed < cfg.settleSeconds) {
      this.phase = 'settling';
      return this.output(now);
    }
    const baseline = this.baseline;
    const upper = elevatedThreshold(baseline, sens);
    const lower = recoveredThreshold(baseline, sens);
    const isAbove = this.smoothed > upper;
    const isBelowRecovered = this.smoothed < lower;
    if (isAbove) this.totals.secondsElevated += dt;

    // 4. Movement holds the engine: never escalate because of exercise.
    if (isMoving) {
      this.phase = 'moving';
      this.aboveSeconds = Math.max(0, this.aboveSeconds - dt);
      this.breathingSuggested = false;
      return this.output(now);
    }
    if (['moving', 'settling', 'waitingForSignal', 'signalLost'].includes(this.phase)) {
      this.phase = this.calmLevel > 0.01 ? 'recovering' : 'steady';
      if (this.phase === 'recovering') {
        this.recoveryStartLevel = this.calmLevel;
        this.recoverySeconds = 0;
        this.aboveSeconds = 0;
      }
    }

    // 5. Evidence accumulation with hysteresis
    if (isAbove) {
      this.aboveSeconds += dt;
      this.belowSeconds = 0;
    } else if (isBelowRecovered) {
      this.belowSeconds += dt;
      this.aboveSeconds = Math.max(0, this.aboveSeconds - dt * 2);
    } else {
      this.aboveSeconds = Math.max(0, this.aboveSeconds - dt * 0.5);
      this.belowSeconds = Math.max(0, this.belowSeconds - dt);
    }

    const excessUnits = (this.smoothed - upper) / elevationScale(baseline);
    const intensity = 0.5 + 0.5 * clamp(excessUnits / 3, 0, 1);

    // 6. Phase machine
    switch (this.phase) {
      case 'steady':
        if (this.aboveSeconds >= sens.sustainSeconds) {
          this.phase = 'rising';
          this.startEpisode(now);
        }
        break;
      case 'rising':
      case 'elevated': {
        const ramp = clamp((this.aboveSeconds - sens.sustainSeconds) / cfg.calmRampSeconds, 0, 1);
        this.calmTarget = Math.max(this.calmTarget, Math.min(1, Math.max(ramp, 0.15) * intensity));
        if (this.phase === 'rising' && this.aboveSeconds >= sens.breathingOfferSeconds) {
          this.phase = 'elevated';
          this.offerBreathingIfAllowed(now);
        }
        if (this.belowSeconds >= cfg.recoveryConfirmSeconds) {
          this.markRecovered(now);
          this.phase = 'recovering';
          this.recoveryStartLevel = Math.max(this.calmLevel, this.calmTarget);
          this.recoverySeconds = 0;
          this.breathingSuggested = false;
          // The elevation evidence is "used up": a new rise must be sustained again.
          this.aboveSeconds = 0;
        }
        break;
      }
      case 'recovering':
        this.recoverySeconds += dt;
        if (this.aboveSeconds >= sens.sustainSeconds / 2) {
          // Rose again before fully restoring: continue the ramp from the current level.
          this.phase = 'rising';
          this.calmTarget = this.calmLevel;
          this.aboveSeconds = sens.sustainSeconds + this.calmLevel * cfg.calmRampSeconds;
          if (this.episodeStart === null) this.startEpisode(now);
        } else {
          const fraction = clamp(this.recoverySeconds / cfg.restoreSeconds, 0, 1);
          this.calmTarget = this.recoveryStartLevel * (1 - fraction);
          if (fraction >= 1 && this.calmLevel < 0.01) {
            this.phase = 'steady';
            this.episodeStart = null;
            this.breathingOfferedThisEpisode = false;
          }
        }
        break;
      default:
        break;
    }

    // 7. Slew-limited output level for smooth audio transitions
    if (this.calmTarget > this.calmLevel) {
      this.calmLevel = Math.min(this.calmTarget, this.calmLevel + cfg.calmRiseRate * dt);
    } else {
      this.calmLevel = Math.max(this.calmTarget, this.calmLevel - cfg.calmFallRate * dt);
    }
    return this.output(now);
  }

  startEpisode(now) {
    this.episodeStart = now;
    this.episodeRecovered = false;
    this.breathingOfferedThisEpisode = false;
    this.totals.calmEpisodes += 1;
  }

  markRecovered(now) {
    if (this.episodeStart !== null && !this.episodeRecovered) {
      this.totals.recoveryDurations.push(now - this.episodeStart);
      this.episodeRecovered = true;
    }
  }

  offerBreathingIfAllowed(now) {
    if (this.breathingOfferedThisEpisode) return;
    if (this.breathingDismissedAt !== null && now - this.breathingDismissedAt < this.config.breathingCooldown) return;
    this.breathingOfferedThisEpisode = true;
    this.breathingSuggested = true;
    this.totals.breathingOffers += 1;
  }

  output(now) {
    const units = this.smoothed !== null && this.baseline
      ? (this.smoothed - this.baseline.restingBPM) / elevationScale(this.baseline)
      : null;
    return {
      state: this.phase,
      smoothedBPM: this.smoothed,
      latestBPM: this.lastSample ? this.lastSample.bpm : null,
      sampleAge: this.lastSample ? now - this.lastSample.date : null,
      calmLevel: this.calmLevel,
      breathingSuggested: this.breathingSuggested,
      elevationUnits: units,
      baseline: this.baseline,
    };
  }
}
