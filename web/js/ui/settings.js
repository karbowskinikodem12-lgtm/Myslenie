import { icon, esc, rangeFill } from './components.js';
import { SENSITIVITY } from '../core/models.js';
import { BREATHING_PATTERNS } from '../core/catalog.js';
import { motion, screenAwake } from '../controllers.js';
import { audioEngine } from '../audio/engine.js';

export function renderSettings({ root, state }) {
  const render = () => {
    const s = state.settings;
    root.innerHTML = `
      <div class="eyebrow">Settings</div>
      <h1 class="screen-title">Preferences</h1>
      <p class="screen-sub">Tune how MINDSTRONG responds to you.</p>

      <section class="card">
        <h2>Sensitivity</h2>
        <p class="small muted" style="margin-top:0">How large and how long a change must be before the sound reacts. Always relative to your own baseline.</p>
        ${Object.values(SENSITIVITY).map((x) => `
          <button class="choice ${s.sensitivity === x.id ? 'selected' : ''}" data-sens="${x.id}">
            <span><div class="t">${x.title}</div><div class="s">${x.explanation} Reacts after ${x.sustainSeconds} s.</div></span><span class="check"></span>
          </button>`).join('')}
      </section>

      <section class="card">
        <h2>Session length</h2>
        <div class="segmented">
          ${[5, 10, 15, 20, 0].map((m) => `<button data-min="${m}" class="${s.sessionMinutes === m ? 'on' : ''}">${m === 0 ? '∞' : `${m}m`}</button>`).join('')}
        </div>
      </section>

      <section class="card">
        <h2>Breathing guidance</h2>
        ${Object.values(BREATHING_PATTERNS).map((p) => `
          <button class="choice ${s.breathingPattern === p.id ? 'selected' : ''}" data-breath="${p.id}">
            <span class="ic">${icon('lungs', 20)}</span>
            <span><div class="t">${p.title}</div><div class="s">${p.subtitle}</div></span><span class="check"></span>
          </button>`).join('')}
      </section>

      <section class="card">
        <h2>Sensors</h2>
        <div class="info-row">
          <span><div style="font-weight:600">${icon('flash', 15)} Use flash</div><div class="small muted">Lights your fingertip for a stronger pulse signal</div></span>
          <label class="toggle"><input type="checkbox" data-torch ${s.useTorch ? 'checked' : ''}><span></span></label>
        </div>
        <div class="info-row">
          <span><div style="font-weight:600">${icon('move', 15)} Motion awareness</div><div class="small muted">Pause adaptation while you move. Uses the motion sensor. ${motion.permission === 'denied' ? '<b style="color:var(--amber)">Permission was denied</b>: allow Motion &amp; Orientation for Safari in iPhone Settings.' : ''}</div></span>
          <label class="toggle"><input type="checkbox" data-motion ${s.useMotionSensor ? 'checked' : ''}><span></span></label>
        </div>
        <div class="info-row">
          <span><div style="font-weight:600">Keep screen awake</div><div class="small muted">${screenAwake.supported ? 'Automatic during measurement and sessions' : 'Not supported by this browser. Set Auto-Lock to “Never” during sessions.'}</div></span>
          <span class="badge ${screenAwake.supported ? 'green' : 'amber'}">${screenAwake.supported ? 'On' : 'Manual'}</span>
        </div>
      </section>

      <section class="card">
        <h2>Volume</h2>
        <input type="range" min="0" max="100" value="${Math.round(s.volume * 100)}" data-volume aria-label="Volume">
      </section>

      <section class="card">
        <h2>Your data</h2>
        <p class="small muted" style="margin-top:0">${icon('lock', 14)} Everything is stored only in this browser on this phone. Nothing is uploaded. There is no account, no analytics and no tracking. Camera frames are reduced to colour averages and immediately discarded.</p>
        <div class="grid2">
          <button class="btn ghost sm" data-export>${icon('download', 16)} Export</button>
          <button class="btn danger sm" data-delete>${icon('trash', 16)} Delete all</button>
        </div>
        <p class="tiny faint" style="margin:10px 0 0">Note: Safari may remove website data if the site isn't opened for several weeks. Adding MINDSTRONG to your Home Screen keeps it safer. Export now and then if you want a backup.</p>
      </section>

      <section class="card">
        <h2>What this version can and can’t do</h2>
        <div class="stack small muted">
          <div><b style="color:var(--text)">Pulse:</b> measured with the camera and flash (photoplethysmography, the same optical principle as watch and earbud sensors). A number appears only when two independent methods agree on a clean signal.</div>
          <div><b style="color:var(--text)">AirPods Pro 3 heart rate:</b> not available here. Apple doesn't let websites read AirPods or Health data. The native iOS app in this project does, but installing it needs a computer once or an Apple Developer account.</div>
          <div><b style="color:var(--text)">Background:</b> the camera and sound only run while MINDSTRONG is on screen. Locking the phone pauses the session.</div>
          <div><b style="color:var(--text)">Health:</b> heart rate reflects physical arousal, not your thoughts. MINDSTRONG is a relaxation aid, not a medical device. If you have heart concerns, talk to a doctor.</div>
        </div>
      </section>

      <section class="card">
        <h2>Install on your iPhone</h2>
        <ol class="small muted" style="margin:0;padding-left:18px;line-height:1.7">
          <li>Open this page in <b>Safari</b>.</li>
          <li>Tap the <b>Share</b> button, then <b>Add to Home Screen</b>.</li>
          <li>Open MINDSTRONG from its icon. It runs full-screen and works offline.</li>
        </ol>
      </section>
      <p class="footer-note">MINDSTRONG web · version <span data-version>1.0</span></p>
    `;

    root.querySelectorAll('[data-sens]').forEach((b) => b.addEventListener('click', () => { state.updateSettings({ sensitivity: b.dataset.sens }); rerender(); }));
    root.querySelectorAll('[data-min]').forEach((b) => b.addEventListener('click', () => { state.updateSettings({ sessionMinutes: Number(b.dataset.min) }); rerender(); }));
    root.querySelectorAll('[data-breath]').forEach((b) => b.addEventListener('click', () => { state.updateSettings({ breathingPattern: b.dataset.breath }); rerender(); }));
    root.querySelector('[data-torch]').addEventListener('change', (e) => state.updateSettings({ useTorch: e.target.checked }));
    root.querySelector('[data-motion]').addEventListener('change', async (e) => {
      const on = e.target.checked;
      if (on && motion.permission === 'unknown') await motion.requestPermission();
      state.updateSettings({ useMotionSensor: on });
      rerender();
    });
    const vol = root.querySelector('[data-volume]');
    rangeFill(vol);
    vol.addEventListener('input', () => {
      rangeFill(vol);
      const v = Number(vol.value) / 100;
      audioEngine().setVolume(v);
      state.updateSettings({ volume: v });
    });
    root.querySelector('[data-export]').addEventListener('click', () => exportData(state));
    root.querySelector('[data-delete]').addEventListener('click', () => {
      if (confirm('Delete your baseline, all sessions and learned preferences from this phone? This cannot be undone.')) {
        state.deleteAllData();
        rerender();
      }
    });
    fetch('version.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((v) => {
      const el = root.querySelector('[data-version]');
      if (v && el) el.textContent = esc(v.version);
    }).catch(() => {});
  };
  const rerender = () => { const y = window.scrollY; render(); window.scrollTo(0, y); };
  render();
  return () => {};
}

async function exportData(state) {
  const json = state.exportData();
  const name = `mindstrong-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([json], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'MINDSTRONG data' });
      return;
    } catch { /* cancelled or unsupported — fall back to download */ }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
