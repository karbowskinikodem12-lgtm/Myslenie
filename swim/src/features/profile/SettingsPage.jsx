import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Page } from '../../components/Page.jsx';
import { List, Row } from '../../components/ui.jsx';
import { Icon } from '../../components/Icon.jsx';
import { download, exportJSON, parseBackup, resultsCSV, trainingsCSV } from '../../lib/exporter.js';
import { today } from '../../lib/dates.js';
import { formatNumber } from '../../lib/time.js';
import { DEMO_KEY, STORAGE_KEY } from '../../data/storage.js';
import { listBackups, loadBackup } from '../../data/backups.js';
import { backupTitle } from '../../app/RecoveryScreen.jsx';

const THEMES = [
  { id: 'light', label: 'Jasny' },
  { id: 'dark', label: 'Ciemny' },
  { id: 'system', label: 'Systemowy' },
];

export function SettingsPage() {
  const { state, updateSettings, replaceAll, mergeAll, resetAll, enterDemo, exitDemo } = useStore();
  const demo = !!state.meta.demo;
  const [copies, setCopies] = useState([]);
  const [copiesError, setCopiesError] = useState('');
  const refreshCopies = useCallback(() => listBackups().then(setCopies).catch((e) => setCopiesError(e.message)), []);
  useEffect(() => {
    refreshCopies();
  }, [refreshCopies]);
  const ui = useUI();
  const fileRef = useRef(null);
  const s = state.settings;
  const bytes = (() => {
    try {
      return (localStorage.getItem(demo ? DEMO_KEY : STORAGE_KEY) || '').length * 2;
    } catch {
      return 0;
    }
  })();

  /** Runs an operation that replaces data. When the automatic copy fails, offers a file copy first. */
  const guarded = async (operation, done) => {
    try {
      try {
        await operation({});
      } catch (err) {
        if (!err.noCopy) throw err;
        const choice = await ui.choose({ title: 'Kopia automatyczna się nie udała', message: 'Nic jeszcze nie zmieniono. Możesz najpierw pobrać kopię do pliku i wtedy kontynuować.', options: [{ value: 'file', label: 'Pobierz plik i kontynuuj' }] });
        if (choice !== 'file') return;
        exportJSON(state);
        await operation({ skipCopy: true });
      }
      ui.toast(done);
    } catch (err) {
      ui.toast(err.message, { error: true });
    }
    refreshCopies();
  };

  /** Merge keeps everything that is here; replace swaps the whole contents. */
  const bringIn = async (data, source) => {
    // A filled-in profile or a schedule is data too: never replace it without asking.
    const isEmpty = !state.profile.firstName && !state.profile.lastName && !state.schedules.length && !state.trainings.length && !state.results.length && !state.competitions.length && !state.goals.length;
    const how = isEmpty
      ? 'replace'
      : await ui.choose({
          title: source,
          message: `W kopii: treningi ${data.trainings?.length ?? 0}, wyniki ${data.results?.length ?? 0}, zawody ${data.competitions?.length ?? 0}. Obecne dane zostaną wcześniej skopiowane.`,
          options: [
            { value: 'merge', label: 'Scal z obecnymi danymi' },
            { value: 'replace', label: 'Zastąp obecne dane', destructive: true },
          ],
        });
    if (how === 'merge') await guarded((o) => mergeAll(data, o), 'Scalono dane');
    if (how === 'replace') await guarded((o) => replaceAll(data, o), 'Przywrócono dane');
  };

  const onImport = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      await bringIn(parseBackup(await file.text()), 'Dane z pliku');
    } catch (err) {
      ui.toast(err.message, { error: true });
    }
  };

  const onCopy = async (b) => {
    const what = await ui.choose({
      title: backupTitle(b),
      message: `${b.label}. Treningi: ${b.counts.trainings}, wyniki: ${b.counts.results}, zawody: ${b.counts.competitions}.`,
      options: [
        { value: 'restore', label: 'Przywróć tę kopię' },
        { value: 'file', label: 'Pobierz jako plik' },
      ],
    });
    if (!what) return;
    try {
      const data = await loadBackup(b.id);
      if (!data) throw new Error('Tej kopii już nie ma.');
      if (what === 'file') exportJSON(data);
      else await bringIn(data, 'Przywracanie kopii');
    } catch (err) {
      ui.toast(err.message, { error: true });
    }
  };

  const counts = [
    ['Treningi', state.trainings.length],
    ['Zawody', state.competitions.length],
    ['Wyniki i starty', state.results.length],
    ['Cele', state.goals.length],
    ['Samopoczucie', state.wellness.length],
  ];

  return (
    <Page title="Ustawienia" back={{ href: '#/profil', label: 'Profil' }}>
      <div className="stack stagger">
        <div style={{ '--i': 0 }}>
          <div className="list-header">Wygląd</div>
          <div className="theme-picker">
            {THEMES.map((t) => (
              <button key={t.id} type="button" className={`theme-opt ${s.theme === t.id ? 'on' : ''}`} onClick={() => updateSettings({ theme: t.id })} aria-pressed={s.theme === t.id}>
                <span className={`theme-preview ${t.id}`}>
                  <i />
                  <i />
                  <i />
                </span>
                <span className="t-subhead">{t.label}</span>
                <span className="theme-check">{s.theme === t.id && <Icon name="Check" size={14} stroke={3} />}</span>
              </button>
            ))}
          </div>
          <div className="list-footer">Motyw systemowy dopasowuje się automatycznie do ustawień urządzenia.</div>
        </div>

        <List header="Cele tygodniowe" footer="Wykorzystywane w pierścieniach aktywności na pulpicie i na wykresie kilometrów." style={{ '--i': 1 }}>
          <div className="frow">
            <label>Kilometry tygodniowo</label>
            <div className="fcontrol">
              <WeeklyKmInput meters={s.weeklyDistanceTarget} onChange={(m) => updateSettings({ weeklyDistanceTarget: m })} />
              <span className="unit-suffix">km</span>
            </div>
          </div>
          <div className="frow">
            <label>Treningi tygodniowo</label>
            <div className="fcontrol">
              <input className="input" inputMode="numeric" aria-label="Treningi tygodniowo" value={s.weeklySessionsTarget || ''} placeholder="0" onChange={(e) => updateSettings({ weeklySessionsTarget: Math.max(0, Math.min(40, parseInt(e.target.value, 10) || 0)) })} />
            </div>
          </div>
        </List>

        <List header="Powiadomienia" style={{ '--i': 2 }}>
          <Row icon="Bell" iconColor="var(--red)" title="Przypomnienia" subtitle="Treningi, zawody, cele, dziennik" href="#/przypomnienia" />
        </List>

        <List header="Import wyników" style={{ '--i': 2 }}>
          <Row icon="ListPlus" iconColor="var(--blue)" title="Import ze SwimRankings" onClick={() => ui.openEditor('importResults')} />
        </List>

        <List header="Eksport danych" footer="Kopia JSON zawiera wszystkie dane i można ją przywrócić. Pliki CSV otworzysz w Excelu lub Numbers." style={{ '--i': 2 }}>
          <Row icon="FileJson" iconColor="var(--blue)" title="Kopia zapasowa (JSON)" onClick={() => { exportJSON(state); ui.toast('Pobrano kopię zapasową'); }} />
          <Row icon="FileSpreadsheet" iconColor="var(--green)" title="Treningi (CSV)" onClick={() => download(`swim-elite-treningi-${today()}.csv`, trainingsCSV(state), 'text/csv')} />
          <Row icon="FileSpreadsheet" iconColor="var(--pink)" title="Wyniki (CSV)" onClick={() => download(`swim-elite-wyniki-${today()}.csv`, resultsCSV(state), 'text/csv')} />
        </List>

        <List header="Zarządzanie danymi" footer={`Dane są zapisywane lokalnie w tej przeglądarce (${formatNumber(bytes / 1024, 0)} KB). Nie synchronizują się między urządzeniami.`} style={{ '--i': 3 }}>
          {counts.map(([l, n]) => (
            <Row key={l} title={l} value={n} />
          ))}
          {!demo && <Row icon="Upload" iconColor="var(--indigo)" title="Przywróć z pliku (JSON)" subtitle="Scal z obecnymi danymi albo je zastąp" onClick={() => fileRef.current?.click()} />}
          {state.quarantine.length > 0 && <Row icon="CircleAlert" iconColor="var(--orange)" title={`Nieczytelne wpisy: ${state.quarantine.length}`} subtitle="Odłożone na bok, są w kopii JSON" chevron={false} />}
          {!demo && (
            <Row
              className="danger"
              title="Usuń wszystkie dane"
              onClick={async () => {
                if (await ui.confirm({ title: 'Usunąć wszystkie dane?', message: 'Treningi, zawody, wyniki, cele i profil znikną z aplikacji. Ostatnia kopia automatyczna zostanie na tym urządzeniu.', confirmLabel: 'Usuń wszystko' })) await guarded((o) => resetAll(o), 'Usunięto dane');
              }}
            />
          )}
        </List>

        {!demo && (
          <List header="Kopie automatyczne" footer="Jedna dziennie oraz przed każdym zastąpieniem danych, tylko w tej przeglądarce. Wyczyszczenie danych przeglądarki usuwa też kopie, dlatego co jakiś czas pobierz plik JSON i trzymaj go w innym miejscu." style={{ '--i': 4 }}>
            {copies.length ? copies.map((b) => <Row key={b.id} icon="History" iconColor="var(--teal)" title={backupTitle(b)} subtitle={`${b.label} · treningi: ${b.counts.trainings}, wyniki: ${b.counts.results}`} onClick={() => onCopy(b)} />) : <Row title="Brak kopii" subtitle={copiesError || 'Pierwsza powstanie przy kolejnym uruchomieniu'} chevron={false} />}
          </List>
        )}

        <List header="Dane przykładowe" footer="Pokazowy sezon jest zapisany osobno. Twoje dane pozostają nietknięte." style={{ '--i': 5 }}>
          {demo ? (
            <Row
              icon="Sparkles"
              iconColor="var(--orange)"
              title="Wróć do swoich danych"
              onClick={async () => {
                await exitDemo();
                ui.toast('Wrócono do Twoich danych');
              }}
            />
          ) : (
            <Row
              icon="Sparkles"
              iconColor="var(--orange)"
              title="Zobacz dane przykładowe"
              onClick={() => {
                enterDemo();
                ui.toast('Oglądasz dane przykładowe');
              }}
            />
          )}
        </List>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onImport} />

        <div className="about" style={{ '--i': 4 }}>
          <div className="brand-mark" style={{ margin: '0 auto 8px' }}>
            <Icon name="Waves" size={18} stroke={2.4} />
          </div>
          <b>Swim Elite Pro</b>
          <div className="t-footnote muted">Wersja 1.4 · Twoje dane zostają na tym urządzeniu</div>
        </div>
      </div>
    </Page>
  );
}

/** Keeps the raw text while typing, so a trailing decimal comma ("32,") is not lost. */
function WeeklyKmInput({ meters, onChange }) {
  const [draft, setDraft] = useState(null);
  const shown = draft ?? (meters ? String(meters / 1000).replace('.', ',') : '');
  return (
    <input
      className="input"
      inputMode="decimal"
      placeholder="0"
      aria-label="Kilometry tygodniowo"
      value={shown}
      onChange={(e) => {
        setDraft(e.target.value);
        onChange(Math.max(0, Math.round((Number(e.target.value.replace(',', '.')) || 0) * 1000)));
      }}
      onBlur={() => setDraft(null)}
    />
  );
}
