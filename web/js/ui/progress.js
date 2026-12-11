import { icon, Format, barChart, lineChart, openSheet, esc } from './components.js';
import {
  progressSummary, duration, averageBPM, minimumBPM, maximumBPM, settleDelta, RATINGS,
} from '../core/sessions.js';
import { modeById, textureById } from '../core/catalog.js';

export function renderProgress({ root, state }) {
  const render = () => {
    const sum = progressSummary(state.sessions, Date.now() / 1000);
    const sessions = [...state.sessions].reverse();
    root.innerHTML = `
      <div class="eyebrow">Progress</div>
      <h1 class="screen-title">Your practice</h1>
      <p class="screen-sub">${esc(sum.insight)}</p>

      <section class="grid3" style="margin-bottom:14px">
        <div class="tile card" style="margin:0"><div class="label">Sessions</div><div class="value">${sum.totalSessions}</div></div>
        <div class="tile card" style="margin:0"><div class="label">Minutes</div><div class="value">${Math.round(sum.totalMinutes)}</div></div>
        <div class="tile card" style="margin:0"><div class="label">Streak</div><div class="value">${sum.currentStreakDays}<small>d</small></div></div>
      </section>

      <section class="card">
        <div class="card-head"><h2>Last 7 days</h2><span class="tiny faint">minutes</span></div>
        ${barChart(sum.lastSevenDays)}
      </section>

      <section class="card">
        <h2>Settling trend</h2>
        <div class="grid2">
          <div class="tile"><div class="label">Pulse change, recent</div><div class="value">${Format.delta(sum.recentSettleDelta)}<small>bpm</small></div><div class="note">start → end, last 5</div></div>
          <div class="tile"><div class="label">Time to settle, recent</div><div class="value">${sum.recentRecoverySeconds !== null ? `${Math.round(sum.recentRecoverySeconds)}<small>s</small>` : '—'}</div><div class="note">${sum.earlierRecoverySeconds !== null ? `earlier: ${Math.round(sum.earlierRecoverySeconds)} s` : 'after calming starts'}</div></div>
        </div>
        <p class="tiny faint" style="margin:10px 0 0">Only sessions of 5 minutes or longer, with pulse readings for at least half the time, count toward these numbers.</p>
      </section>

      <section class="card">
        <div class="card-head"><h2>Sessions</h2></div>
        ${sessions.length ? sessions.slice(0, 60).map((s) => `
          <button class="list-item" data-id="${esc(s.id)}">
            <span class="ic" style="width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:rgba(77,163,255,.1);color:var(--blue-2)">${icon(modeById(s.soundMode).icon, 18)}</span>
            <span class="grow"><div style="font-weight:600">${Format.date(s.startedAt)} · ${Format.time(s.startedAt)}</div>
            <div class="small muted">${Format.minutes(duration(s))} · ${averageBPM(s) !== null ? `avg ${Format.bpm(averageBPM(s))} bpm` : 'sound only / no pulse'}${s.rating ? ` · ${RATINGS[s.rating].title}` : ''}</div></span>
            <span class="chev">${icon('chev', 18)}</span>
          </button>`).join('') : '<div class="empty">No sessions yet. Start one from Home.</div>'}
      </section>
    `;
    root.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => showDetail(b.dataset.id)));
  };

  const showDetail = (id) => {
    const s = state.sessions.find((x) => x.id === id);
    if (!s) return;
    const sheet = openSheet(sessionDetailHTML(s), { onClose: render });
    bindRating(sheet.el, state, s.id);
    sheet.el.querySelector('[data-delete]').addEventListener('click', () => {
      if (confirm('Delete this session?')) {
        state.deleteSession(s.id);
        sheet.close();
      }
    });
  };

  render();
  return () => {};
}

export function sessionDetailHTML(s, { title = 'Session' } = {}) {
  const sd = settleDelta(s);
  return `
    <div class="eyebrow">${Format.date(s.startedAt)} · ${Format.time(s.startedAt)}</div>
    <h1 class="screen-title" style="font-size:26px">${esc(title)}</h1>
    <p class="muted small" style="margin-top:0">${esc(modeById(s.soundMode).title)} with ${esc(textureById(s.calmTexture).title)}</p>
    <section class="card">
      ${lineChart(s.heartRateSeries, { baseline: s.baselineBPM })}
      ${s.baselineWasProvisional && s.baselineBPM ? '<p class="tiny faint" style="margin:6px 0 0">Baseline was estimated during this session (not calibrated).</p>' : ''}
    </section>
    <section class="grid3" style="margin-bottom:14px">
      <div class="tile"><div class="label">Length</div><div class="value" style="font-size:18px">${Format.minutes(duration(s))}</div></div>
      <div class="tile"><div class="label">Average</div><div class="value" style="font-size:18px">${Format.bpm(averageBPM(s))}<small>bpm</small></div></div>
      <div class="tile"><div class="label">Range</div><div class="value" style="font-size:18px">${s.heartRateSeries.length ? `${Format.bpm(minimumBPM(s))}–${Format.bpm(maximumBPM(s))}` : '—'}</div></div>
    </section>
    <section class="card">
      <div class="info-row"><span class="k">Pulse readings available</span><span class="v">${Math.round(s.signalCoverage * 100)}% of the time</span></div>
      <div class="info-row"><span class="k">Start → end change</span><span class="v">${sd !== null ? `${Format.delta(sd)} bpm` : '<span class="faint">needs 5 min + readings</span>'}</span></div>
      <div class="info-row"><span class="k">Calming episodes</span><span class="v">${s.calmEpisodes}</span></div>
      <div class="info-row"><span class="k">Time above your range</span><span class="v">${s.secondsElevated < 1 ? 'None' : Format.minutes(s.secondsElevated)}</span></div>
      <div class="info-row"><span class="k">Breathing guidance</span><span class="v">${s.breathingSeconds > 0 ? Format.minutes(s.breathingSeconds) : '—'}</span></div>
      <div class="info-row"><span class="k">Movement</span><span class="v">${s.secondsMoving < 1 ? 'None' : Format.minutes(s.secondsMoving)}</span></div>
    </section>
    <section class="card">
      <h2>Did it help?</h2>
      <p class="small muted" style="margin-top:0">Your answer teaches MINDSTRONG which calming sound suits you.</p>
      <div class="grid3" data-rating>
        ${['helped', 'neutral', 'notHelpful'].map((r) => `
          <button class="btn ${s.rating === r ? 'secondary' : 'ghost'} sm" data-rate="${r}" style="flex-direction:column;gap:4px;padding:12px 6px">
            ${icon(r === 'helped' ? 'thumbUp' : r === 'neutral' ? 'minus' : 'thumbDown', 20)}<span>${RATINGS[r].title}</span></button>`).join('')}
      </div>
    </section>
    <button class="btn danger block" data-delete>${icon('trash', 18)} Delete session</button>`;
}

export function bindRating(el, state, id) {
  el.querySelectorAll('[data-rate]').forEach((b) => b.addEventListener('click', () => {
    state.rate(id, b.dataset.rate);
    el.querySelectorAll('[data-rate]').forEach((x) => {
      x.classList.toggle('secondary', x === b);
      x.classList.toggle('ghost', x !== b);
    });
  }));
}
