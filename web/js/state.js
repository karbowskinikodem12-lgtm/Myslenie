// App state and on-device storage (localStorage). Nothing leaves the phone.
import { DEFAULT_SETTINGS, emptyPreferences, learnFromSession, applyRating, recommendedTexture } from './core/preferences.js';
import { mergeBaseline, nudgeBaseline } from './core/baseline.js';
import { nowSeconds } from './core/models.js';

const KEYS = {
  settings: 'mindstrong.settings.v1',
  baseline: 'mindstrong.baseline.v1',
  sessions: 'mindstrong.sessions.v1',
  prefs: 'mindstrong.preferences.v1',
};

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    if (value === null || value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or disabled — the app keeps working for this visit */
  }
}

class AppState {
  constructor() {
    this.settings = { ...DEFAULT_SETTINGS, ...load(KEYS.settings, {}) };
    this.baseline = load(KEYS.baseline, null);
    this.sessions = load(KEYS.sessions, []);
    this.preferences = { ...emptyPreferences(), ...load(KEYS.prefs, {}) };
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  changed() {
    for (const fn of this.listeners) fn(this);
  }

  updateSettings(patch) {
    this.settings = { ...this.settings, ...patch };
    save(KEYS.settings, this.settings);
    this.changed();
  }

  applyCalibration(estimate) {
    this.baseline = mergeBaseline(this.baseline, estimate, nowSeconds());
    save(KEYS.baseline, this.baseline);
    this.changed();
  }

  resetBaseline() {
    this.baseline = null;
    save(KEYS.baseline, null);
    this.changed();
  }

  addSession(record, settledBPM) {
    this.sessions = [...this.sessions, record].slice(-500);
    save(KEYS.sessions, this.sessions);
    this.preferences = learnFromSession(this.preferences, record);
    save(KEYS.prefs, this.preferences);
    if (settledBPM !== null && this.baseline) {
      this.baseline = nudgeBaseline(this.baseline, settledBPM, nowSeconds());
      save(KEYS.baseline, this.baseline);
    }
    this.changed();
  }

  rate(sessionId, rating) {
    const session = this.sessions.find((s) => s.id === sessionId);
    if (!session) return;
    this.preferences = applyRating(this.preferences, rating, session.rating, session.calmTexture);
    session.rating = rating;
    save(KEYS.sessions, this.sessions);
    save(KEYS.prefs, this.preferences);
    this.changed();
  }

  deleteSession(sessionId) {
    this.sessions = this.sessions.filter((s) => s.id !== sessionId);
    save(KEYS.sessions, this.sessions);
    this.changed();
  }

  deleteAllData() {
    for (const key of Object.values(KEYS)) localStorage.removeItem(key);
    this.settings = { ...DEFAULT_SETTINGS, hasCompletedOnboarding: true };
    save(KEYS.settings, this.settings);
    this.baseline = null;
    this.sessions = [];
    this.preferences = emptyPreferences();
    this.changed();
  }

  exportData() {
    return JSON.stringify({
      exportedAt: new Date().toISOString(),
      app: 'MINDSTRONG (web)',
      settings: this.settings,
      baseline: this.baseline,
      sessions: this.sessions,
      preferences: this.preferences,
    }, null, 2);
  }

  /** The calm texture to use for the next session. */
  nextCalmTexture() {
    if (!this.settings.letAppChooseCalmTexture) return this.settings.calmTexture;
    return recommendedTexture(this.preferences, this.settings.calmTexture);
  }
}

export const appState = new AppState();
