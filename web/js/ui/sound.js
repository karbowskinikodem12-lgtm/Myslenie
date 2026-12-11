import { icon, createOrb, esc, rangeFill } from './components.js';
import { SOUND_MODES, CALM_TEXTURES, modeById, textureById } from '../core/catalog.js';
import { textureRanking, statsFor, hasLearnedAnything } from '../core/preferences.js';
import { audioEngine } from '../audio/engine.js';

export function renderSound({ root, state }) {
  const engine = audioEngine();
  let previewing = false;
  let previewCalm = 0;

  const render = () => {
    const s = state.settings;
    const ranking = textureRanking(state.preferences);
    const learned = hasLearnedAnything(state.preferences);
    root.innerHTML = `
      <div class="eyebrow">Adaptive sound</div>
      <h1 class="screen-title">Soundscape</h1>
      <p class="screen-sub">Everything is generated live on your phone, so it can change smoothly with your pulse.</p>

      <section class="card glow hero" style="padding-top:12px">
        <div class="orb-wrap" style="max-width:240px"><canvas data-orb></canvas></div>
        <button class="btn ${previewing ? 'secondary' : 'primary'} block" data-preview>${previewing ? `${icon('stop', 16)} Stop preview` : `${icon('play', 18)} Preview sound`}</button>
        <div style="margin-top:16px;text-align:left">
          <div class="row between small"><span class="muted">Preview calm level</span><span class="num" data-calm-label>${Math.round(previewCalm * 100)}%</span></div>
          <input type="range" min="0" max="100" value="${Math.round(previewCalm * 100)}" data-calm aria-label="Preview calm level">
          <p class="tiny faint" style="margin:2px 0 0">For listening only. In a session, your measured heart rate sets this level automatically.</p>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><h2>Ambient sound</h2><span class="tiny faint">plays near your baseline</span></div>
        ${SOUND_MODES.map((m) => `
          <button class="choice ${s.soundMode === m.id ? 'selected' : ''}" data-mode="${m.id}">
            <span class="ic">${icon(m.icon, 20)}</span>
            <span><div class="t">${esc(m.title)}</div><div class="s">${esc(m.subtitle)}</div></span>
            <span class="check"></span>
          </button>`).join('')}
      </section>

      <section class="card">
        <div class="card-head"><h2>Calming layer</h2><span class="tiny faint">fades in when pulse stays raised</span></div>
        <div class="info-row" style="padding-top:0">
          <span><div style="font-weight:600">Let MINDSTRONG choose</div><div class="small muted">Learns which sound helps you most</div></span>
          <label class="toggle"><input type="checkbox" data-auto ${s.letAppChooseCalmTexture ? 'checked' : ''}><span></span></label>
        </div>
        <div style="margin-top:10px">
        ${CALM_TEXTURES.map((t) => {
          const st = statsFor(state.preferences, t.id);
          const isNext = state.nextCalmTexture() === t.id;
          return `
          <button class="choice ${s.calmTexture === t.id && !s.letAppChooseCalmTexture ? 'selected' : ''} ${s.letAppChooseCalmTexture && isNext ? 'selected' : ''}" data-texture="${t.id}">
            <span class="ic">${icon(t.icon, 20)}</span>
            <span><div class="t">${esc(t.title)} ${s.letAppChooseCalmTexture && isNext ? '<span class="badge" style="margin-left:6px">next</span>' : ''}</div>
            <div class="s">${esc(t.subtitle)}</div>
            ${st.sessions ? `<div class="tiny faint" style="margin-top:2px">${st.sessions} session${st.sessions === 1 ? '' : 's'} · ${Math.round(st.helpedVotes)} helped</div>` : ''}</span>
            <span class="check"></span>
          </button>`;
        }).join('')}
        </div>
        ${s.letAppChooseCalmTexture ? `<p class="small faint" style="margin:6px 0 0">${learned
          ? `Learning from your ratings and how quickly your pulse settled. Current favourite: <b>${esc(textureById(ranking[0].texture).title)}</b>.`
          : 'Each calming sound is tried twice first, then MINDSTRONG favours the one that helps you most.'}</p>` : ''}
      </section>

      <section class="card">
        <h2>Volume</h2>
        <input type="range" min="0" max="100" value="${Math.round(s.volume * 100)}" data-volume aria-label="Volume">
      </section>
    `;

    const orb = createOrb(root.querySelector('[data-orb]'));
    const timer = setInterval(() => orb.update(previewing ? engine.meter : { rms: 0.04, calm: previewCalm, breath: 0, motion: 0.3, gate: 1 }), 100);
    cleanupOrb = () => { orb.stop(); clearInterval(timer); };

    root.querySelector('[data-preview]').addEventListener('click', async () => {
      if (previewing) {
        previewing = false;
        engine.stop();
      } else {
        previewing = true;
        await engine.start({
          mode: modeById(state.settings.soundMode).index,
          texture: textureById(state.nextCalmTexture()).index,
          volume: state.settings.volume,
        });
        engine.setCalm(previewCalm);
      }
      rerender();
    });
    const calm = root.querySelector('[data-calm]');
    rangeFill(calm);
    calm.addEventListener('input', () => {
      previewCalm = Number(calm.value) / 100;
      rangeFill(calm);
      root.querySelector('[data-calm-label]').textContent = `${calm.value}%`;
      if (previewing) engine.setCalm(previewCalm);
    });
    root.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
      state.updateSettings({ soundMode: b.dataset.mode });
      if (previewing) engine.setMode(modeById(b.dataset.mode).index);
      rerender();
    }));
    root.querySelectorAll('[data-texture]').forEach((b) => b.addEventListener('click', () => {
      state.updateSettings({ calmTexture: b.dataset.texture, letAppChooseCalmTexture: false });
      if (previewing) engine.setTexture(textureById(b.dataset.texture).index);
      rerender();
    }));
    root.querySelector('[data-auto]').addEventListener('change', (e) => {
      state.updateSettings({ letAppChooseCalmTexture: e.target.checked });
      if (previewing) engine.setTexture(textureById(state.nextCalmTexture()).index);
      rerender();
    });
    const vol = root.querySelector('[data-volume]');
    rangeFill(vol);
    vol.addEventListener('input', () => {
      rangeFill(vol);
      const v = Number(vol.value) / 100;
      engine.setVolume(v);
      state.updateSettings({ volume: v });
    });
  };

  let cleanupOrb = () => {};
  const rerender = () => {
    const y = window.scrollY;
    cleanupOrb();
    render();
    window.scrollTo(0, y);
  };
  render();
  return () => {
    cleanupOrb();
    if (previewing) engine.stop();
  };
}
