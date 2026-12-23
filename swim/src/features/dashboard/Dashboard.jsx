import { useMemo } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Page } from '../../components/Page.jsx';
import { Avatar, Button, Card, CardHead, EmptyState, Notice, Pill, StatTile } from '../../components/ui.jsx';
import { BarChart, Rings } from '../../components/Charts.jsx';
import { Countdown, useNow } from '../../components/Countdown.jsx';
import { Icon } from '../../components/Icon.jsx';
import { allEvents, currentSeason } from '../../data/schema.js';
import { eventName, STROKES } from '../../data/constants.js';
import { attendance, competitionStartDateTime, hasStartTime, lastResult, nextTraining, pendingTrainings, personalBests, resultKey, seasonTrainings, totals, trainingsInRange, upcomingCompetitions, weeklySeries, mainGoal } from '../../lib/stats.js';
import { addDays, ageFrom, capitalize, formatDate, relativeDay, startOfWeek, today, plural, diffDays } from '../../lib/dates.js';
import { formatDelta, formatDistance, formatHours, formatNumber, formatSwimTime, formatDuration } from '../../lib/time.js';
import { navigate } from '../../router.jsx';
import { weekSummary } from '../../lib/analysis.js';
import { weekSentence } from '../stats/WeekPage.jsx';
import { wellnessLine } from '../wellness/WellnessPage.jsx';
import { MainGoalCard } from '../goals/GoalsPage.jsx';
import { CategoryIcon, priorityLabel, trainingCategory, trainingMeta, trainingTitle } from '../shared.jsx';

function greeting(d) {
  const h = d.getHours();
  if (h < 5) return 'Dobranoc';
  if (h < 12) return 'Dzień dobry';
  if (h < 18) return 'Cześć';
  return 'Dobry wieczór';
}

