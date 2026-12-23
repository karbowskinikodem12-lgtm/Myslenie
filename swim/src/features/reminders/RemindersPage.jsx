import { useMemo, useState } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { notificationSupport, showNotification, turnOffReminders, turnOnReminders, useRemindersOn } from '../../app/notifications.js';
import { Page } from '../../components/Page.jsx';
import { Button, Card, CardHead, EmptyState, List, Row } from '../../components/ui.jsx';
import { DateField, SelectField, SwitchField } from '../../components/Form.jsx';
import { useNow } from '../../components/Countdown.jsx';
import { LEADS, nextReminders, reminderSettings } from '../../lib/reminders.js';
import { buildICS, calendarEvents } from '../../lib/ics.js';
import { download } from '../../lib/exporter.js';
import { addDays, plural, relativeDay, today, toISODate } from '../../lib/dates.js';
import { formatDuration } from '../../lib/time.js';

const ICONS = { training: ['Waves', 'var(--cat-swim)'], tomorrow: ['CalendarClock', 'var(--blue)'], status: ['NotebookPen', 'var(--orange)'], competition: ['Medal', 'var(--cat-competition)'], goal: ['Target', 'var(--green)'], wellness: ['HeartPulse', 'var(--cat-recovery)'] };
const leadOptions = LEADS.map((n) => ({ value: n, label: `${formatDuration(n)} przed` }));
const clock = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const FILE = 'swim-elite-plan.ics';

export function RemindersPage() {
  const { state, updateSettings } = useStore();
  const now = useNow(60000);
  const cfg = reminderSettings(state);
  const set = (k, v) => updateSettings({ reminders: { ...cfg, [k]: v } });
  // An emptied time field keeps the previous hour.
  const time = (k) => ({ type: 'time', value: cfg[k], onChange: (e) => e.target.value && set(k, e.target.value) });
  const next = useMemo(() => nextReminders(state, now).slice(0, 6), [state, now]);

  return (
    <Page title="Przypomnienia" back={{ href: '#/wiecej', label: 'Więcej' }}>
      <div className="stack">
        <DeviceCard demo={!!state.meta.demo} />

        <List header="Treningi">
          <SwitchField label="Przed treningiem" checked={cfg.training} onChange={(x) => set('training', x)} />
          <SelectField label="Kiedy" value={cfg.trainingLead} onChange={(e) => set('trainingLead', Number(e.target.value))} options={leadOptions} />
          <SwitchField label="Plan na jutro" sub="Wieczorem, jeśli jutro masz trening" checked={cfg.tomorrow} onChange={(x) => set('tomorrow', x)} />
          {cfg.tomorrow && <DateField label="Godzina planu na jutro" {...time('tomorrowTime')} />}
          <SwitchField label="Uzupełnienie dziennika" sub="Gdy dzisiejszy lub wczorajszy trening nie ma statusu" checked={cfg.status} onChange={(x) => set('status', x)} />
          {cfg.status && <DateField label="Godzina dziennika" {...time('statusTime')} />}
        </List>

        <List header="Zawody i cele">
          <SwitchField label="Zawody i starty" sub="Tydzień i dzień wcześniej o 18:00 oraz przed każdym startem z podaną godziną" checked={cfg.competition} onChange={(x) => set('competition', x)} />
          <SelectField label="Przed startem" value={cfg.startLead} onChange={(e) => set('startLead', Number(e.target.value))} options={leadOptions} />
          <SwitchField label="Terminy celów" sub="Tydzień i dzień wcześniej o 18:00" checked={cfg.goals} onChange={(x) => set('goals', x)} />
        </List>

        <List header="Samopoczucie">
          <SwitchField label="Codzienny wpis" sub="Jeśli nie ma jeszcze dzisiejszego" checked={cfg.wellness} onChange={(x) => set('wellness', x)} />
          {cfg.wellness && <DateField label="Godzina wpisu" {...time('wellnessTime')} />}
        </List>

        <CalendarCard />

        <List header="Najbliższe przypomnienia">
          {next.length ? (
            next.map((r) => <Row key={r.key} icon={ICONS[r.type][0]} iconColor={ICONS[r.type][1]} title={r.title} subtitle={`${relativeDay(toISODate(r.at))}, ${clock(r.at)} · ${r.body}`} href={r.url} />)
          ) : (
            <EmptyState compact icon="Bell" title="Brak przypomnień w najbliższych 7 dniach" text="Pojawią się, gdy zaplanujesz treningi z godziną, zawody lub cele." />
          )}
        </List>
      </div>
    </Page>
  );
}

