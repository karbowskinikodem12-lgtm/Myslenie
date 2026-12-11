import { icon, Format, ring, esc } from './components.js';
import { pulseWidgetHTML, updatePulseWidget } from './pulse-widget.js';
import { attachCamera, cameraVideo } from './camera-slot.js';
import { CalibrationRunner } from '../controllers.js';
import { QUALITY_TITLE, elevatedThreshold, CALIBRATION_CONFIG } from '../core/baseline.js';
import { SENSITIVITY } from '../core/models.js';
import { cameraSupported } from '../sensors/camera-pulse.js';

export function renderCalibration({ root, state }) {
  let runner = null;

  const renderIdle = () => {
    const b = state.baseline;
    const sens = SENSITIVITY[state.settings.sensitivity] || SENSITIVITY.balanced;
    root.innerHTML = `
      <div class="eyebrow">Calibration</div>
      <h1 class="screen-title">Your baseline</h1>
      <p class="screen-sub">MINDSTRONG uses no universal thresholds. It learns what resting looks like for <em>you</em>.</p>

      <section class="card glow">
        ${b ? `
          <div class="row between"><span class="badge green">${icon('check', 14)} Calibrated</span><span class="tiny faint">${b.calibrationCount} calibration${b.calibrationCount === 1 ? '' : 's'}</span></div>
          <div class="row" style="margin:14px 0 4px;align-items:flex-end;gap:8px"><div class="big-bpm">${Format.bpm(b.restingBPM)}<span class="unit">bpm resting</span></div></div>
          <div class="info-row"><span class="k">Natural variation</span><span class="v">±${b.variability.toFixed(1)} bpm</span></div>
          <div class="info-row"><span class="k">Calming starts above</span><span class="v">${Format.bpm(elevatedThreshold(b, sens))} bpm <span class="faint small">(sustained)</span></span></div>
          <div class="info-row"><span class="k">Last updated</span><span class="v">${Format.relative(b.updatedAt)}</span></div>
          ${b.history?.length ? `<div class="info-row"><span class="k">Last quality</span><span class="v">${QUALITY_TITLE[b.history[b.history.length - 1].quality]}</span></div>` : ''}
        ` : `
          <div class="row" style="gap:10px"><span class="badge amber">Not calibrated</span></div>
          <p class="muted" style="margin:12px 0 0">Until you calibrate, each session spends its first 90 seconds learning a temporary baseline. A calibration made while calm and still gives a more reliable reference.</p>
        `}
        <button class="btn primary block big" data-start style="margin-top:16px" ${cameraSupported() ? '' : 'disabled'}>${icon('target', 20)} ${b ? 'Recalibrate (3 min)' : 'Calibrate (3 min)'}</button>
      </section>

      <section class="card">
        <h2>How to calibrate</h2>
        <ol class="small muted" style="margin:0;padding-left:18px;line-height:1.7">
          <li>Sit or lie comfortably, somewhere quiet. Avoid caffeine or exercise just before.</li>
          <li>Rest your phone and hand so you can keep still, then cover the rear camera and flash with a fingertip.</li>
          <li>Breathe normally for 3 minutes. The first 30 seconds are ignored while you settle.</li>
          <li>Readings taken while moving are discarded. Glitches are filtered out with robust statistics.</li>
        </ol>
        <p class="small faint" style="margin:10px 0 0">Each new calibration is blended with your previous ones, so your baseline follows slow changes (fitness, season) without jumping. Long, calm sessions also refine it slightly.</p>
      </section>

      ${b?.history?.length ? `
      <section class="card">
        <h2>History</h2>
        ${[...b.history].reverse().slice(0, 10).map((h) => `
          <div class="info-row"><span class="k">${Format.date(h.date)} · ${Format.time(h.date)}</span>
          <span class="v">${Format.bpm(h.restingBPM)} bpm <span class="faint small">±${h.variability.toFixed(1)} · ${QUALITY_TITLE[h.quality]}</span></span></div>`).join('')}
      </section>` : ''}

      ${b ? `<button class="btn danger block" data-reset>${icon('trash', 18)} Reset baseline</button>` : ''}
    `;
    root.querySelector('[data-start]').addEventListener('click', start);
    root.querySelector('[data-reset]')?.addEventListener('click', () => {
      if (confirm('Reset your baseline? Sessions will learn a temporary one until you calibrate again.')) {
        state.resetBaseline();
        renderIdle();
      }
    });
  };

  const renderRunning = () => {
    root.innerHTML = `
      <div class="eyebrow">Calibration</div>
      <h1 class="screen-title">Breathe normally</h1>
      <p class="screen-sub" data-phase>Starting the camera…</p>
      <section class="card glow" style="text-align:center">
        <div data-ring></div>
        <div class="grid3" style="margin-top:6px;text-align:left">
          <div class="tile"><div class="label">Accepted</div><div class="value num" data-acc>0</div></div>
          <div class="tile"><div class="label">Moving</div><div class="value num" data-mov>0</div></div>
          <div class="tile"><div class="label">Needed</div><div class="value num">${CALIBRATION_CONFIG.minimumSamples}</div></div>
        </div>
      </section>
      <section class="card" data-widget>${pulseWidgetHTML({ compact: true })}</section>
      <button class="btn ghost block" data-cancel>Cancel</button>
    `;
    attachCamera(root.querySelector('[data-cam]'));
    root.querySelector('[data-cancel]').addEventListener('click', () => {
      runner?.cancel();
      runner = null;
      renderIdle();
    });
    updateRunning();
  };

  const updateRunning = () => {
    if (!runner) return;
    const ringEl = root.querySelector('[data-ring]');
    if (!ringEl) return;
    const remaining = runner.remaining;
    ringEl.innerHTML = ring(runner.progress, `
      <div style="font-size:38px;font-weight:750" class="num">${runner.phase === 'running' ? Format.clock(remaining) : '…'}</div>
      <div style="font-size:12px;color:var(--text-2)">${runner.phase === 'running' ? (runner.inWarmup ? 'settling in' : 'measuring') : 'starting'}</div>`);
    root.querySelector('[data-phase]').textContent = runner.phase !== 'running'
      ? 'Starting the camera…'
      : runner.inWarmup ? 'Settling in. The first 30 seconds are not used.' : 'Measuring your resting pulse. Keep still.';
    if (runner.calibrator) {
      root.querySelector('[data-acc]').textContent = runner.calibrator.acceptedValues.length;
      root.querySelector('[data-mov]').textContent = runner.calibrator.rejectedForMovement;
    }
    updatePulseWidget(root.querySelector('[data-widget]'), runner.sensorStatus || { status: 'noFinger', torch: 'requested' });
  };

  const renderResult = () => {
    const o = runner.outcome;
    if (o.ok) {
      const e = o.estimate;
      root.innerHTML = `
        <div class="eyebrow">Calibration complete</div>
        <h1 class="screen-title">${Format.bpm(e.restingBPM)} bpm</h1>
        <p class="screen-sub">Your resting pulse from this calibration.</p>
        <section class="card glow">
          <div class="info-row"><span class="k">Natural variation</span><span class="v">±${e.variability.toFixed(1)} bpm</span></div>
          <div class="info-row"><span class="k">Readings used</span><span class="v">${e.sampleCount}</span></div>
          <div class="info-row"><span class="k">Discarded (movement)</span><span class="v">${e.rejectedForMovement}</span></div>
          <div class="info-row"><span class="k">Discarded (outliers)</span><span class="v">${e.rejectedAsOutliers}</span></div>
          <div class="info-row"><span class="k">Quality</span><span class="v">${QUALITY_TITLE[e.quality]}</span></div>
          ${state.baseline && !state.baseline.isProvisional ? `<p class="small faint" style="margin:10px 0 0">Saving blends this with your current baseline (${Format.bpm(state.baseline.restingBPM)} bpm), weighted toward the new result.</p>` : ''}
        </section>
        <button class="btn primary block big" data-apply>${icon('check', 20)} Save as my baseline</button>
        <button class="btn ghost block" style="margin-top:10px" data-discard>Discard</button>`;
      root.querySelector('[data-apply]').addEventListener('click', () => { runner.apply(); runner = null; renderIdle(); });
      root.querySelector('[data-discard]').addEventListener('click', () => { runner = null; renderIdle(); });
    } else {
      root.innerHTML = `
        <div class="eyebrow">Calibration</div>
        <h1 class="screen-title">Not enough clean data</h1>
        <p class="screen-sub">${o.acceptedSamples} clean readings were collected. At least ${o.needed} are needed. Nothing was saved.</p>
        <section class="card">
          <div class="banner">${icon('info', 18)}<div>${o.rejectedForMovement > 0 ? `${o.rejectedForMovement} readings were discarded because the phone was moving. ` : ''}Make sure your fingertip covers the camera and flash the whole time, touch lightly, and keep your hand resting on something.</div></div>
        </section>
        <button class="btn primary block big" data-retry>${icon('refresh', 20)} Try again</button>
        <button class="btn ghost block" style="margin-top:10px" data-back>Back</button>`;
      root.querySelector('[data-retry]').addEventListener('click', start);
      root.querySelector('[data-back]').addEventListener('click', () => { runner = null; renderIdle(); });
    }
  };

  async function start() {
    runner = new CalibrationRunner({
      state,
      video: cameraVideo(),
      onUpdate: (r) => {
        if (r !== runner) return;
        if (r.phase === 'finished') renderResult();
        else if (r.phase === 'cancelled') {
          const err = r.error;
          runner = null;
          renderIdle();
          if (err) {
            root.querySelector('.card').insertAdjacentHTML('afterbegin', `<div class="banner red" style="margin-bottom:12px">${icon('warn', 18)}<div>${esc(err)}</div></div>`);
          }
        } else updateRunning();
      },
    });
    renderRunning();
    await runner?.start();
  }

  renderIdle();
  return () => { runner?.cancel(); runner = null; };
}
