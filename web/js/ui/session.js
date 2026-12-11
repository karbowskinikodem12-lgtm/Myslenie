// Full-screen session: live pulse, adaptive state, orb visualisation, breathing guidance.
import { icon, Format, createOrb, esc } from './components.js';
import { pulseWidgetHTML, updatePulseWidget } from './pulse-widget.js';
import { attachCamera, cameraVideo, parkCamera } from './camera-slot.js';
import { SessionRunner } from '../controllers.js';
import { STATE_TEXT } from '../core/adaptive.js';
import { SOUND_MODES, BREATH_INSTRUCTION, textureById } from '../core/catalog.js';
import { audioEngine } from '../audio/engine.js';
import { sessionDetailHTML, bindRating } from './progress.js';

export function openSession({ state, useHeartRate = true, onClose }) {
  const root = document.getElementById('overlay-root');
  const el = document.createElement('div');
  el.className = 'overlay session';
  root.appendChild(el);

  el.innerHTML = `<div class="overlay-inner">
    <div class="row between">
      <button class="icon-btn" data-end aria-label="End session">${icon('close', 20)}</button>
      <div style="text-align:center">
        <div class="eyebrow" data-mode-label>Session</div>
        <div class="num" style="font-size:20px;font-weight:700" data-clock>0:00</div>
      </div>
      <div style="width:40px"></div>
    </div>

    <div class="orb-wrap" style="max-width:320px;margin-top:6px">
      <canvas data-orb></canvas>
      <div class="orb-center" data-orb-center></div>
    </div>

    <div style="text-align:center;margin-top:-6px">
      <h2 data-state-title style="font-size:22px;margin-bottom:4px">Starting…</h2>
      <p class="muted small" data-state-detail style="margin:0 auto;max-width:360px;min-height:38px"></p>
    </div>

    <div class="card" style="margin-top:14px">
      <div class="row between small"><span class="muted">Calming</span><span class="num faint" data-calm-label>0%</span></div>
      <div class="meter" style="margin-top:8px"><i data-calm style="width:0%"></i></div>
      <div class="row between tiny faint" style="margin-top:8px"><span data-texture-label></span><span data-baseline-label></span></div>
    </div>

    <div data-breath-slot></div>

    ${useHeartRate ? `<div class="card" data-widget>${pulseWidgetHTML({ compact: true })}</div>` : `
      <div class="banner blue">${icon('info', 18)}<div>Sound-only session: nothing is measured, so the soundscape does not adapt. Choose “With pulse” on Home to adapt to your heart rate.</div></div>`}

    <div data-error></div>

    <div class="card">
      <div class="row between" style="margin-bottom:10px"><h3 style="margin:0">Sound</h3>
        <button class="btn ghost sm" data-breath-manual>${icon('lungs', 16)} Breathe</button></div>
      <div class="segmented" data-modes>${SOUND_MODES.map((m) => `<button data-mode="${m.id}">${icon(m.icon, 16)}</button>`).join('')}</div>
    </div>

    <button class="btn ghost block" data-end2 style="margin-top:6px">End session</button>
  </div>`;

  const q = (s) => el.querySelector(s);
  const widget = q('[data-widget]');
  if (widget) attachCamera(widget.querySelector('[data-cam]'));
  const orb = createOrb(q('[data-orb]'));
  const meterTimer = setInterval(() => orb.update(audioEngine().meter), 60);
  let closed = false;
  let lastBreathRender = '';

  const runner = new SessionRunner({
    state,
    video: cameraVideo(),
    useHeartRate,
    onUpdate: (r) => update(r),
  });

  function update(r) {
    if (closed) return;
    if (r.phase === 'finished') { showSummary(r); return; }
    const out = r.output;
    const elapsed = r.elapsed;
    const planned = r.plannedSeconds || 0;
    q('[data-clock]').textContent = planned > 0 ? Format.clock(Math.max(0, planned - elapsed)) : Format.clock(elapsed);
    q('[data-mode-label]').textContent = planned > 0 ? 'Remaining' : 'Elapsed';

    if (r.phase === 'starting') {
      q('[data-state-title]').textContent = 'Starting…';
      q('[data-state-detail]').textContent = useHeartRate ? 'Starting sound and camera. Allow camera access if asked.' : 'Starting sound…';
    } else if (out) {
      const st = useHeartRate ? STATE_TEXT[out.state] : { title: 'Sound only', detail: 'Enjoy the soundscape. Nothing is being measured.' };
      q('[data-state-title]').textContent = st.title;
      q('[data-state-detail]').textContent = st.detail;
      q('[data-calm]').style.width = `${Math.round(out.calmLevel * 100)}%`;
      q('[data-calm-label]').textContent = `${Math.round(out.calmLevel * 100)}%`;
      q('[data-texture-label]').textContent = `Calming layer: ${textureById(r.texture).title}`;
      const b = out.baseline;
      q('[data-baseline-label]').textContent = b ? `Baseline ${Format.bpm(b.restingBPM)} bpm${b.isProvisional ? ' (this session)' : ''}` : (useHeartRate ? 'Learning baseline…' : '');
      const fresh = out.sampleAge !== null && out.sampleAge < 20;
      q('[data-orb-center]').innerHTML = useHeartRate
        ? `<div class="big-bpm" style="font-size:54px">${fresh ? Format.bpm(out.smoothedBPM) : '—'}</div>
           <div class="small muted">${fresh ? 'bpm · smoothed' : 'no fresh reading'}</div>`
        : '';
    }
    q('[data-modes]').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.mode === r.mode));
    if (widget) updatePulseWidget(widget, r.sensorStatus || { status: r.phase === 'starting' ? 'off' : 'noFinger', torch: 'requested' });
    if (r.error) q('[data-error]').innerHTML = `<div class="banner red" style="margin-bottom:14px">${icon('warn', 18)}<div>${esc(r.error)}</div></div>`;
    renderBreath(r);
  }

  function renderBreath(r) {
    const slot = q('[data-breath-slot]');
    if (r.breathing) {
      if (lastBreathRender !== 'active') {
        lastBreathRender = 'active';
        slot.innerHTML = `<div class="card glow breath-stage">
          <div class="breath-circle"><div class="ring" data-ring></div><div class="label" data-instr>Breathe in</div></div>
          <div class="small muted num" data-secs></div>
          <button class="btn ghost sm" data-breath-stop style="margin-top:10px">Stop guidance</button></div>`;
        slot.querySelector('[data-breath-stop]').onclick = () => runner.stopBreathing();
        const animate = () => {
          if (!runner.breathing || closed) return;
          const p = runner.breathing.phase;
          const ringEl = slot.querySelector('[data-ring]');
          if (ringEl) {
            ringEl.style.setProperty('--s', (0.55 + 0.45 * p.envelope).toFixed(3));
            slot.querySelector('[data-instr]').textContent = BREATH_INSTRUCTION[p.stage];
            slot.querySelector('[data-secs]').textContent = `${Math.ceil(p.secondsRemaining)} · breath ${p.cycle + 1}`;
          }
          requestAnimationFrame(animate);
        };
        animate();
      }
    } else if (r.output?.breathingSuggested) {
      if (lastBreathRender !== 'offer') {
        lastBreathRender = 'offer';
        slot.innerHTML = `<div class="card glow">
          <div class="row" style="align-items:flex-start">${icon('lungs', 22)}<div><h3>Try slow breathing?</h3>
          <p class="small muted" style="margin:0">Your pulse has stayed above your usual range for a while. A few slow breaths with a longer out-breath may help you settle. Entirely optional.</p></div></div>
          <div class="grid2" style="margin-top:12px"><button class="btn primary sm" data-accept>Start breathing</button><button class="btn ghost sm" data-dismiss>Not now</button></div></div>`;
        slot.querySelector('[data-accept]').onclick = () => runner.startBreathing();
        slot.querySelector('[data-dismiss]').onclick = () => runner.dismissBreathing();
      }
    } else if (lastBreathRender !== '') {
      lastBreathRender = '';
      slot.innerHTML = '';
    }
  }

  function showSummary(r) {
    clearInterval(meterTimer);
    orb.stop();
    parkCamera();
    const rec = r.record;
    if (!rec) {
      close();
      return;
    }
    el.innerHTML = `<div class="overlay-inner">
      ${sessionDetailHTML(rec, { title: 'Session complete' })}
      <button class="btn primary block big" data-done style="margin-top:10px">Done</button>
    </div>`;
    el.scrollTop = 0;
    bindRating(el, state, rec.id);
    el.querySelector('[data-delete]').addEventListener('click', () => {
      if (confirm('Delete this session?')) { state.deleteSession(rec.id); close(); }
    });
    el.querySelector('[data-done]').addEventListener('click', close);
  }

  function close() {
    if (closed) return;
    closed = true;
    document.removeEventListener('visibilitychange', onVisibility);
    clearInterval(meterTimer);
    orb.stop();
    parkCamera();
    el.remove();
    onClose?.();
  }

  const end = () => {
    if (runner.phase === 'running' && runner.elapsed >= 30) runner.finish(true);
    else { runner.finish(false); close(); }
  };
  q('[data-end]').addEventListener('click', end);
  q('[data-end2]').addEventListener('click', end);
  q('[data-breath-manual]').addEventListener('click', () => (runner.breathing ? runner.stopBreathing() : runner.startBreathing()));
  q('[data-modes]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]');
    if (b) {
      runner.setMode(b.dataset.mode);
      state.updateSettings({ soundMode: b.dataset.mode });
    }
  });

  // Locking the phone or leaving Safari stops the camera; say so instead of pretending.
  function onVisibility() {
    if (document.visibilityState === 'visible' && runner.phase === 'running' && useHeartRate) {
      const v = cameraVideo();
      if (v.srcObject && v.paused) v.play().catch(() => {});
    }
  }
  document.addEventListener('visibilitychange', onVisibility);

  runner.start();
  return { runner };
}