function DeviceCard({ demo }) {
  const ui = useUI();
  const on = useRemindersOn();
  const [support, setSupport] = useState(notificationSupport);

  const enable = async () => {
    try {
      const p = await turnOnReminders();
      setSupport(p);
      if (p === 'granted') ui.toast('Przypomnienia włączone');
      else if (p === 'denied') ui.toast('Przeglądarka zablokowała powiadomienia', { error: true });
    } catch {
      ui.toast('Nie udało się włączyć powiadomień', { error: true });
    }
  };
  const test = () => showNotification({ key: 'test', title: 'Próbne przypomnienie', body: 'Tak będą wyglądać powiadomienia Swim Elite Pro.', url: '#/przypomnienia' }).then(() => ui.toast('Wysłano próbne powiadomienie'), () => ui.toast('Nie udało się pokazać powiadomienia', { error: true }));

  const text = {
    install: 'Na iPhonie otwórz tę stronę w Safari, wybierz Udostępnij › Do ekranu początkowego i włącz przypomnienia w zainstalowanej aplikacji. Wcześniej pobierz kopię danych w Ustawieniach, bo zainstalowana aplikacja może zacząć od pustych danych.',
    unsupported: 'Ta przeglądarka nie obsługuje powiadomień. Możesz dodać plan do kalendarza telefonu.',
    denied: 'Powiadomienia są zablokowane. Odblokuj je dla tej aplikacji w ustawieniach przeglądarki lub telefonu i wróć tutaj.',
  }[support];

  return (
    <Card>
      <CardHead icon="Bell" color="var(--red)" title="Powiadomienia na tym urządzeniu" />
      <p className="t-subhead" style={{ marginBottom: 12 }}>
        {text ?? (on ? 'Włączone. Przychodzą, gdy aplikacja jest otwarta lub działa w tle. Zaległe, które są nadal aktualne, zobaczysz po jej otwarciu.' : 'Wyłączone. Po włączeniu przeglądarka zapyta o zgodę.')}
      </p>
      {demo && <p className="t-footnote muted" style={{ marginBottom: 12 }}>Oglądasz dane przykładowe, więc nie wysyłamy z nich przypomnień.</p>}
      {!text && (
        <div className="row" style={{ gap: 8 }}>
          {on ? (
            <>
              <Button size="sm" variant="tinted" onClick={test}>
                Wyślij próbne
              </Button>
              <Button
                size="sm"
                variant="gray"
                onClick={() => {
                  turnOffReminders();
                  ui.toast('Przypomnienia wyłączone');
                }}
              >
                Wyłącz
              </Button>
            </>
          ) : (
            <Button icon="Bell" onClick={enable}>
              Włącz przypomnienia
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

function CalendarCard() {
  const { state } = useStore();
  const ui = useUI();
  const [weeks, setWeeks] = useState(4);
  const events = calendarEvents(state, { until: addDays(today(), weeks * 7) });
  const makeFile = () => new File([buildICS(events)], FILE, { type: 'text/calendar' });
  const canShare = useMemo(() => {
    try {
      return !!navigator.canShare?.({ files: [new File(['x'], FILE, { type: 'text/calendar' })] });
    } catch {
      return false;
    }
  }, []);
  const share = async () => {
    try {
      await navigator.share({ files: [makeFile()], title: 'Plan treningów' });
    } catch (e) {
      if (e.name !== 'AbortError') ui.toast('Nie udało się udostępnić pliku', { error: true });
    }
  };
  return (
    <Card>
      <CardHead icon="CalendarPlus" color="var(--blue)" title="Alerty w kalendarzu telefonu" />
      <p className="t-subhead" style={{ marginBottom: 12 }}>Kalendarz telefonu przypomni także wtedy, gdy aplikacja jest zamknięta. Plik zawiera zaplanowane treningi, zawody i starty z alertami ustawionymi powyżej.</p>
      <div className="list" style={{ boxShadow: 'none', background: 'var(--fill-3)', marginBottom: 12 }}>
        <SelectField label="Okres" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))} options={[1, 2, 4, 8, 12].map((n) => ({ value: n, label: `${n} ${plural(n, ['tydzień', 'tygodnie', 'tygodni'])}` }))} />
      </div>
      <div className="row wrap" style={{ gap: 8 }}>
        {canShare && (
          <Button size="sm" variant="tinted" icon="Upload" disabled={!events.length} onClick={share}>
            Udostępnij plik
          </Button>
        )}
        <Button
          size="sm"
          variant={canShare ? 'gray' : 'tinted'}
          icon="CalendarPlus"
          disabled={!events.length}
          onClick={() => {
            download(FILE, buildICS(events), 'text/calendar');
            ui.toast('Pobrano plik kalendarza');
          }}
        >
          Pobierz plik kalendarza
        </Button>
      </div>
      <p className="t-footnote muted" style={{ marginTop: 10 }}>
        Wpisy w pliku: {events.length}. Kalendarz nie zmienia się razem z aplikacją. Najlepiej dodaj je do osobnego kalendarza, np. „Pływanie”: po zmianie planu usuniesz go i wczytasz nowy plik.
      </p>
    </Card>
  );
}
