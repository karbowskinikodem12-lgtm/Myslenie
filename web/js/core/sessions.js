// Session history and progress analytics — port of SessionRecord.swift.
import { Stats, clamp, isPlausible } from './models.js';

export const RATINGS = {
  helped: { id: 'helped', title: 'Helped' },
  neutral: { id: 'neutral', title: 'Not sure' },
  notHelpful: { id: 'notHelpful', title: "Didn't help" },
};

export const duration = (r) => r.endedAt - r.startedAt;
const bpms = (r) => r.heartRateSeries.map((p) => p.bpm);
export const averageBPM = (r) => Stats.mean(bpms(r));
export const minimumBPM = (r) => (r.heartRateSeries.length ? Math.min(...bpms(r)) : null);
export const maximumBPM = (r) => (r.heartRateSeries.length ? Math.max(...bpms(r)) : null);
export const openingBPM = (r) => Stats.mean(r.heartRateSeries.filter((p) => p.t <= 120).map((p) => p.bpm));
export const closingBPM = (r) => {
  const end = duration(r);
  return Stats.mean(r.heartRateSeries.filter((p) => p.t >= end - 120).map((p) => p.bpm));
};

/** Opening → closing change (negative = settled lower). Needs ≥ 5 min and ≥ 50 % coverage. */
export function settleDelta(r) {
  if (duration(r) < 300 || r.signalCoverage < 0.5) return null;
  const o = openingBPM(r);
  const c = closingBPM(r);
  if (o === null || c === null) return null;
  return c - o;
}

export const averageRecoverySeconds = (r) => Stats.mean(r.recoveryDurations);

let idCounter = 0;
const makeId = () => (globalThis.crypto?.randomUUID
  ? globalThis.crypto.randomUUID()
  : `s-${Date.now().toString(36)}-${(idCounter++).toString(36)}`);

/** Builds a session record while a session runs. */
export class SessionRecorder {
  constructor(startedAt, minimumSpacing = 5) {
    this.id = makeId();
    this.startedAt = startedAt;
    this.minimumSpacing = minimumSpacing;
    this.series = [];
    this.lastSampleDate = null;
    this.breathingSeconds = 0;
    this.settledCandidates = [];
  }

  record(sample) {
    if (!isPlausible(sample.bpm) || sample.date < this.startedAt) return;
    if (this.lastSampleDate !== null && sample.date - this.lastSampleDate < this.minimumSpacing) return;
    this.lastSampleDate = sample.date;
    this.series.push({ t: sample.date - this.startedAt, bpm: Math.round(sample.bpm * 10) / 10 });
  }

  tick(dt, output, breathingActive) {
    if (breathingActive) this.breathingSeconds += dt;
    if (output.state === 'steady' && output.smoothedBPM !== null && (output.sampleAge ?? 99) < 10) {
      this.settledCandidates.push(output.smoothedBPM);
    }
  }

  /** 20th percentile of still, steady periods; needs ~3 minutes of such data. */
  get settledBPM() {
    if (this.settledCandidates.length < 180) return null;
    return Stats.percentile(this.settledCandidates, 0.2);
  }

  finish(end, mode, texture, baseline, totals) {
    const d = Math.max(1, end - this.startedAt);
    return {
      id: this.id,
      startedAt: this.startedAt,
      endedAt: end,
      soundMode: mode,
      calmTexture: texture,
      baselineBPM: baseline ? baseline.restingBPM : null,
      baselineWasProvisional: baseline ? !!baseline.isProvisional : true,
      heartRateSeries: this.series,
      signalCoverage: clamp(totals.secondsWithSignal / d, 0, 1),
      secondsElevated: totals.secondsElevated,
      secondsMoving: totals.secondsMoving,
      calmEpisodes: totals.calmEpisodes,
      recoveryDurations: totals.recoveryDurations,
      breathingSeconds: this.breathingSeconds,
      rating: null,
      source: 'camera',
    };
  }
}

const startOfDay = (seconds) => {
  const d = new Date(seconds * 1000);
  d.setHours(0, 0, 0, 0);
  return d.getTime() / 1000;
};
const addDays = (dayStart, n) => {
  const d = new Date(dayStart * 1000);
  d.setDate(d.getDate() + n);
  return d.getTime() / 1000;
};

export function progressSummary(sessions, now) {
  const sorted = [...sessions].sort((a, b) => a.startedAt - b.startedAt);
  const totalMinutes = sorted.reduce((acc, s) => acc + duration(s) / 60, 0);

  const today = startOfDay(now);
  const lastSevenDays = [];
  for (let offset = 6; offset >= 0; offset--) {
    const day = addDays(today, -offset);
    const minutes = sorted
      .filter((s) => startOfDay(s.startedAt) === day)
      .reduce((acc, s) => acc + duration(s) / 60, 0);
    lastSevenDays.push({ day, minutes });
  }

  const sessionDays = new Set(sorted.map((s) => startOfDay(s.startedAt)));
  let streak = 0;
  let cursor = today;
  if (!sessionDays.has(cursor)) cursor = addDays(today, -1);
  while (sessionDays.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }

  const settles = sorted.map(settleDelta).filter((x) => x !== null);
  const recoveries = sorted.map(averageRecoverySeconds).filter((x) => x !== null);
  const split = (values) => {
    const recent = values.slice(-5);
    const earlier = values.slice(0, Math.max(0, values.length - 5)).slice(-5);
    return { recent: Stats.mean(recent), earlier: earlier.length >= 2 ? Stats.mean(earlier) : null };
  };
  const ss = split(settles);
  const rs = split(recoveries);
  const summary = {
    totalSessions: sorted.length,
    totalMinutes,
    currentStreakDays: streak,
    lastSevenDays,
    recentSettleDelta: ss.recent,
    earlierSettleDelta: ss.earlier,
    recentRecoverySeconds: rs.recent,
    earlierRecoverySeconds: rs.earlier,
  };
  summary.insight = insightText(summary);
  return summary;
}

/** Plain-language reading of the trend. Never overclaims. */
function insightText(s) {
  if (s.totalSessions === 0) return 'Your first session will appear here.';
  if (s.recentRecoverySeconds !== null && s.earlierRecoverySeconds !== null && s.earlierRecoverySeconds > 0) {
    const change = (s.recentRecoverySeconds - s.earlierRecoverySeconds) / s.earlierRecoverySeconds;
    if (change < -0.15) return 'Recently your heart rate has been returning to your baseline faster during sessions.';
    if (change > 0.15) return 'Recent sessions took longer to settle. Sleep, caffeine and activity all play a part.';
  }
  if (s.recentSettleDelta !== null && s.recentSettleDelta < -2) {
    return 'On average your heart rate ends recent sessions lower than it starts.';
  }
  if (s.totalSessions < 3) return 'A few more sessions will reveal your personal trends.';
  return 'Consistency matters more than any single session. Keep going at your own pace.';
}
