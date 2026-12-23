// Optional sample season (Settings › "Wczytaj dane przykładowe"). Deterministic, generated
// relative to today's date so that the dashboard always has past and upcoming items.
import { createEmptyState } from './schema.js';
import { addDays, startOfWeek, today, addMonths } from '../lib/dates.js';
import { parseSwimTime } from '../lib/time.js';

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

let n = 0;
const id = (p) => `${p}_demo${(++n).toString(36)}`;

const SWIM_TEMPLATES = [
  {
    title: 'Tlen + technika motylka',
    strokes: ['fly', 'free'],
    blocks: [
      ['warmup', [[1, 400, 'free', '', '', 'luźno'], [4, 50, 'drill', '1:00', '', 'ćwiczenia motylka']]],
      ['main', [[8, 200, 'free', '3:00', '', 'tlen A2'], [6, 100, 'fly', '1:50', '', 'technika, równy rytm']]],
      ['technique', [[8, 25, 'fly', '', '20 s', 'kopnięcia pod wodą']]],
      ['cooldown', [[1, 300, 'choice', '', '', '']]],
    ],
  },
  {
    title: 'Próg mleczanowy',
    strokes: ['fly', 'im'],
    blocks: [
      ['warmup', [[1, 600, 'free', '', '', ''], [4, 100, 'im', '1:45', '', '']]],
      ['main', [[5, 200, 'fly', '3:10', '', 'tempo 200 + 6 s'], [4, 100, 'im', '1:40', '', 'mocno']]],
      ['cooldown', [[1, 400, 'back', '', '', 'luźno']]],
    ],
  },
  {
    title: 'Szybkość i starty',
    strokes: ['fly', 'free'],
    blocks: [
      ['warmup', [[1, 800, 'free', '', '', '']]],
      ['sprint', [[3, 4, 25, 'fly', '1:00', '', 'max ze startu']]],
      ['main', [[6, 50, 'fly', '2:00', '', 'tempo wyścigowe'], [8, 100, 'free', '1:30', '', 'aerobowo']]],
      ['cooldown', [[1, 400, 'choice', '', '', '']]],
    ],
  },
  {
    title: 'Długa jednostka aerobowa',
    strokes: ['free', 'back'],
    blocks: [
      ['warmup', [[1, 800, 'free', '', '', '']]],
      ['main', [[3, 800, 'free', '11:00', '', 'równo'], [8, 100, 'back', '1:45', '', '']]],
      ['technique', [[8, 50, 'kick', '1:10', '', 'nogi z deską']]],
      ['cooldown', [[1, 400, 'choice', '', '', '']]],
    ],
  },
];

function buildBlocks(tpl) {
  return tpl.blocks.map(([type, sets]) => ({
    id: id('blk'),
    type,
    name: '',
    sets: sets.map((s) => {
      // [rounds?, reps, distance, stroke, interval, rest, notes]
      const [rounds, reps, distance, stroke, interval, rest, notes] = s.length === 7 ? s : [1, ...s];
      return { id: id('set'), rounds: rounds > 1 ? String(rounds) : '', reps: String(reps), distance: String(distance), stroke, interval, rest, notes };
    }),
  }));
}

const blocksTotal = (b) => b.reduce((s, x) => s + x.sets.reduce((a, y) => a + (Number(y.rounds) || 1) * Number(y.reps) * Number(y.distance), 0), 0);

