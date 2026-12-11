// MINDSTRONG web — app shell: navigation, onboarding, shared widgets.
import { appState } from './state.js';
import { icon, esc } from './ui/components.js';
import { renderHome } from './ui/home.js';
import { renderHeart } from './ui/heart.js';
import { renderSound } from './ui/sound.js';
import { renderCalibration } from './ui/calibration.js';
import { renderProgress } from './ui/progress.js';
import { renderSettings } from './ui/settings.js';
import { openSession } from './ui/session.js';
import { showOnboarding } from './ui/onboarding.js';
import { parkCamera } from './ui/camera-slot.js';

const TABS = [
  { id: 'home', title: 'Home', icon: 'home', render: renderHome },
  { id: 'heart', title: 'Heart', icon: 'heart', render: renderHeart },
  { id: 'sound', title: 'Sound', icon: 'sound', render: renderSound },
  { id: 'calibration', title: 'Calibrate', icon: 'target', render: renderCalibration },
  { id: 'progress', title: 'Progress', icon: 'chart', render: renderProgress },
  { id: 'settings', title: 'Settings', icon: 'gear', render: renderSettings },
];

const view = document.getElementById('view');
const tabbar = document.getElementById('tabbar');
let current = null;
let cleanup = null;

export function navigate(id) {
  const tab = TABS.find((t) => t.id === id) || TABS[0];
  if (cleanup) { try { cleanup(); } catch { /* ignore */ } }
  cleanup = null;
  current = tab.id;
  parkCamera();
  view.innerHTML = '';
  view.style.animation = 'none';
  void view.offsetWidth; // restart the entrance animation
  view.style.animation = '';
  try {
    cleanup = tab.render({ root: view, state: appState, navigate, startSession }) || null;
  } catch (error) {
    console.error(error);
    view.innerHTML = `<div class="card"><h2>Something went wrong</h2><p class="muted small">${esc(error && error.message)}</p></div>`;
  }
  for (const b of tabbar.querySelectorAll('button')) b.classList.toggle('on', b.dataset.tab === tab.id);
  if (location.hash !== `#${tab.id}`) history.replaceState(null, '', `#${tab.id}`);
  window.scrollTo(0, 0);
}

export function startSession(options = {}) {
  // Stop anything on the current screen that uses the camera or audio first.
  if (cleanup) { try { cleanup(); } catch { /* ignore */ } }
  cleanup = null;
  openSession({ state: appState, ...options, onClose: () => navigate(options.returnTo || current || 'home') });
}

function buildTabbar() {
  tabbar.innerHTML = TABS.map((t) => `
    <button data-tab="${t.id}" aria-label="${t.title}">${icon(t.icon, 22)}<span>${t.title}</span></button>`).join('');
  tabbar.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]');
    if (b && b.dataset.tab !== current) navigate(b.dataset.tab);
  });
}

function boot() {
  buildTabbar();
  const initial = (location.hash || '#home').slice(1);
  navigate(TABS.some((t) => t.id === initial) ? initial : 'home');
  if (!appState.settings.hasCompletedOnboarding) {
    showOnboarding(() => {
      appState.updateSettings({ hasCompletedOnboarding: true });
      navigate(current);
    });
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

boot();
