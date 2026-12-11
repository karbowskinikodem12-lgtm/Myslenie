import { icon, Format, lineChart, esc } from './components.js';
import { pulseWidgetHTML, updatePulseWidget } from './pulse-widget.js';
import { attachCamera, cameraVideo } from './camera-slot.js';
import { CameraPulseSensor, cameraSupported } from '../sensors/camera-pulse.js';
import { cameraErrorText, screenAwake } from '../controllers.js';
import { averageBPM, minimumBPM } from '../core/sessions.js';
import { elevatedThreshold, recoveredThreshold } from '../core/baseline.js';
import { SENSITIVITY } from '../core/models.js';

export function renderHeart({ root, state, navigate }) {
  const baseline = state.baseline;
  const sens = SENSITIVITY[state.settings.sensitivity] || SENSITIVITY.balanced;
  const measured = state.sessions.filter((s) => s.heartRateSeries.length > 0);
  const trend = measured.slice(-20).map((s, i) => ({ t: i * 60, bpm: averageBPM(s) }));
  const lastWithHR = measured[measured.length - 1];

  root.innerHTML = `
    <div class="eyebrow">Heart rate</div>
    <h1 class="screen-title">Your pulse</h1>
    <p class="screen-sub">Measured live with your iPhone camera, only when the signal is clean.</p>

    <section class="card glow" data-widget>
      ${pulseWidgetHTML()}
      <button class="btn primary block" data-toggle style="margin-top:14px">${icon('camera', 18)} Start measuring</button>
      <div data-error></div>
    </section>

    <section class="card">
      <div class="card-head"><h2>Data sources</h2></div>
      <div class="info-row"><span class="k row" style="gap:8px"><span class="dot ${cameraSupported() ? 'ok' : 'bad'}"></span>iPhone camera (fingertip)</span><span class="v">${cameraSupported() ? 'Available' : 'Not available'}</span></div>
      <div class="info-row"><span class="k row" style="gap:8px"><span class="dot bad"></span>AirPods Pro 3 / Apple Health</span><span class="v faint">Not accessible on the web</span></div>
      <p class="small faint" style="margin:10px 0 0">Apple only lets native apps read heart rate from AirPods and Apple Health, not websites. The camera measures the same thing, your pulse, by the same optical principle. The native iOS version of MINDSTRONG in this project uses AirPods, but installing it needs a computer or a paid Apple developer account.</p>
    </section>

    <section class="card">
      <div class="card-head"><h2>Your personal range</h2><button class="btn ghost sm" data-go="calibration">${baseline ? 'Recalibrate' : 'Calibrate'}</button></div>
      ${baseline ? `
        <div class="grid3">
          <div class="tile"><div class="label">Resting</div><div class="value">${Format.bpm(baseline.restingBPM)}<small>bpm</small></div></div>
          <div class="tile"><div class="label">Calming from</div><div class="value">${Format.bpm(elevatedThreshold(baseline, sens))}<small>bpm</small></div></div>
          <div class="tile"><div class="label">Settled below</div><div class="value">${Format.bpm(recoveredThreshold(baseline, sens))}<small>bpm</small></div></div>
        </div>
        <p class="small faint" style="margin:10px 0 0">Based on your own calibration (±${baseline.variability.toFixed(1)} bpm natural variation) and the ${esc(sens.title.toLowerCase())} sensitivity. A change must last ${sens.sustainSeconds} s before the sound reacts.</p>
      ` : `<p class="muted small" style="margin:0">No baseline yet. Without one, each session first learns your heart rate for about 90 seconds. A 3-minute calibration gives a steadier reference.</p>`}
    </section>

    <section class="card">
      <div class="card-head"><h2>Average pulse per session</h2><span class="tiny faint">last ${trend.length}</span></div>
      ${trend.length >= 2 ? lineChart(trend, { baseline: baseline ? baseline.restingBPM : null, height: 130, timeAxis: false }) : '<div class="empty small">Sessions with pulse readings will appear here.</div>'}
      ${lastWithHR ? `<div class="info-row" style="margin-top:6px"><span class="k">Lowest in last session</span><span class="v">${Format.bpm(minimumBPM(lastWithHR))} bpm</span></div>` : ''}
    </section>

    <section class="card">
      <h2>Tips for a clean reading</h2>
      <ul class="small muted" style="margin:0;padding-left:18px;line-height:1.6">
        <li>Rest your hand and phone on something, like a table, your lap or your chest when lying down.</li>
        <li>Cover <b>both</b> the main camera and the flash with the pad of one fingertip.</li>
        <li>Touch lightly. Pressing hard blocks blood flow and the pulse disappears.</li>
        <li>Cold fingers give weak signals. Warm your hands first.</li>
        <li>The flash gets warm after a few minutes. Lift your finger whenever you like.</li>
      </ul>
    </section>
  `;

  const widget = root.querySelector('[data-widget]');
  const toggle = root.querySelector('[data-toggle]');
  const errorBox = root.querySelector('[data-error]');
  let sensor = null;
  updatePulseWidget(widget, { status: 'off' });

  const stop = () => {
    sensor?.stop();
    sensor = null;
    screenAwake.release();
    updatePulseWidget(widget, { status: 'off' });
    toggle.innerHTML = `${icon('camera', 18)} Start measuring`;
  };

  toggle.addEventListener('click', async () => {
    if (sensor) { stop(); return; }
    errorBox.innerHTML = '';
    attachCamera(widget.querySelector('[data-cam]'));
    sensor = new CameraPulseSensor({ onStatus: (s) => updatePulseWidget(widget, s) });
    toggle.disabled = true;
    try {
      await sensor.start(cameraVideo(), { useTorch: state.settings.useTorch });
      screenAwake.acquire();
      toggle.innerHTML = `${icon('stop', 16)} Stop`;
    } catch (e) {
      sensor = null;
      errorBox.innerHTML = `<div class="banner red" style="margin-top:12px">${icon('warn', 18)}<div>${esc(cameraErrorText(e))}</div></div>`;
    }
    toggle.disabled = false;
  });

  root.querySelectorAll('[data-go]').forEach((el) => el.addEventListener('click', () => navigate(el.dataset.go)));
  return stop;
}
