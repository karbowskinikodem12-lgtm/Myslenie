// Shared live-pulse widget: camera preview, status, signal quality and live waveform.
// Used on the Heart Rate screen, during calibration and during sessions.
import { icon, drawWave, Format } from './components.js';
import { PPG_STATUS_TEXT } from '../sensors/ppg-dsp.js';

export function pulseWidgetHTML({ compact = false } = {}) {
  return `
  <div class="pulse-widget">
    <div class="row">
      <div class="cam ${compact ? 'small' : ''}" data-cam></div>
      <div style="flex:1;min-width:0">
        <div class="row" style="gap:8px"><span class="dot" data-dot></span><span class="small muted" data-status>Camera off</span></div>
        <div class="big-bpm" data-bpm style="${compact ? 'font-size:40px' : ''}">—<span class="unit">bpm</span></div>
      </div>
    </div>
    <canvas class="wave" data-wave style="margin-top:10px;${compact ? 'height:44px' : ''}"></canvas>
    <div class="row between tiny faint" style="margin-top:6px">
      <span data-qlabel>Signal quality</span>
      <span data-torch></span>
    </div>
    <div class="quality" style="margin-top:6px"><i data-quality style="width:0%"></i></div>
    <div class="small" data-hint style="margin-top:10px;color:var(--text-2)"></div>
  </div>`;
}

/**
 * Updates the widget from a camera-sensor status. Only a reading that passed every
 * quality gate is shown as a number; otherwise the display shows "—".
 */
export function updatePulseWidget(root, status) {
  if (!root) return;
  const q = (sel) => root.querySelector(sel);
  const s = status || { status: 'off' };
  const good = s.status === 'good' && s.bpm !== null;
  const dot = q('[data-dot]');
  dot.className = `dot ${good ? 'live' : s.status === 'off' ? '' : s.status === 'error' ? 'bad' : 'warn'}`;
  let text = s.status === 'off' ? 'Camera off' : s.status === 'error' ? s.error : PPG_STATUS_TEXT[s.status] || '';
  if (s.status === 'settling' && s.progress > 0) text = `Measuring… ${Math.round(s.progress * 100)}%`;
  if (s.status === 'searching') text = PPG_STATUS_TEXT.searching;
  q('[data-status]').textContent = text;
  q('[data-bpm]').innerHTML = `${good ? Format.bpm(s.bpm) : '—'}<span class="unit">bpm</span>`;
  q('[data-quality]').style.width = `${Math.round((s.status === 'noFinger' ? 0 : s.quality || 0) * 100)}%`;
  const cam = q('[data-cam]');
  cam.classList.toggle('finger', s.status !== 'noFinger' && s.status !== 'off' && s.status !== 'error');
  const torch = q('[data-torch]');
  if (s.status === 'off' || s.status === 'error') torch.innerHTML = '';
  else if (s.torch === 'requested') torch.innerHTML = `${icon('flash', 12)} Flash on`;
  else if (s.torch === 'unavailable') torch.innerHTML = `${icon('flash', 12)} Flash unavailable`;
  else torch.innerHTML = '';
  drawWave(q('[data-wave]'), s.waveform, { good });
  q('[data-hint]').textContent = hintFor(s);
}

function hintFor(s) {
  switch (s.status) {
    case 'off':
      return '';
    case 'noFinger':
      return s.torch === 'unavailable'
        ? 'Rest a fingertip gently over the main rear camera. Without the flash, you need bright light around your finger.'
        : 'Rest a fingertip gently over the main rear camera lens and the flash next to it.';
    case 'settling':
      return 'Keep still and relaxed. The first reading takes about 10 seconds.';
    case 'artifact':
      return 'Your finger moved. Rest your hand on something and keep your fingertip still.';
    case 'searching':
      if (s.torch === 'unavailable' && (s.brightness || 0) < 110) return 'The image is too dark. Move to a brighter spot or near a lamp.';
      return 'Press more lightly: pressing hard squeezes blood out of the fingertip. Warm hands work best.';
    case 'good':
      return 'Real reading from your fingertip. Keep resting it there.';
    default:
      return '';
  }
}
