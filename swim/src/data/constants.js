// Domain vocabulary. Every label shown in the UI comes from here.

export const STROKES = [
  { id: 'fly', label: 'Motylkowy', short: 'mot.' },
  { id: 'free', label: 'Dowolny', short: 'dow.' },
  { id: 'back', label: 'Grzbietowy', short: 'grzb.' },
  { id: 'breast', label: 'Klasyczny', short: 'klas.' },
  { id: 'im', label: 'Zmienny', short: 'zm.' },
];
export const STROKE_ADJ = { fly: 'motylkowym', free: 'dowolnym', back: 'grzbietowym', breast: 'klasycznym', im: 'zmiennym' };
// Extra stroke tags used for training sets (drills, kicks...)
export const SET_STROKES = [
  ...STROKES,
  { id: 'kick', label: 'Nogi' },
  { id: 'pull', label: 'Ręce' },
  { id: 'drill', label: 'Ćwiczenia' },
  { id: 'choice', label: 'Dowolny wybór' },
];
export const strokeLabel = (id) => SET_STROKES.find((s) => s.id === id)?.label ?? id;

export const DEFAULT_EVENTS = [
  ['50', 'fly'], ['100', 'fly'], ['200', 'fly'],
  ['50', 'free'], ['100', 'free'], ['200', 'free'],
  ['100', 'back'], ['200', 'back'],
  ['100', 'breast'], ['200', 'breast'],
  ['200', 'im'], ['400', 'im'],
].map(([distance, stroke]) => ({ id: `${distance}${stroke}`, distance: Number(distance), stroke, custom: false }));

export function eventName(ev, { short = false } = {}) {
  if (!ev) return 'Nieznana konkurencja';
  if (ev.name) return ev.name;
  if (short) return `${ev.distance} ${STROKES.find((s) => s.id === ev.stroke)?.short ?? ''}`.trim();
  return `${ev.distance} m ${STROKE_ADJ[ev.stroke] ?? ''}`.trim();
}

export const POOLS = [
  { id: 25, label: '25 m', long: 'Basen 25 m (krótki)' },
  { id: 50, label: '50 m', long: 'Basen 50 m (olimpijski)' },
];

export const TRAINING_KINDS = {
  swim: { label: 'Trening w wodzie', short: 'Basen', icon: 'Waves' },
  dry: { label: 'Trening na sucho', short: 'Sucho', icon: 'Dumbbell' },
  recovery: { label: 'Regeneracja', short: 'Regeneracja', icon: 'HeartPulse' },
};

export const DRY_CATEGORIES = [
  { id: 'strength', label: 'Trening siłowy' },
  { id: 'stability', label: 'Stabilizacja' },
  { id: 'mobility', label: 'Mobilność' },
  { id: 'coordination', label: 'Koordynacja' },
  { id: 'general', label: 'Ogólnorozwojowy' },
];

export const RECOVERY_CATEGORIES = [
  { id: 'physio', label: 'Fizjoterapia', calendar: 'physio' },
  { id: 'massage', label: 'Masaż', calendar: 'massage' },
  { id: 'stretching', label: 'Rozciąganie', calendar: 'recovery' },
  { id: 'mobility', label: 'Mobilność', calendar: 'recovery' },
  { id: 'regeneration', label: 'Regeneracja', calendar: 'recovery' },
  { id: 'checkup', label: 'Wizyta kontrolna', calendar: 'physio' },
];

export const SWIM_BLOCKS = [
  { id: 'warmup', label: 'Rozgrzewka' },
  { id: 'main', label: 'Część główna' },
  { id: 'technique', label: 'Technika' },
  { id: 'sprint', label: 'Sprint / szybkość' },
  { id: 'cooldown', label: 'Schłodzenie' },
  { id: 'other', label: 'Inne' },
];

export const TRAINING_STATUS = {
  planned: { label: 'Zaplanowany', color: 'var(--blue)' },
  done: { label: 'Wykonany', color: 'var(--green)' },
  missed: { label: 'Opuszczony', color: 'var(--red)' },
  cancelled: { label: 'Odwołany przez klub', color: 'var(--gray)' },
  postponed: { label: 'Przełożony', color: 'var(--orange)' },
};