export function createDemoState() {
  n = 0;
  const r = rng(20261221);
  const base = createEmptyState();
  const t0 = today();
  const now = new Date();
  const startYear = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
  const seasonStart = `${startYear}-09-01`;
  const prevSeason = { id: 'season_prev', name: `Sezon ${startYear - 1}/${String(startYear).slice(2)}`, startDate: `${startYear - 1}-09-01`, endDate: `${startYear}-08-31`, status: 'completed', notes: 'Pierwszy sezon w grupie wyczynowej. Duży postęp na 200 m mot.' };
  const season = { ...base.seasons[0], id: 'season_cur' };

  const profile = {
    ...base.profile,
    firstName: 'Alex',
    lastName: 'Nowak',
    birthDate: `${startYear - 16}-03-14`,
    club: 'KS Delfin Warszawa',
    coach: 'Marek Wiśniewski',
    mainEventId: '200fly',
    mainPool: 50,
    mainStroke: 'fly',
    currentSeasonId: season.id,
  };

  // ---------------------------------------------------------------- trainings
  const trainings = [];
  const end = addDays(t0, 45);
  const weekly = [
    // [dow 0=Mon, time, kind, extra]
    [0, '17:00', 'swim', 0],
    [1, '06:30', 'swim', 1],
    [1, '16:00', 'dry', 'strength'],
    [2, '17:00', 'swim', 2],
    [3, '06:30', 'swim', 3],
    [3, '16:30', 'dry', 'stability'],
    [4, '17:00', 'swim', 1],
    [5, '08:00', 'swim', 3],
  ];
  const reasons = ['illness', 'illness', 'school', 'family', 'injury', 'other'];
  let wk = startOfWeek(seasonStart);
  let weekIdx = 0;
  while (wk <= end) {
    for (const [dow, time, kind, extra] of weekly) {
      const date = addDays(wk, dow);
      if (date < seasonStart || date > end) continue;
      const past = date < t0;
      const tpl = kind === 'swim' ? SWIM_TEMPLATES[(extra + weekIdx) % SWIM_TEMPLATES.length] : null;
      const blocks = tpl ? buildBlocks(tpl) : undefined;
      const planned = blocks ? blocksTotal(blocks) : 0;
      let status = 'planned';
      let missedReason = '';
      if (past) {
        const x = r();
        status = x < 0.075 ? 'missed' : x < 0.1 ? 'cancelled' : x < 0.11 ? 'postponed' : 'done';
        if (status === 'missed') missedReason = reasons[Math.floor(r() * reasons.length)];
        // leave the last two past sessions without a status, to show the "fill in" flow
        if (addDays(date, 3) >= t0 && status === 'done' && r() < 0.5) status = 'planned';
      }
      const done = status === 'done';
      const t = {
        id: id('tra'),
        kind,
        title: tpl?.title ?? (extra === 'strength' ? 'Siła ogólna' : 'Stabilizacja i core'),
        date,
        time,
        durationMin: kind === 'swim' ? (time === '08:00' ? 120 : 105) : 60,
        status,
        missedReason,
        statusNote: status === 'cancelled' ? 'Basen zamknięty – zawody miejskie' : '',
        calories: done ? (kind === 'swim' ? 650 + Math.round(r() * 250) : 320 + Math.round(r() * 120)) : null,
        hrAvg: done && r() > 0.4 ? 128 + Math.round(r() * 22) : null,
        hrMax: null,
        mood: done ? 3 + Math.round(r() * 2) : null,
        fatigue: done ? 4 + Math.round(r() * 4) : null,
        quality: done ? 3 + Math.round(r() * 2) : null,
        notes: done && r() > 0.8 ? 'Dobre czucie wody, równe tempo na seriach.' : '',
        techniqueNotes: done && kind === 'swim' && r() > 0.82 ? 'Pilnować wysokiego łokcia i oddechu co 2 cykle na motylku.' : '',
      };
      if (t.hrAvg) t.hrMax = t.hrAvg + 30 + Math.round(r() * 15);
      if (kind === 'swim') t.swim = { pool: time === '08:00' ? 'Pływalnia OSiR Wola' : 'AWF Warszawa', poolLength: time === '08:00' ? 25 : 50, plannedDistance: planned, actualDistance: done ? planned - (r() > 0.7 ? 200 : 0) : null, strokes: tpl.strokes, blocks };
      if (kind === 'dry')
        t.dry = {
          category: extra,
          place: 'Siłownia klubowa',
          exercises:
            extra === 'strength'
              ? [
                  { id: id('ex'), name: 'Przysiad ze sztangą', sets: '4', reps: '6', load: '60', time: '', notes: '' },
                  { id: id('ex'), name: 'Podciąganie nachwytem', sets: '4', reps: '8', load: '', time: '', notes: 'pełny zakres' },
                  { id: id('ex'), name: 'Wyciskanie hantli', sets: '3', reps: '10', load: '18', time: '', notes: '' },
                  { id: id('ex'), name: 'Wskoki na skrzynię', sets: '4', reps: '5', load: '', time: '', notes: 'eksplozywnie' },
                ]
              : [
                  { id: id('ex'), name: 'Deska przodem', sets: '3', reps: '', load: '', time: '60 s', notes: '' },
                  { id: id('ex'), name: 'Dead bug', sets: '3', reps: '12', load: '', time: '', notes: '' },
                  { id: id('ex'), name: 'Pallof press', sets: '3', reps: '10', load: '8', time: '', notes: 'guma' },
                  { id: id('ex'), name: 'Mobilność barków z kijem', sets: '2', reps: '15', load: '', time: '', notes: '' },
                ],
        };
      trainings.push(t);
      if (status === 'postponed') {
        t.postponedTo = addDays(date, 1);
        t.postponedTime = '18:00';
        trainings.push({ ...t, id: id('tra'), date: t.postponedTo, time: '18:00', status: t.postponedTo < t0 ? 'done' : 'planned', postponedFrom: t.id, postponedTo: '', postponedTime: '', swim: t.swim ? { ...t.swim, actualDistance: t.postponedTo < t0 ? planned : null } : undefined });
      }
    }
    // recovery every other Wednesday + monthly massage
    const wed = addDays(wk, 2);
    if (weekIdx % 2 === 0 && wed >= seasonStart && wed <= end) {
      trainings.push({ id: id('tra'), kind: 'recovery', title: 'Fizjoterapia – barki', date: wed, time: '19:30', durationMin: 45, status: wed < t0 ? 'done' : 'planned', recovery: { category: 'physio', place: 'FizjoSport, ul. Wawelska' }, notes: wed < t0 ? 'Rozluźnienie obręczy barkowej, zalecenia: rotacje z gumą.' : '' });
    }
    const sun = addDays(wk, 6);
    if (weekIdx % 4 === 1 && sun >= seasonStart && sun <= end) {
      trainings.push({ id: id('tra'), kind: 'recovery', title: 'Masaż sportowy', date: sun, time: '11:00', durationMin: 60, status: sun < t0 ? 'done' : 'planned', recovery: { category: 'massage', place: 'Gabinet Relaks' } });
    }
    if (weekIdx % 3 === 2 && sun >= seasonStart && sun <= end) {
      trainings.push({ id: id('tra'), kind: 'recovery', title: 'Rozciąganie i rolowanie', date: sun, time: '18:00', durationMin: 40, status: sun < t0 ? 'done' : 'planned', recovery: { category: 'stretching', place: 'Dom' } });
    }
    wk = addDays(wk, 7);
    weekIdx++;
  }
  // Make sure every status appears: two club cancellations and two sessions awaiting a status.
  const pastSwims = trainings.filter((t) => t.kind === 'swim' && t.status === 'done' && t.date < t0 && !t.postponedFrom);
  [pastSwims[9], pastSwims[40]].filter(Boolean).forEach((t) => {
    Object.assign(t, { status: 'cancelled', statusNote: 'Basen zamknięty – awaria filtracji', calories: null, hrAvg: null, hrMax: null, mood: null, fatigue: null, quality: null, notes: '', techniqueNotes: '' });
    t.swim.actualDistance = null;
  });
  pastSwims.slice(-2).forEach((t) => {
    Object.assign(t, { status: 'planned', calories: null, hrAvg: null, hrMax: null, mood: null, fatigue: null, quality: null, notes: '', techniqueNotes: '' });
    t.swim.actualDistance = null;
  });
  const milestone = trainings.find((t) => t.kind === 'swim' && t.status === 'done' && t.title === 'Długa jednostka aerobowa');
  if (milestone) {
    milestone.milestone = true;
    milestone.milestoneTitle = 'Pierwsza jednostka 6 km bez przerw';
  }
  trainings.push({ id: id('tra'), kind: 'recovery', title: 'Wizyta kontrolna – ortopeda', date: addDays(seasonStart, 20), time: '15:00', durationMin: 30, status: 'done', recovery: { category: 'checkup', place: 'Carolina Medical Center' }, notes: 'Bark bez zmian przeciążeniowych. Zgoda na pełne obciążenia.', milestone: true, milestoneTitle: 'Powrót do pełnych obciążeń po przeciążeniu barku' });

  // ---------------------------------------------------------------- competitions & results
  const c = (o) => ({ id: id('cmp'), city: '', venue: '', endDate: '', startTime: '', notes: '', ...o });
  const y = startYear;
  const competitions = [
    c({ name: 'Mistrzostwa Polski Juniorów (lato)', city: 'Szczecin', venue: 'Floating Arena', startDate: `${y}-06-25`, endDate: `${y}-06-28`, poolLength: 50, priority: 'main' }),
    c({ name: 'Grand Prix Polski – runda I', city: 'Lublin', venue: 'Aqua Lublin', startDate: `${y - 1}-11-15`, endDate: `${y - 1}-11-16`, poolLength: 50, priority: 'normal' }),
    c({ name: 'Wiosenne Mistrzostwa Okręgu', city: 'Warszawa', venue: 'AWF Warszawa', startDate: `${y}-03-21`, endDate: `${y}-03-22`, poolLength: 50, priority: 'important' }),
    c({ name: 'Mityng Jesienny', city: 'Łódź', venue: 'Aquapark Fala', startDate: `${y}-10-18`, poolLength: 25, priority: 'normal' }),
    c({ name: 'Mistrzostwa Okręgu 25 m', city: 'Warszawa', venue: 'Pływalnia Polna', startDate: `${y}-11-22`, endDate: `${y}-11-23`, poolLength: 25, priority: 'normal' }),
    c({ name: 'Mistrzostwa Polski Juniorów 25 m', city: 'Olsztyn', venue: 'Aquasfera', startDate: `${y}-12-04`, endDate: `${y}-12-07`, poolLength: 25, priority: 'important', notes: 'Cel: finał A na 200 m mot.' }),
    c({ name: 'Puchar Polski – runda II', city: 'Gorzów Wielkopolski', venue: 'Słowianka', startDate: addMonths(t0, 1).slice(0, 8) + '17', endDate: addMonths(t0, 1).slice(0, 8) + '18', poolLength: 50, priority: 'normal', startTime: '09:30' }),
    c({ name: 'Zimowe Mistrzostwa Polski Juniorów', city: 'Ostrowiec Świętokrzyski', venue: 'Pływalnia Rawszczyzna', startDate: `${y + 1}-03-12`, endDate: `${y + 1}-03-15`, poolLength: 50, priority: 'main', startTime: '09:00', notes: 'Najważniejsze zawody sezonu. Minimum na Mistrzostwa Europy Juniorów: 2:03.80.' }),
  ].filter((x) => x.startDate <= `${y + 1}-08-31`);
  const byName = (s) => competitions.find((x) => x.name.startsWith(s));
  const results = [];
  const res = (comp, eventId, time, o = {}) => {
    results.push({ id: id('res'), competitionId: comp.id, competitionName: '', eventId, pool: comp.poolLength, date: o.date ?? comp.startDate, startTime: o.startTime ?? '', round: o.round ?? 'heat', timeMs: time ? parseSwimTime(time) : null, place: o.place ?? null, reaction: o.reaction ?? '', dq: false, countsForPB: true, notes: o.notes ?? '' });
  };
  const gp = byName('Grand Prix');
  res(gp, '200fly', '2:12.40', { round: 'timed', place: 14 });
  res(gp, '100fly', '1:00.85', { round: 'timed', place: 18, date: addDays(gp.startDate, 1) });
  res(gp, '200im', '2:16.90', { round: 'timed', place: 21, date: addDays(gp.startDate, 1) });
  const wo = byName('Wiosenne');
  res(wo, '200fly', '2:10.85', { round: 'final', place: 2 });
  res(wo, '100fly', '59.92', { round: 'final', place: 3, date: addDays(wo.startDate, 1) });
  res(wo, '200free', '1:58.40', { round: 'timed', place: 6 });
  res(wo, '400im', '4:48.20', { round: 'timed', place: 4, date: addDays(wo.startDate, 1) });
  const mpl = byName('Mistrzostwa Polski Juniorów (lato)');
  res(mpl, '200fly', '2:10.10', { round: 'heat', place: 7, startTime: '09:42' });
  res(mpl, '200fly', '2:09.30', { round: 'final', place: 5, startTime: '17:31', notes: 'Finał A! Druga 100 za wolno (1:02.4 / 1:06.9).' });
  res(mpl, '100fly', '59.40', { round: 'heat', place: 9, date: addDays(mpl.startDate, 2), startTime: '10:05' });
  res(mpl, '200im', '2:15.70', { round: 'heat', place: 15, date: addDays(mpl.startDate, 3) });
  const mj = byName('Mityng Jesienny');
  if (mj) {
    res(mj, '200fly', '2:07.80', { round: 'timed', place: 1 });
    res(mj, '100fly', '58.12', { round: 'timed', place: 1 });
    res(mj, '50fly', '26.40', { round: 'timed', place: 2 });
  }
  const mo = byName('Mistrzostwa Okręgu 25');
  if (mo) {
    res(mo, '200fly', '2:06.92', { round: 'final', place: 1 });
    res(mo, '100fly', '58.30', { round: 'final', place: 1, date: addDays(mo.startDate, 1) });
    res(mo, '200im', '2:13.15', { round: 'final', place: 2, date: addDays(mo.startDate, 1) });
  }
  const mpj = byName('Mistrzostwa Polski Juniorów 25');
  if (mpj && mpj.startDate < t0) {
    res(mpj, '200fly', '2:06.40', { round: 'heat', place: 6, date: addDays(mpj.startDate, 1), startTime: '10:12' });
    res(mpj, '200fly', '2:05.61', { round: 'final', place: 4, date: addDays(mpj.startDate, 1), startTime: '18:05', notes: 'Rekord życiowy, 0,4 s do podium.' });
    res(mpj, '100fly', '57.84', { round: 'heat', place: 8, date: addDays(mpj.startDate, 2), startTime: '09:58' });
    res(mpj, '100fly', '57.90', { round: 'final', place: 8, date: addDays(mpj.startDate, 2), startTime: '17:44' });
    res(mpj, '400im', '4:39.50', { round: 'heat', place: 12, date: addDays(mpj.startDate, 3) });
  }
  const pp = byName('Puchar Polski');
  if (pp && pp.startDate > t0) {
    res(pp, '200fly', '', { startTime: '10:24' });
    res(pp, '100fly', '', { startTime: '10:52', date: addDays(pp.startDate, 1) });
  }
  const zmp = byName('Zimowe');
  if (zmp) {
    res(zmp, '200fly', '', { startTime: '10:18', date: addDays(zmp.startDate, 1) });
    res(zmp, '100fly', '', { startTime: '09:47', date: addDays(zmp.startDate, 2) });
    res(zmp, '200im', '', { startTime: '11:05', date: addDays(zmp.startDate, 3) });
  }
  results.push({ id: id('res'), competitionId: '', competitionName: 'Sprawdzian klubowy', eventId: '200fly', pool: 50, date: addDays(t0, -12), startTime: '', round: 'timed', timeMs: parseSwimTime('2:11.20'), place: null, reaction: '', dq: false, countsForPB: true, notes: 'W treningu, bez taperingu.' });

  // ---------------------------------------------------------------- goals
  const goals = [
    { id: id('gol'), type: 'season', title: 'Poprawić rekord życiowy na 200 m motylkowym', description: 'Złamać 2:07,5 na basenie 50 m na Zimowych Mistrzostwach Polski.', deadline: zmp?.startDate ?? season.endDate, status: 'active', isMain: true, metric: 'time', eventId: '200fly', pool: 50, targetMs: parseSwimTime('2:07.50'), baselineMs: parseSwimTime('2:12.40'), competitionId: zmp?.id ?? '' },
    { id: id('gol'), type: 'competition', title: 'Finał A na Zimowych MPJ', description: 'Awans do finału A na 200 m mot. i 100 m mot.', deadline: zmp?.startDate ?? season.endDate, status: 'active', metric: 'manual', progress: 45, currentState: '5. miejsce w finale MPJ (lato)', competitionId: zmp?.id ?? '' },
    { id: id('gol'), type: 'consistency', title: 'Frekwencja co najmniej 90%', description: 'Regularność to podstawa – bez nadrabiania, po prostu obecność.', deadline: season.endDate, status: 'active', metric: 'attendance', targetValue: 90, seasonId: season.id },
    { id: id('gol'), type: 'monthly', title: '120 km w tym miesiącu', description: 'Objętość w okresie przygotowania ogólnego.', deadline: addDays(addMonths(`${t0.slice(0, 7)}-01`, 1), -1), status: 'active', metric: 'monthDistance', month: t0.slice(0, 7), targetValue: 120 },
    { id: id('gol'), type: 'technique', title: '7 kopnięć delfinowych po każdym nawrocie', description: 'Na 200 m mot. utrzymać 7 kopnięć do 150 m.', deadline: addDays(t0, 60), status: 'active', metric: 'manual', progress: 60, currentState: '6 kopnięć do 100 m, potem 4–5' },
    { id: id('gol'), type: 'time', title: '100 m motylkowym poniżej 58 s (25 m)', description: '', deadline: `${y}-12-07`, status: 'achieved', achievedAt: mpj?.startDate ? addDays(mpj.startDate, 2) : `${y}-12-06`, metric: 'time', eventId: '100fly', pool: 25, targetMs: parseSwimTime('58.00'), baselineMs: parseSwimTime('59.20') },
  ];

  const events = [
    { id: id('evt'), type: 'rest', title: 'Wigilia – wolne', date: `${y}-12-24`, time: '', notes: '' },
    { id: id('evt'), type: 'rest', title: 'Boże Narodzenie', date: `${y}-12-25`, time: '', notes: '' },
    { id: id('evt'), type: 'other', title: 'Badania wydolnościowe', date: addDays(t0, 9), time: '09:00', durationMin: 120, notes: 'COMS, na czczo' },
  ];
  // Sundays are rest days in the plan
  for (let d = startOfWeek(addDays(t0, -21)); d <= addDays(t0, 28); d = addDays(d, 7)) events.push({ id: id('evt'), type: 'rest', title: 'Odpoczynek', date: addDays(d, 6), time: '', notes: '' });

  const timeline = [
    { id: id('tml'), type: 'other', date: `${y - 8}-09-01`, title: 'Początek przygody z pływaniem', description: 'Pierwsze zajęcia w sekcji KS Delfin.' },
    { id: id('tml'), type: 'training', date: `${y}-08-02`, title: 'Obóz kadry wojewódzkiej', description: 'Zakopane, 2 tygodnie, 112 km w wodzie.' },
  ];

  const wellness = [];
  for (let i = 27; i >= 0; i--) {
    if (i === 19 || i === 11) continue;
    const date = addDays(t0, -i);
    const hard = trainings.some((t) => t.date === addDays(date, -1) && t.status === 'done' && t.fatigue >= 7);
    wellness.push({
      id: `wel_${date}`,
      date,
      mood: hard ? 3 : 3 + Math.round(r() * 2),
      energy: hard ? 2 + Math.round(r()) : 3 + Math.round(r() * 2),
      sleepHours: 7 + Math.round(r() * 4) / 2,
      sleepQuality: 3 + Math.round(r() * 2),
      soreness: hard ? 3 + Math.round(r()) : 1 + Math.round(r() * 2),
      stress: 1 + Math.round(r() * 2),
      restingHr: 48 + Math.round(r() * 7),
      notes: '',
    });
  }

  return {
    ...base,
    wellness,
    profile,
    settings: { ...base.settings, onboarded: true, weeklyDistanceTarget: 32000, weeklySessionsTarget: 9 },
    seasons: [prevSeason, season],
    trainings,
    competitions,
    results,
    goals,
    events,
    timeline,
    customEvents: [{ id: '800free', distance: 800, stroke: 'free', custom: true }],
  };
}
