// Port of the Swift core tests (Tests/MindStrongCoreTests) to the web version's JavaScript
// core, so both implementations are held to the same behaviour.
// Heart-rate sequences here are scripted test inputs only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AdaptiveController } from '../web/js/core/adaptive.js';
import {
  estimateBaseline, BaselineCalibrator, mergeBaseline, nudgeBaseline, makeProfile, elevatedThreshold,
} from '../web/js/core/baseline.js';
import { SENSITIVITY } from '../web/js/core/models.js';
import { BREATHING_PATTERNS, breathPhase, cycleLength } from '../web/js/core/catalog.js';
import {
  emptyPreferences, learnFromSession, applyRating, recommendedTexture, textureRanking, statsFor,
} from '../web/js/core/preferences.js';
import { progressSummary, settleDelta, SessionRecorder } from '../web/js/core/sessions.js';

const t0 = 1_000_000;
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ''} ${a} vs ${b}`);
const calibrated = (resting = 62, variability = 2.5) => makeProfile({ restingBPM: resting, variability, updatedAt: t0, sampleCount: 40 });
const engine = (baseline, sens = 'balanced') => new AdaptiveController({ baseline, sensitivity: SENSITIVITY[sens], startDate: t0 });

function run(e, from, seconds, bpm, { every = 5, movement = 0 } = {}) {
  const out = [];
  for (let s = 0; s < seconds; s++) {
    const t = from + s;
    const v = s % every === 0 ? bpm(t) : null;
    if (v !== null) e.ingest({ bpm: v, date: t0 + t });
    out.push(e.update(t0 + t, movement));
  }
  return out;
}
const last = (a) => a[a.length - 1];

test('no data means waiting and no adaptation', () => {
  const out = run(engine(calibrated()), 0, 120, () => null);
  assert.equal(last(out).state, 'waitingForSignal');
  assert.equal(last(out).calmLevel, 0);
  assert.equal(last(out).smoothedBPM, null);
});

test('steady heart rate keeps the original soundscape', () => {
  const out = run(engine(calibrated()), 0, 600, (t) => 62 + Math.sin(t / 7) * 2);
  assert.equal(last(out).state, 'steady');
  assert.equal(Math.max(...out.map((o) => o.calmLevel)), 0);
  assert.ok(!out.some((o) => o.breathingSuggested));
});

test('brief spike is ignored', () => {
  const e = engine(calibrated());
  run(e, 0, 60, () => 62);
  const spike = run(e, 60, 10, () => 85, { every: 2 });
  const after = run(e, 70, 120, () => 62);
  assert.equal(Math.max(...[...spike, ...after].map((o) => o.calmLevel)), 0);
  assert.equal(last(after).state, 'steady');
});

test('sustained elevation fades in calm, offers breathing, then restores', () => {
  const e = engine(calibrated());
  run(e, 0, 60, () => 62);
  const up = run(e, 60, 200, () => 80);
  assert.ok(up.some((o) => o.state === 'rising'));
  assert.equal(last(up).state, 'elevated');
  assert.ok(last(up).calmLevel > 0.6);
  assert.ok(last(up).breathingSuggested);
  for (let i = 1; i < up.length; i++) assert.ok(up[i].calmLevel - up[i - 1].calmLevel <= 0.031);
  const down = run(e, 260, 240, () => 62);
  assert.ok(down.some((o) => o.state === 'recovering'));
  assert.equal(last(down).state, 'steady');
  near(last(down).calmLevel, 0, 0.001);
  for (let i = 1; i < down.length; i++) assert.ok(down[i - 1].calmLevel - down[i].calmLevel <= 0.0121);
  assert.equal(e.totals.calmEpisodes, 1);
  assert.equal(e.totals.recoveryDurations.length, 1);
  assert.equal(e.totals.breathingOffers, 1);
});

test('long elevation recovers without flip-flopping', () => {
  const e = engine(calibrated());
  run(e, 0, 60, () => 62);
  run(e, 60, 300, () => 82);
  const rec = run(e, 360, 130, () => 62);
  const first = rec.findIndex((o) => o.state === 'recovering');
  const after = rec.slice(first);
  assert.ok(!after.some((o) => o.state === 'rising' || o.state === 'elevated'));
  for (let i = 1; i < after.length; i++) assert.ok(after[i].calmLevel <= after[i - 1].calmLevel);
  assert.equal(last(rec).state, 'steady');
});

test('renewed sustained rise during recovery resumes calming', () => {
  const e = engine(calibrated());
  run(e, 0, 60, () => 62);
  run(e, 60, 150, () => 82);
  const partial = run(e, 210, 40, () => 62);
  assert.equal(last(partial).state, 'recovering');
  const again = run(e, 250, 60, () => 84);
  assert.ok(again.some((o) => o.state === 'rising'));
  assert.ok(last(again).calmLevel > last(partial).calmLevel);
});

test('movement pauses escalation', () => {
  const e = engine(calibrated());
  run(e, 0, 60, () => 62);
  const walking = run(e, 60, 240, () => 95, { movement: 0.6 });
  assert.equal(last(walking).state, 'moving');
  assert.equal(Math.max(...walking.map((o) => o.calmLevel)), 0);
  assert.ok(!walking.some((o) => o.breathingSuggested));
});

test('stale signal freezes instead of guessing', () => {
  const e = engine(calibrated());
  run(e, 0, 60, () => 62);
  const rising = run(e, 60, 90, () => 80);
  assert.ok(last(rising).calmLevel > 0);
  const lost = run(e, 150, 120, () => null);
  assert.equal(last(lost).state, 'signalLost');
  const tail = lost.slice(-80).map((o) => o.calmLevel);
  near(Math.max(...tail), Math.min(...tail), 0.0001);
});

test('provisional baseline is learned without calibration', () => {
  const e = engine(null);
  const first = run(e, 0, 85, () => 70);
  assert.equal(last(first).state, 'settling');
  const next = run(e, 85, 30, () => 70);
  assert.equal(last(next).state, 'steady');
  assert.equal(last(next).baseline.isProvisional, true);
  near(last(next).baseline.restingBPM, 70, 0.5);
});

test('thresholds are personal, not universal', () => {
  const a = run(engine(calibrated(58, 2)), 0, 300, () => 78);
  const b = run(engine(calibrated(74, 3)), 0, 300, () => 78);
  assert.ok(last(a).calmLevel > 0.3);
  assert.equal(last(b).calmLevel, 0);
});

test('dismissed breathing is not repeated immediately', () => {
  const e = engine(calibrated(), 'responsive');
  run(e, 0, 30, () => 62);
  const up = run(e, 30, 150, () => 82);
  assert.ok(last(up).breathingSuggested);
  e.dismissBreathingSuggestion(t0 + 180);
  const still = run(e, 180, 120, () => 82);
  assert.ok(!still.some((o) => o.breathingSuggested));
});

test('implausible samples are rejected', () => {
  const e = engine(calibrated());
  e.ingest({ bpm: 0, date: t0 });
  e.ingest({ bpm: 400, date: t0 + 1 });
  assert.equal(e.update(t0 + 2, null).state, 'waitingForSignal');
});

test('robust estimate ignores glitches', () => {
  const values = Array.from({ length: 40 }, (_, i) => 60 + (i % 5) - 2).concat([140, 25, 160]);
  const est = estimateBaseline(values, { minimumSamples: 12 });
  near(est.restingBPM, 60, 0.5);
  assert.ok(est.variability < 3);
  assert.equal(est.rejectedAsOutliers, 3);
});

test('calibrator skips warm-up and movement', () => {
  const c = new BaselineCalibrator(t0);
  for (let s = 0; s < 180; s += 5) {
    const moving = s >= 100 && s < 130;
    c.add({ bpm: s < 30 ? 90 : 64, date: t0 + s }, moving ? 0.8 : 0.05);
  }
  assert.equal(c.warmupSamples, 6);
  assert.equal(c.rejectedForMovement, 6);
  const o = c.outcome();
  assert.ok(o.ok);
  near(o.estimate.restingBPM, 64, 0.01);
  assert.ok(c.isFinished(t0 + 180));
});

test('calibrator reports insufficient data honestly', () => {
  const c = new BaselineCalibrator(t0);
  for (const s of [40, 60, 80]) c.add({ bpm: 63, date: t0 + s }, null);
  assert.deepEqual(c.outcome(), { ok: false, acceptedSamples: 3, needed: 12, rejectedForMovement: 0 });
});

test('recalibration blends with previous baseline', () => {
  const est = (r, v) => ({ restingBPM: r, variability: v, sampleCount: 30, rejectedForMovement: 0, rejectedAsOutliers: 0, quality: 'high' });
  const first = mergeBaseline(null, est(60, 2), t0);
  const second = mergeBaseline(first, est(70, 4), t0 + 86400);
  near(second.restingBPM, 66, 0.01);
  assert.equal(second.calibrationCount, 2);
  assert.equal(second.history.length, 2);
  assert.ok(elevatedThreshold(second, SENSITIVITY.gentle) > elevatedThreshold(second, SENSITIVITY.responsive));
});

test('session nudge is small and ignores outliers', () => {
  const p = makeProfile({ restingBPM: 60, variability: 2, updatedAt: t0, sampleCount: 30 });
  near(nudgeBaseline(p, 58, t0).restingBPM, 59.8, 0.001);
  assert.equal(nudgeBaseline(p, 80, t0).restingBPM, 60);
});

test('breathing patterns', () => {
  const p = BREATHING_PATTERNS.longExhale;
  assert.equal(cycleLength(p), 10);
  assert.equal(breathPhase(p, 0).stage, 'inhale');
  near(breathPhase(p, 4).envelope, 1, 1e-9);
  assert.equal(breathPhase(p, 7).stage, 'exhale');
  assert.equal(breathPhase(p, 25).cycle, 2);
  const box = BREATHING_PATTERNS.box;
  assert.equal(breathPhase(box, 5).stage, 'holdIn');
  assert.equal(breathPhase(box, 13).stage, 'holdOut');
});

const rec = (texture, recoveries) => ({
  id: Math.random().toString(), startedAt: 0, endedAt: 600, soundMode: 'ocean', calmTexture: texture,
  heartRateSeries: [], signalCoverage: 1, recoveryDurations: recoveries,
});

test('explores untried textures first', () => {
  let prefs = emptyPreferences();
  assert.equal(recommendedTexture(prefs, 'warmPad'), 'warmPad');
  prefs = learnFromSession(prefs, rec('warmPad', [60]));
  prefs = learnFromSession(prefs, rec('warmPad', [60]));
  assert.notEqual(recommendedTexture(prefs, 'warmPad'), 'warmPad');
});

test('ratings and recovery drive the recommendation', () => {
  let prefs = emptyPreferences();
  for (const t of ['warmPad', 'singingBowls', 'softHush']) {
    prefs = learnFromSession(prefs, rec(t, [150, 160]));
    prefs = learnFromSession(prefs, rec(t, [150, 160]));
  }
  prefs = learnFromSession(prefs, rec('singingBowls', [40, 50, 45]));
  prefs = applyRating(prefs, 'helped', null, 'singingBowls');
  prefs = applyRating(prefs, 'helped', null, 'singingBowls');
  prefs = applyRating(prefs, 'notHelpful', null, 'softHush');
  assert.equal(recommendedTexture(prefs, 'warmPad'), 'singingBowls');
  assert.equal(last(textureRanking(prefs)).texture, 'softHush');
  prefs = applyRating(prefs, 'helped', 'notHelpful', 'softHush');
  assert.equal(statsFor(prefs, 'softHush').notHelpfulVotes, 0);
  assert.equal(statsFor(prefs, 'softHush').helpedVotes, 1);
});

test('streak and week summary', () => {
  const now = new Date(2026, 11, 11, 18, 0, 0).getTime() / 1000;
  const day = (n, minutes) => {
    const d = new Date(2026, 11, 11 - n, 9, 0, 0).getTime() / 1000;
    return { startedAt: d, endedAt: d + minutes * 60, heartRateSeries: [], signalCoverage: 0, recoveryDurations: [] };
  };
  const s = progressSummary([day(0, 10), day(1, 5), day(2, 8), day(5, 12)], now);
  assert.equal(s.totalSessions, 4);
  near(s.totalMinutes, 35, 0.001);
  assert.equal(s.currentStreakDays, 3);
  assert.equal(s.lastSevenDays.length, 7);
  near(last(s.lastSevenDays).minutes, 10, 0.001);
});

test('settle delta requires enough data', () => {
  const series = [];
  for (let t = 0; t <= 600; t += 5) series.push({ t, bpm: 72 - t / 60 });
  const r = { startedAt: 0, endedAt: 600, heartRateSeries: series, signalCoverage: 0.95 };
  assert.ok(settleDelta(r) < -7);
  assert.equal(settleDelta({ ...r, signalCoverage: 0.2 }), null);
});

test('recorder downsamples real samples only', () => {
  const start = 3_000_000;
  const r = new SessionRecorder(start);
  for (let s = 0; s < 60; s++) r.record({ bpm: 65, date: start + s });
  r.record({ bpm: 300, date: start + 100 });
  assert.equal(r.series.length, 12);
  const record = r.finish(start + 120, 'wind', 'softHush', null, {
    secondsWithSignal: 60, secondsElevated: 0, secondsMoving: 0, calmEpisodes: 0, recoveryDurations: [],
  });
  near(record.signalCoverage, 0.5, 0.001);
  assert.equal(record.baselineWasProvisional, true);
});
