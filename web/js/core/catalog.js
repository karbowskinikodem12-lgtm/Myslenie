// Sound catalogue and breathing patterns — port of SoundCatalog.swift.
import { clamp } from './models.js';

export const SOUND_MODES = [
  { id: 'ocean', title: 'Ocean', subtitle: 'Slow waves rolling in', index: 0, icon: 'waves' },
  { id: 'rain', title: 'Soft Rain', subtitle: 'Rain on leaves, close and gentle', index: 1, icon: 'rain' },
  { id: 'wind', title: 'High Wind', subtitle: 'Air moving across open land', index: 2, icon: 'wind' },
  { id: 'cosmos', title: 'Deep Space', subtitle: 'A wide, shimmering drone', index: 3, icon: 'sparkles' },
];

export const CALM_TEXTURES = [
  { id: 'warmPad', title: 'Warm Pad', subtitle: 'Low, warm chord that breathes slowly', index: 0, icon: 'pad' },
  { id: 'singingBowls', title: 'Singing Bowls', subtitle: 'Distant bowls with long, fading tones', index: 1, icon: 'bell' },
  { id: 'softHush', title: 'Soft Hush', subtitle: 'Deep, muffled noise like far-off surf', index: 2, icon: 'hush' },
];

export const modeById = (id) => SOUND_MODES.find((m) => m.id === id) || SOUND_MODES[0];
export const textureById = (id) => CALM_TEXTURES.find((t) => t.id === id) || CALM_TEXTURES[0];

export const BREATH_INSTRUCTION = {
  inhale: 'Breathe in', holdIn: 'Hold', exhale: 'Breathe out', holdOut: 'Rest',
};

export const BREATHING_PATTERNS = {
  resonant: {
    id: 'resonant', title: 'Even 5.5',
    subtitle: 'In 5.5 s · out 5.5 s — about 5–6 breaths per minute',
    durations: { inhale: 5.5, holdIn: 0, exhale: 5.5, holdOut: 0 },
  },
  longExhale: {
    id: 'longExhale', title: 'Longer Exhale',
    subtitle: 'In 4 s · out 6 s — an unhurried, longer out-breath',
    durations: { inhale: 4, holdIn: 0, exhale: 6, holdOut: 0 },
  },
  box: {
    id: 'box', title: 'Box', subtitle: 'In 4 · hold 4 · out 4 · hold 4',
    durations: { inhale: 4, holdIn: 4, exhale: 4, holdOut: 4 },
  },
};

export function cycleLength(pattern) {
  const d = pattern.durations;
  return d.inhale + d.holdIn + d.exhale + d.holdOut;
}

const eased = (x) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(x, 0, 1));

/** Where in the breathing cycle we are after `elapsed` seconds. */
export function breathPhase(pattern, elapsed) {
  const d = pattern.durations;
  const length = cycleLength(pattern);
  const t = Math.max(0, elapsed);
  const cycle = Math.floor(t / length);
  let local = t % length;
  if (local < d.inhale) {
    const p = local / d.inhale;
    return { stage: 'inhale', stageProgress: p, secondsRemaining: d.inhale - local, envelope: eased(p), cycle };
  }
  local -= d.inhale;
  if (local < d.holdIn) {
    return { stage: 'holdIn', stageProgress: local / d.holdIn, secondsRemaining: d.holdIn - local, envelope: 1, cycle };
  }
  local -= d.holdIn;
  if (local < d.exhale) {
    const p = local / d.exhale;
    return { stage: 'exhale', stageProgress: p, secondsRemaining: d.exhale - local, envelope: 1 - eased(p), cycle };
  }
  local -= d.exhale;
  const holdOut = Math.max(d.holdOut, 0.0001);
  return {
    stage: 'holdOut', stageProgress: local / holdOut,
    secondsRemaining: Math.max(0, d.holdOut - local), envelope: 0, cycle,
  };
}
