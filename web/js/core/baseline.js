// Personal baseline and calibration — port of Baseline.swift.
import { Stats, clamp, isPlausible } from './models.js';

/**
 * BaselineProfile shape:
 * { restingBPM, variability, updatedAt, sampleCount, isProvisional, calibrationCount, history: CalibrationEntry[] }
 * CalibrationEntry: { date, restingBPM, variability, sampleCount, quality }
 */
export function makeProfile({ restingBPM, variability, updatedAt, sampleCount,
  isProvisional = false, calibrationCount = 1, history = [] }) {
  return { restingBPM, variability, updatedAt, sampleCount, isProvisional, calibrationCount, history };
}

/** The user's own variability, with a small relative floor so a very steady calibration is not hair-trigger. */
export const elevationScale = (p) => Math.max(p.variability, p.restingBPM * 0.025, 1.5);
export const elevatedThreshold = (p, s) => p.restingBPM + s.elevationUnits * elevationScale(p);
export const recoveredThreshold = (p, s) => p.restingBPM + s.elevationUnits * 0.5 * elevationScale(p);

export const QUALITY_TITLE = { high: 'Excellent', good: 'Good', low: 'Usable' };

/** Robust estimate: median + scaled MAD, then the mean of inliers. */
export function estimateBaseline(values, { rejectedForMovement = 0, minimumSamples }) {
  const plausible = values.filter(isPlausible);
  if (plausible.length < minimumSamples) return null;
  const median = Stats.median(plausible);
  const mad = Stats.mad(plausible);
  const robustSD = Math.max(1.4826 * mad, 1.0);
  const inliers = plausible.filter((x) => Math.abs(x - median) <= 3 * robustSD);
  if (inliers.length < minimumSamples) return null;
  const mean = Stats.mean(inliers);
  const spread = Math.max(Stats.standardDeviation(inliers) ?? robustSD, 1.0);
  const outliers = plausible.length - inliers.length + (values.length - plausible.length);
  const total = values.length + rejectedForMovement;
  const usableFraction = total > 0 ? inliers.length / total : 0;
  let quality;
  if (inliers.length >= minimumSamples * 2 && usableFraction > 0.8 && spread < mean * 0.08) quality = 'high';
  else if (usableFraction > 0.55) quality = 'good';
  else quality = 'low';
  return {
    restingBPM: mean, variability: spread, sampleCount: inliers.length,
    rejectedForMovement, rejectedAsOutliers: outliers, quality,
  };
}

/** Merge a calibration into an existing profile; recent calibrations weigh more. */
export function mergeBaseline(previous, estimate, date) {
  const entry = {
    date, restingBPM: estimate.restingBPM, variability: estimate.variability,
    sampleCount: estimate.sampleCount, quality: estimate.quality,
  };
  if (!previous || previous.isProvisional) {
    return makeProfile({
      restingBPM: estimate.restingBPM, variability: estimate.variability, updatedAt: date,
      sampleCount: estimate.sampleCount, calibrationCount: 1, history: [entry],
    });
  }
  const ageDays = (date - previous.updatedAt) / 86400;
  const previousWeight = ageDays > 60 ? 0.1 : 0.4;
  const qualityWeight = estimate.quality === 'low' ? 0.5 : 1.0;
  const newWeight = (1 - previousWeight) * qualityWeight;
  const total = newWeight + previousWeight;
  const history = [...(previous.history || []), entry].slice(-30);
  return makeProfile({
    restingBPM: (estimate.restingBPM * newWeight + previous.restingBPM * previousWeight) / total,
    variability: (estimate.variability * newWeight + previous.variability * previousWeight) / total,
    updatedAt: date, sampleCount: estimate.sampleCount,
    calibrationCount: previous.calibrationCount + 1, history,
  });
}

/** Nudge resting 10 % towards a long, still, settled period. Large disagreements are ignored. */
export function nudgeBaseline(profile, settled, date) {
  if (!profile || profile.isProvisional) return profile;
  if (Math.abs(settled - profile.restingBPM) / profile.restingBPM >= 0.12) return profile;
  return { ...profile, restingBPM: profile.restingBPM * 0.9 + settled * 0.1, updatedAt: date };
}

export const CALIBRATION_CONFIG = {
  duration: 180,
  warmup: 30,
  minimumSamples: 12,
  movementRejectThreshold: 0.3,
};

/** Collects real samples during a quiet sit and turns them into a personal baseline. */
export class BaselineCalibrator {
  constructor(startDate, config = CALIBRATION_CONFIG) {
    this.config = config;
    this.startDate = startDate;
    this.acceptedValues = [];
    this.rejectedForMovement = 0;
    this.warmupSamples = 0;
    this.seen = new Set();
  }

  /** sample: { bpm, date }. movement is null when no motion data is available. */
  add(sample, movement) {
    if (sample.date < this.startDate || !isPlausible(sample.bpm) || this.seen.has(sample.date)) return;
    this.seen.add(sample.date);
    if (sample.date - this.startDate < this.config.warmup) {
      this.warmupSamples += 1;
      return;
    }
    if (movement != null && movement > this.config.movementRejectThreshold) {
      this.rejectedForMovement += 1;
      return;
    }
    this.acceptedValues.push(sample.bpm);
  }

  elapsed(now) { return Math.max(0, now - this.startDate); }
  progress(now) { return clamp(this.elapsed(now) / this.config.duration, 0, 1); }
  isInWarmup(now) { return this.elapsed(now) < this.config.warmup; }
  isFinished(now) { return this.elapsed(now) >= this.config.duration; }

  outcome() {
    const estimate = estimateBaseline(this.acceptedValues, {
      rejectedForMovement: this.rejectedForMovement, minimumSamples: this.config.minimumSamples,
    });
    if (estimate) return { ok: true, estimate };
    return {
      ok: false, acceptedSamples: this.acceptedValues.length,
      needed: this.config.minimumSamples, rejectedForMovement: this.rejectedForMovement,
    };
  }
}
