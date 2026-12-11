import { icon } from './components.js';

const STEPS = [
  {
    icon: 'sparkles',
    eyebrow: 'Welcome',
    title: 'MINDSTRONG',
    body: 'Mental training and relaxation with a soundscape that responds to your body. When your heart rate stays above your personal resting range, the sound gently becomes calmer, and returns when you settle.',
  },
  {
    icon: 'camera',
    eyebrow: 'Your real pulse',
    title: 'Measured with your iPhone camera',
    body: 'Rest a fingertip over the rear camera and flash. Each heartbeat changes how much light passes through your finger, and MINDSTRONG reads that. It shows a number only when the signal is clean, and it never makes one up.',
    note: 'Websites cannot read AirPods or Apple Health heart rate. Apple keeps that for native apps. The camera is the honest way to measure your pulse here.',
  },
  {
    icon: 'info',
    eyebrow: 'Good to know',
    title: 'What heart rate can and cannot tell',
    body: 'Heart rate reflects physical arousal: movement, caffeine, posture, excitement and stress all affect it. It does not reveal your thoughts. MINDSTRONG is a relaxation aid, not a medical device.',
  },
  {
    icon: 'lock',
    eyebrow: 'Private by design',
    title: 'Everything stays on this phone',
    body: 'Camera frames are reduced to a few colour averages inside this page and never stored or uploaded. Your baseline and sessions are kept only in this browser. There is no account, no tracking and no server.',
  },
];

export function showOnboarding(done) {
  const root = document.getElementById('overlay-root');
  const el = document.createElement('div');
  el.className = 'overlay';
  root.appendChild(el);
  let step = 0;
  const render = () => {
    const s = STEPS[step];
    el.innerHTML = `<div class="overlay-inner" style="min-height:100%;display:flex;flex-direction:column">
      <div style="flex:1;display:flex;flex-direction:column;justify-content:center;text-align:center;padding:30px 6px">
        <div style="width:84px;height:84px;margin:0 auto 22px;border-radius:26px;display:grid;place-items:center;background:linear-gradient(135deg,rgba(47,123,255,.3),rgba(62,224,255,.12));border:1px solid var(--line-strong);color:var(--blue-2)">${icon(s.icon, 38)}</div>
        <div class="eyebrow">${s.eyebrow}</div>
        <h1 class="screen-title" style="margin:10px 0 14px">${s.title}</h1>
        <p class="muted" style="font-size:17px;line-height:1.5">${s.body}</p>
        ${s.note ? `<div class="banner blue" style="text-align:left;margin-top:12px">${icon('info', 18)}<div>${s.note}</div></div>` : ''}
      </div>
      <div class="steps">${STEPS.map((_, i) => `<i class="${i === step ? 'on' : ''}"></i>`).join('')}</div>
      <button class="btn primary big block" data-next>${step === STEPS.length - 1 ? 'Get started' : 'Continue'}</button>
      ${step > 0 ? '<button class="btn ghost block" style="margin-top:10px" data-back>Back</button>' : ''}
    </div>`;
    el.querySelector('[data-next]').onclick = () => {
      if (step < STEPS.length - 1) { step += 1; render(); } else { el.remove(); done(); }
    };
    const back = el.querySelector('[data-back]');
    if (back) back.onclick = () => { step -= 1; render(); };
  };
  render();
}
