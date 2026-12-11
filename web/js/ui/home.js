import { icon, Format, createOrb, esc } from './components.js';
import { cameraSupported } from '../sensors/camera-pulse.js';
import { modeById, textureById } from '../core/catalog.js';
import { averageBPM, duration } from '../core/sessions.js';
import { SENSITIVITY } from '../core/models.js';
import { audioEngine } from '../audio/engine.js';

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Good night';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export function renderHome({ root, state, navigate, startSession }) {
  const s = state.settings;
  const baseline = state.baseline;
  const last = state.sessions[state.sessions.length - 1];
  const camOK = cameraSupported();
  const minutesLabel = s.sessionMinutes > 0 ? `${s.sessionMinutes} min` : 'Open-ended';

  root.innerHTML = `
    <div class="eyebrow">${greeting()}</div>
    <h1 class="screen-title">MINDSTRONG</h1>
    <p class="screen-sub">Mental training with sound that follows your pulse.</p>

    <section class="card glow hero">
      <div class="orb-wrap"><canvas data-orb></canvas>
        <div class="orb-center"><div class="small muted">${esc(modeById(s.soundMode).title)}</div>
        <div style="font-size:26px;font-weight:700;margin-top:2px">${minutesLabel}</div></div>
      </div>
      <button class="btn primary big block" data-start style="margin-top:8px">${icon('play', 20)} Start session</button>
      <div class="segmented" style="margin-top:12px" role="radiogroup" aria-label="Heart-rate source">
        <button data-hr="1" class="on">With pulse (camera)</button>
        <button data-hr="0">Sound only</button>
      </div>
      <p class="tiny faint" data-hr-note style="margin:10px 2px 0"></p>
    </section>

    <section class="card">
      <div class="card-head"><h2>Status</h2></div>
      <div class="grid2">
        <div class="tile">
          <div class="label"><span class="dot ${camOK ? 'ok' : 'bad'}"></span> Pulse sensor</div>
          <div class="value" style="font-size:17px">${camOK ? 'iPhone camera' : 'Not available'}</div>
          <div class="note">${camOK ? 'Fingertip on lens + flash' : 'This browser has no camera access'}</div>
        </div>
        <button class="tile" data-go="calibration" style="text-align:left;cursor:pointer;color:inherit">
          <div class="label"><span class="dot ${baseline ? 'ok' : 'warn'}"></span> Baseline</div>
          <div class="value">${baseline ? `${Format.bpm(baseline.restingBPM)}<small>bpm</small>` : '<span style="font-size:17px">Not set</span>'}</div>
          <div class="note">${baseline ? `Updated ${Format.relative(baseline.updatedAt)}` : 'Calibrate for best results ›'}</div>
        </button>
        <div class="tile">
          <div class="label">${icon('sound', 14)} Calm sound</div>
          <div class="value" style="font-size:17px">${esc(textureById(state.nextCalmTexture()).title)}</div>
          <div class="note">${s.letAppChooseCalmTexture ? 'Chosen from your history' : 'Your choice'}</div>
        </div>
        <div class="tile">
          <div class="label">${icon('pulse', 14)} Sensitivity</div>
          <div class="value" style="font-size:17px">${SENSITIVITY[s.sensitivity]?.title || 'Balanced'}</div>
          <div class="note">${s.useMotionSensor ? 'Motion-aware' : 'Motion sensor off'}</div>
        </div>
      </div>
    </section>

    ${last ? `
    <section class="card">
      <div class="card-head"><h2>Last session</h2><button class="btn ghost sm" data-go="progress">History</button></div>
      <div class="grid3">
        <div class="tile"><div class="label">When</div><div class="value" style="font-size:16px">${Format.relative(last.startedAt)}</div></div>
        <div class="tile"><div class="label">Length</div><div class="value" style="font-size:16px">${Format.minutes(duration(last))}</div></div>
        <div class="tile"><div class="label">Avg pulse</div><div class="value" style="font-size:16px">${averageBPM(last) !== null ? `${Format.bpm(averageBPM(last))} bpm` : '—'}</div></div>
      </div>
    </section>` : ''}

    <section class="card">
      <h2>How a session works</h2>
      <div class="stack small muted">
        <div class="row" style="align-items:flex-start">${icon('camera', 18)}<div>Lie or sit comfortably and rest a fingertip lightly over the rear camera. The flash lights it from behind.</div></div>
        <div class="row" style="align-items:flex-start">${icon('sound', 18)}<div>A peaceful soundscape plays. If your pulse stays above <em>your</em> usual range, calmer layers fade in gradually.</div></div>
        <div class="row" style="align-items:flex-start">${icon('lungs', 18)}<div>If it stays raised for a while, gentle breathing guidance is offered. It's always optional.</div></div>
        <div class="row" style="align-items:flex-start">${icon('refresh', 18)}<div>As you settle back toward your baseline, the original sound slowly returns.</div></div>
      </div>
    </section>
    <p class="footer-note">Use headphones (AirPods work great) for the best sound.<br>MINDSTRONG is a relaxation aid, not a medical device.</p>
  `;

  let useHR = camOK;
  const hrButtons = root.querySelectorAll('[data-hr]');
  const note = root.querySelector('[data-hr-note]');
  const syncHR = () => {
    hrButtons.forEach((b) => b.classList.toggle('on', (b.dataset.hr === '1') === useHR));
    note.textContent = useHR
      ? 'Rest your fingertip on the camera during the session. You can lift it any time and the sound simply holds.'
      : 'Sound plays without adaptation. Nothing is measured.';
  };
  hrButtons.forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.hr === '1' && !camOK) return;
    useHR = b.dataset.hr === '1';
    syncHR();
  }));
  syncHR();

  root.querySelector('[data-start]').addEventListener('click', () => startSession({ useHeartRate: useHR, returnTo: 'home' }));
  root.querySelectorAll('[data-go]').forEach((el) => el.addEventListener('click', () => navigate(el.dataset.go)));

  const orb = createOrb(root.querySelector('[data-orb]'));
  const engine = audioEngine();
  const meterTimer = setInterval(() => orb.update(engine.playing ? engine.meter : { rms: 0.05, calm: 0, breath: 0, motion: 0.35, gate: 1 }), 100);
  return () => { orb.stop(); clearInterval(meterTimer); };
}