export const MISSED_REASONS = [
  { id: 'illness', label: 'Choroba' },
  { id: 'injury', label: 'Kontuzja' },
  { id: 'school', label: 'Sprawy szkolne' },
  { id: 'family', label: 'Sprawy rodzinne' },
  { id: 'other', label: 'Inne' },
];

// Calendar categories and their colours (CSS variables defined per theme).
export const CALENDAR_CATEGORIES = [
  { id: 'swim', label: 'Basen', color: 'var(--cat-swim)' },
  { id: 'dry', label: 'Trening na sucho', color: 'var(--cat-dry)' },
  { id: 'physio', label: 'Fizjoterapia', color: 'var(--cat-physio)' },
  { id: 'massage', label: 'Masaż', color: 'var(--cat-massage)' },
  { id: 'recovery', label: 'Regeneracja', color: 'var(--cat-recovery)' },
  { id: 'competition', label: 'Zawody', color: 'var(--cat-competition)' },
  { id: 'rest', label: 'Odpoczynek', color: 'var(--cat-rest)' },
  { id: 'other', label: 'Inne', color: 'var(--cat-other)' },
];
export const categoryColor = (id) => CALENDAR_CATEGORIES.find((c) => c.id === id)?.color ?? 'var(--gray)';

export const GOAL_TYPES = [
  { id: 'season', label: 'Cel sezonu', icon: 'Trophy' },
  { id: 'competition', label: 'Cel na zawody', icon: 'Medal' },
  { id: 'time', label: 'Cel czasowy', icon: 'Timer' },
  { id: 'monthly', label: 'Cel miesięczny', icon: 'CalendarRange' },
  { id: 'technique', label: 'Cel techniczny', icon: 'Sparkles' },
  { id: 'consistency', label: 'Regularność', icon: 'Repeat' },
];

export const GOAL_STATUS = {
  active: { label: 'W realizacji', color: 'var(--blue)' },
  achieved: { label: 'Osiągnięty', color: 'var(--green)' },
  paused: { label: 'Wstrzymany', color: 'var(--orange)' },
  missed: { label: 'Nieosiągnięty', color: 'var(--red)' },
};

// How a goal's progress is measured. "manual" = slider; others are computed from data.
export const GOAL_METRICS = [
  { id: 'manual', label: 'Ręcznie (suwak)' },
  { id: 'time', label: 'Czas na konkurencji' },
  { id: 'attendance', label: 'Frekwencja w sezonie' },
  { id: 'monthDistance', label: 'Kilometry w miesiącu' },
  { id: 'monthSessions', label: 'Treningi w miesiącu' },
];

export const COMPETITION_PRIORITY = {
  main: { label: 'Najważniejsze w sezonie', color: 'var(--cat-competition)' },
  important: { label: 'Ważne', color: 'var(--orange)' },
  normal: { label: 'Standardowe', color: 'var(--gray)' },
};

export const ROUNDS = [
  { id: 'heat', label: 'Eliminacje' },
  { id: 'semi', label: 'Półfinał' },
  { id: 'final', label: 'Finał' },
  { id: 'timed', label: 'Seria na czas' },
  { id: 'relay', label: 'Sztafeta (zmiana)' },
];
export const roundLabel = (id) => ROUNDS.find((r) => r.id === id)?.label ?? '';

export const TIMELINE_TYPES = [
  { id: 'competition', label: 'Ważne zawody', icon: 'Medal', color: 'var(--cat-competition)' },
  { id: 'pb', label: 'Rekord życiowy', icon: 'Zap', color: 'var(--pink)' },
  { id: 'goal', label: 'Osiągnięty cel', icon: 'Target', color: 'var(--green)' },
  { id: 'training', label: 'Wydarzenie treningowe', icon: 'Waves', color: 'var(--cat-swim)' },
  { id: 'season', label: 'Sezon', icon: 'Flag', color: 'var(--indigo)' },
  { id: 'recovery', label: 'Regeneracja / zdrowie', icon: 'HeartPulse', color: 'var(--cat-recovery)' },
  { id: 'other', label: 'Inne', icon: 'Star', color: 'var(--gray)' },
];

export const MOODS = [
  { v: 1, label: 'Bardzo źle' },
  { v: 2, label: 'Słabo' },
  { v: 3, label: 'Neutralnie' },
  { v: 4, label: 'Dobrze' },
  { v: 5, label: 'Świetnie' },
];
