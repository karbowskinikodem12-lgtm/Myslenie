// Learning preferred calming sounds — port of SoundPreferences.swift.
// Evidence: explicit after-session ratings, plus how quickly heart rate returned near
// baseline after a calm episode started with that texture. A Beta(2,2) prior keeps one
// session from dominating, and every texture is tried twice before scores take over.
import { Stats } from './models.js';
import { CALM_TEXTURES } from './catalog.js';

export const emptyPreferences = () => ({ stats: {}, modeUsage: {} });
const emptyStats = () => ({ sessions: 0, helpedVotes: 0, notHelpfulVotes: 0, recoveryDurations: [] });

export const statsFor = (prefs, texture) => ({ ...emptyStats(), ...(prefs.stats[texture] || {}) });

export function learnFromSession(prefs, session) {
  const s = statsFor(prefs, session.calmTexture);
  s.sessions += 1;
  s.recoveryDurations = [...s.recoveryDurations, ...session.recoveryDurations].slice(-50);
  return {
    stats: { ...prefs.stats, [session.calmTexture]: s },
    modeUsage: { ...prefs.modeUsage, [session.soundMode]: (prefs.modeUsage[session.soundMode] || 0) + 1 },
  };
}

export function applyRating(prefs, rating, previous, texture) {
  const s = statsFor(prefs, texture);
  const adjust = (r, delta) => {
    if (r === 'helped') s.helpedVotes = Math.max(0, s.helpedVotes + delta);
    else if (r === 'notHelpful') s.notHelpfulVotes = Math.max(0, s.notHelpfulVotes + delta);
    else if (r === 'neutral') {
      s.helpedVotes = Math.max(0, s.helpedVotes + delta * 0.5);
      s.notHelpfulVotes = Math.max(0, s.notHelpfulVotes + delta * 0.5);
    }
  };
  if (previous) adjust(previous, -1);
  adjust(rating, 1);
  return { ...prefs, stats: { ...prefs.stats, [texture]: s } };
}

/** 0…1 score; 0.5 means "no evidence either way". */
export function textureScore(prefs, texture) {
  const s = statsFor(prefs, texture);
  const ratingScore = (s.helpedVotes + 2) / (s.helpedVotes + s.notHelpfulVotes + 4);
  const mean = Stats.mean(s.recoveryDurations);
  let recoveryScore = 0.5;
  if (mean !== null) {
    const raw = 1 / (1 + mean / 120);
    const confidence = Math.min(1, s.recoveryDurations.length / 5);
    recoveryScore = 0.5 * (1 - confidence) + raw * confidence;
  }
  return 0.65 * ratingScore + 0.35 * recoveryScore;
}

export function textureRanking(prefs) {
  return CALM_TEXTURES
    .map((t) => ({ texture: t.id, score: textureScore(prefs, t.id) }))
    .sort((a, b) => (a.score === b.score ? (a.texture < b.texture ? -1 : 1) : b.score - a.score));
}

export function recommendedTexture(prefs, fallback) {
  const untried = CALM_TEXTURES.map((t) => t.id).filter((id) => statsFor(prefs, id).sessions < 2);
  if (untried.length) {
    if (untried.includes(fallback)) return fallback;
    return untried.reduce((best, id) => (statsFor(prefs, id).sessions < statsFor(prefs, best).sessions ? id : best));
  }
  return textureRanking(prefs)[0]?.texture || fallback;
}

export const hasLearnedAnything = (prefs) => Object.values(prefs.stats).some((s) => s.sessions > 0);

export const DEFAULT_SETTINGS = {
  hasCompletedOnboarding: false,
  sensitivity: 'balanced',
  soundMode: 'ocean',
  calmTexture: 'warmPad',
  letAppChooseCalmTexture: true,
  breathingPattern: 'longExhale',
  sessionMinutes: 10,
  volume: 0.75,
  useMotionSensor: true,
  useTorch: true,
};