export function Dashboard() {
  const { state } = useStore();
  const ui = useUI();
  const now = useNow(60000);
  const p = state.profile;
  const season = currentSeason(state);
  const events = allEvents(state);

  const d = useMemo(() => {
    const st = seasonTrainings(state, season);
    const weekFrom = startOfWeek(today());
    const week = trainingsInRange(state.trainings, weekFrom, addDays(weekFrom, 6));
    const pbs = personalBests(state.results);
    return {
      tt: totals(st),
      att: attendance(st),
      weekT: totals(week),
      weekAtt: attendance(week),
      weekPlanned: week.filter((t) => t.status !== 'cancelled' && t.status !== 'postponed').length,
      next: nextTraining(state.trainings, now),
      comp: upcomingCompetitions(state.competitions)[0],
      pending: pendingTrainings(state.trainings),
      pb: pbs.get(resultKey(p.mainEventId, p.mainPool || 50)),
      last: lastResult(state.results, p.mainEventId, p.mainPool || 50),
      weeks: weeklySeries(state.trainings, 10),
      goal: mainGoal(state),
      wellness: state.wellness.find((w) => w.date === today()),
    };
  }, [state, season, now, p.mainEventId, p.mainPool]);

  const mainEv = events.find((e) => e.id === p.mainEventId);
  const name = `${p.firstName} ${p.lastName}`.trim();
  const age = ageFrom(p.birthDate);
  const distTarget = state.settings.weeklyDistanceTarget || 0;
  const sessTarget = state.settings.weeklySessionsTarget || 0;
  const empty = !state.trainings.length && !state.competitions.length && !state.results.length;

  return (
    <Page
      title={`${greeting(now)}${p.firstName ? `, ${p.firstName}` : ''}`}
      eyebrow={capitalize(formatDate(today(), 'long'))}
      actions={
        <a href="#/profil" aria-label="Profil" className="avatar-link">
          <Avatar photo={p.photo} name={name} size={40} />
        </a>
      }
    >
      <div className="stack">
        {d.pending.length > 0 && (
          <Notice
            icon="Hourglass"
            color="var(--orange)"
            title={`${d.pending.length} ${plural(d.pending.length, ['trening czeka', 'treningi czekają', 'treningów czeka'])} na status`}
            text={`${trainingTitle(d.pending[0])} · ${relativeDay(d.pending[0].date)}`}
            action="Uzupełnij"
            onAction={() => ui.openEditor('status', { item: d.pending[0] })}
          />
        )}

        {!empty && season.endDate < today() && (
          <Notice icon="Flag" color="var(--indigo)" title={`${season.name} już się zakończył`} text="Zobacz podsumowanie i dodaj nowy sezon." action="Podsumowanie" onAction={() => navigate(`/sezon/${season.id}`)} />
        )}

        {empty && (
          <Card className="pad-lg">
            <EmptyState
              icon="Waves"
              title="Zacznij swój sezon"
              text="Dodaj plan treningów, zawody i cele. Pulpit zaktualizuje się automatycznie. Możesz też obejrzeć aplikację na danych przykładowych w Ustawieniach."
              action="Zaplanuj pierwszy trening"
              onAction={() => ui.openEditor('training')}
            />
          </Card>
        )}

        <div className="dash-grid three stagger">
          {/* Profile */}
          <a href="#/profil" className="card profile-mini tappable" style={{ '--i': 0 }}>
            <div className="row">
              <Avatar photo={p.photo} name={name} size={54} />
              <div className="grow">
                <div className="t-headline">{name || 'Uzupełnij profil'}</div>
                <div className="t-footnote muted">{[age != null ? `${age} ${plural(age, ['rok', 'lata', 'lat'])}` : null, p.club].filter(Boolean).join(' · ') || 'Dodaj datę urodzenia i klub'}</div>
              </div>
              <span className="chev muted">
                <Icon name="ChevronRight" size={18} />
              </span>
            </div>
            <div className="divider" />
            <div className="kv">
              <dt>Sezon</dt>
              <dd>{season.name}</dd>
              <dt>Konkurencja</dt>
              <dd>{mainEv ? `${eventName(mainEv)} · ${p.mainPool || 50} m` : '—'}</dd>
              <dt>Styl</dt>
              <dd>{STROKES.find((s) => s.id === p.mainStroke)?.label}</dd>
              {p.coach && (
                <>
                  <dt>Trener</dt>
                  <dd>{p.coach}</dd>
                </>
              )}
            </div>
          </a>

          {/* Main goal */}
          <div className="span-2" style={{ '--i': 1, display: 'grid' }}>
            {d.goal ? (
              <MainGoalCard goal={d.goal} />
            ) : (
              <Card>
                <CardHead icon="Target" color="var(--green)" title="Główny cel sezonu" />
                <EmptyState compact icon="Target" color="var(--green)" title="Brak głównego celu" text="Np. poprawa rekordu życiowego na 200 m motylkowym." action="Ustal cel" onAction={() => ui.openEditor('goal', { defaults: { type: 'season' } })} />
              </Card>
            )}
          </div>

          {/* Next competition */}
          <div className="span-2" style={{ '--i': 2, display: 'grid' }}>
            {d.comp ? (
              <a href={`#/zawody/${d.comp.id}`} className={`card pad-lg hero ${d.comp.priority === 'main' ? 'gold' : ''}`}>
                <div style={{ position: 'relative', zIndex: 1 }}>
                  <div className="row" style={{ marginBottom: 4 }}>
                    <span className="t-upper" style={{ opacity: 0.9 }}>
                      Najbliższe zawody
                    </span>
                    {d.comp.priority !== 'normal' && (
                      <Pill solid color="rgba(255,255,255,.25)" icon="Star">
                        {priorityLabel(d.comp.priority)}
                      </Pill>
                    )}
                  </div>
                  <div className="t-title2">{d.comp.name}</div>
                  <div className="t-footnote" style={{ marginBottom: 14 }}>
                    {[formatDate(d.comp.startDate, 'full'), d.comp.city, d.comp.poolLength ? `${d.comp.poolLength} m` : ''].filter(Boolean).join(' · ')}
                  </div>
                  <Countdown target={competitionStartDateTime(d.comp, state.results)} daysOnly={!hasStartTime(d.comp, state.results)} />
                </div>
              </a>
            ) : (
              <Card>
                <CardHead icon="Medal" color="var(--cat-competition)" title="Najbliższe zawody" />
                <EmptyState compact icon="Medal" color="var(--cat-competition)" title="Brak zaplanowanych zawodów" action="Dodaj zawody" onAction={() => ui.openEditor('competition')} />
              </Card>
            )}
          </div>

          {/* Next training */}
          <Card style={{ '--i': 3 }} className="next-training">
            <CardHead icon="CalendarClock" color="var(--blue)" title="Najbliższy trening" />
            {d.next ? (
              <a href={`#/treningi/${d.next.id}`} className="next-t">
                <CategoryIcon category={trainingCategory(d.next)} size={44} />
                <div className="grow">
                  <div className="t-footnote" style={{ color: 'var(--blue-text)', fontWeight: 600 }}>
                    {relativeDay(d.next.date)}
                    {d.next.time ? `, ${d.next.time}` : ''}
                    {diffDays(today(), d.next.date) === 0 && d.next.time && <InTime date={d.next.date} time={d.next.time} now={now} />}
                  </div>
                  <div className="t-headline">{trainingTitle(d.next)}</div>
                  <div className="t-footnote muted">{trainingMeta(d.next)}</div>
                </div>
              </a>
            ) : (
              <EmptyState compact icon="CalendarPlus" title="Nic nie zaplanowano" action="Zaplanuj" onAction={() => ui.openEditor('training')} />
            )}
            <div className="row" style={{ gap: 8, marginTop: 14 }}>
              <Button size="sm" variant="tinted" icon="Plus" onClick={() => ui.openEditor('training')}>
                Trening
              </Button>
              <Button size="sm" variant="gray" onClick={() => navigate('/treningi')}>
                Plan tygodnia
              </Button>
            </div>
          </Card>

          {/* Activity rings: this week */}
          <Card style={{ '--i': 4 }}>
            <CardHead icon="Activity" color="var(--ring-1)" title="Ten tydzień" />
            <div className="rings-wrap">
              <Rings
                size={136}
                stroke={11}
                rings={[
                  { value: distTarget ? d.weekT.distance / distTarget : 0, color: 'var(--ring-1)', colorTo: 'var(--ring-1b)', track: 'var(--ring-track-1)' },
                  { value: sessTarget ? d.weekT.sessions / sessTarget : 0, color: 'var(--ring-2)', colorTo: 'var(--ring-2b)', track: 'var(--ring-track-2)' },
                  { value: d.weekAtt.rate ?? 0, color: 'var(--ring-3)', colorTo: 'var(--ring-3b)', track: 'var(--ring-track-3)' },
                ]}
              >
                <span style={{ color: 'var(--ring-1)' }}>
                  <Icon name="Waves" size={20} stroke={2.4} />
                </span>
              </Rings>
              <div className="ring-legend">
                <div>
                  <div className="k"><i className="dot" style={{ '--c': 'var(--ring-1)' }} />Dystans</div>
                  <div className="v">
                    {formatNumber(d.weekT.distance / 1000, 1)}
                    <small>/{formatNumber(distTarget / 1000, 0)} km</small>
                  </div>
                </div>
                <div>
                  <div className="k"><i className="dot" style={{ '--c': 'var(--ring-2)' }} />Treningi</div>
                  <div className="v">
                    {d.weekT.sessions}
                    <small>/{sessTarget || d.weekPlanned}</small>
                  </div>
                </div>
                <div>
                  <div className="k"><i className="dot" style={{ '--c': 'var(--ring-3)' }} />Frekwencja</div>
                  <div className="v">
                    {d.weekAtt.rate == null ? '—' : Math.round(d.weekAtt.rate * 100)}
                    <small>{d.weekAtt.rate == null ? '' : '%'}</small>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* Season stats */}
          <a href="#/frekwencja" className="card tappable span-2" style={{ '--i': 5 }}>
            <CardHead icon="ChartPie" color="var(--green)" title={`Sezon ${season.name.replace(/^Sezon\s*/i, '')}`} href />
            <div className="season-grid">
              <SeasonStat label="Wykonane" value={d.att.done} color="var(--green)" icon="CircleCheck" />
              <SeasonStat label="Opuszczone" value={d.att.missed} color="var(--red)" icon="CircleX" />
              <SeasonStat label="Frekwencja" value={d.att.rate == null ? '—' : `${Math.round(d.att.rate * 100)}%`} color="var(--teal)" icon="Percent" />
              <SeasonStat label="Dystans" value={formatDistance(d.tt.distance, { forceKm: true })} color="var(--cat-swim)" icon="Waves" />
              <SeasonStat label="Czas" value={formatHours(d.tt.duration)} color="var(--orange)" icon="Clock" />
              <SeasonStat label="Kalorie" value={`${formatNumber(d.tt.calories)}`} unit="kcal" color="var(--red)" icon="Flame" />
            </div>
            {(d.att.cancelled > 0 || d.att.postponed > 0) && (
              <div className="t-caption muted" style={{ marginTop: 10 }}>
                Odwołane przez klub: {d.att.cancelled} · przełożone: {d.att.postponed} – nie obniżają frekwencji.
              </div>
            )}
          </a>

          {/* Main event */}
          <a href={`#/wyniki/${p.mainEventId}?pool=${p.mainPool || 50}`} className="card tappable" style={{ '--i': 6 }}>
            <CardHead icon="Zap" color="var(--pink)" title={mainEv ? eventName(mainEv) : 'Główna konkurencja'} href />
            <div className="grid-2">
              <div>
                <div className="t-footnote muted">Rekord życiowy</div>
                <div className="metric" style={{ color: d.pb ? 'var(--pink)' : 'var(--label-3)' }}>{d.pb ? formatSwimTime(d.pb.timeMs) : '—'}</div>
                <div className="t-caption muted">{d.pb ? formatDate(d.pb.date, 'medium') : `basen ${p.mainPool || 50} m`}</div>
              </div>
              <div>
                <div className="t-footnote muted">Ostatni wynik</div>
                <div className="metric">{d.last ? formatSwimTime(d.last.timeMs) : '—'}</div>
                <div className="t-caption muted">{d.last ? (d.pb && d.last.id !== d.pb.id ? `${formatDelta(d.last.timeMs - d.pb.timeMs)} do PB` : formatDate(d.last.date, 'medium')) : 'brak wyników'}</div>
              </div>
            </div>
          </a>

          {/* Week in a sentence + daily check-in */}
          {!empty && (
            <a href="#/tydzien" className="card tappable span-2" style={{ '--i': 7 }}>
              <CardHead icon="ListChecks" color="var(--blue)" title="Podsumowanie tygodnia" href />
              <p className="week-sentence">{weekSentence(weekSummary(state, today()), state)}</p>
            </a>
          )}
          <Card style={{ '--i': 7 }}>
            <CardHead icon="HeartPulse" color="var(--cat-recovery)" title="Samopoczucie" right={<a href="#/samopoczucie" className="t-footnote" style={{ marginLeft: 'auto' }}>Dziennik</a>} />
            <p className="t-subhead muted" style={{ marginBottom: 12 }}>{d.wellness ? wellnessLine(d.wellness) : 'Dziś jeszcze bez wpisu.'}</p>
            <Button size="sm" variant="tinted" color="var(--cat-recovery)" icon={d.wellness ? 'Pencil' : 'Plus'} onClick={() => ui.openEditor('wellness', d.wellness ? { item: d.wellness } : {})}>
              {d.wellness ? 'Zmień' : 'Zapisz'}
            </Button>
          </Card>

          {/* Weekly km */}
          <Card className="span-2" style={{ '--i': 7 }}>
            <CardHead icon="ChartColumn" color="var(--cat-swim)" title="Kilometry tygodniowo" right={<a href="#/statystyki" className="t-footnote" style={{ marginLeft: 'auto' }}>Statystyki</a>} />
            {d.weeks.some((w) => w.distance > 0) ? (
              <BarChart
                height={150}
                data={d.weeks.map((w) => ({ key: w.key, label: formatDate(w.from, 'short').replace('.', ''), value: w.distance / 1000, tip: `tydzień od ${formatDate(w.from, 'short')}` }))}
                format={(v, axis) => (axis ? formatNumber(v, 1) : `${formatNumber(v, 1)} km`)}
                color="var(--cat-swim)"
                goal={distTarget / 1000}
                ariaLabel="Kilometry tygodniowo"
              />
            ) : (
              <EmptyState compact icon="ChartColumn" title="Brak przepłyniętych kilometrów" text="Oznacz treningi w wodzie jako wykonane, a wykres pojawi się tutaj." />
            )}
          </Card>
          <div className="quick-actions span-3" style={{ '--i': 8 }}>
            {[
              ['Waves', 'Trening w wodzie', 'var(--cat-swim)', () => ui.openEditor('training', { defaults: { kind: 'swim' } })],
              ['Dumbbell', 'Na sucho', 'var(--cat-dry)', () => ui.openEditor('training', { defaults: { kind: 'dry' } })],
              ['HeartPulse', 'Regeneracja', 'var(--cat-recovery)', () => ui.openEditor('training', { defaults: { kind: 'recovery' } })],
              ['Timer', 'Wynik', 'var(--pink)', () => ui.openEditor('result')],
              ['Medal', 'Zawody', 'var(--cat-competition)', () => ui.openEditor('competition')],
              ['Target', 'Cel', 'var(--green)', () => ui.openEditor('goal')],
            ].map(([icon, label, color, fn]) => (
              <button key={label} type="button" className="qa" onClick={fn}>
                <span className="icon-chip lg" style={{ background: color }}>
                  <Icon name={icon} size={20} />
                </span>
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </Page>
  );
}

function SeasonStat({ label, value, unit, color, icon }) {
  return (
    <div className="season-stat">
      <div className="t-footnote muted row" style={{ gap: 5 }}>
        <span style={{ color, display: 'inline-flex' }}>
          <Icon name={icon} size={14} stroke={2.5} />
        </span>
        {label}
      </div>
      <div className="metric sm">
        {value}
        {unit && <span className="unit">{unit}</span>}
      </div>
    </div>
  );
}

function InTime({ date, time, now }) {
  const [h, m] = time.split(':').map(Number);
  const t = new Date(now);
  t.setHours(h, m, 0, 0);
  const mins = Math.round((t - now) / 60000);
  if (mins <= 0) return <span> · trwa</span>;
  return <span> · za {mins >= 60 ? formatDuration(mins) : `${mins} min`}</span>;
}
