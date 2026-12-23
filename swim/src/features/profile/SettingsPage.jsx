import { useRef, useState } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Page } from '../../components/Page.jsx';
import { List, Row } from '../../components/ui.jsx';
import { Icon } from '../../components/Icon.jsx';
import { download, exportJSON, parseBackup, resultsCSV, trainingsCSV } from '../../lib/exporter.js';
import { today } from '../../lib/dates.js';
import { formatNumber } from '../../lib/time.js';
import { STORAGE_KEY } from '../../data/storage.js';
import { createDemoState } from '../../data/demo.js';

const THEMES = [
  { id: 'light', label: 'Jasny' },
  { id: 'dark', label: 'Ciemny' },
  { id: 'system', label: 'Systemowy' },
];

export function SettingsPage() {
  const { state, updateSettings, replaceAll, resetAll } = useStore();
  const ui = useUI();
  const fileRef = useRef(null);
  const s = state.settings;
  const bytes = (() => {
    try {
      return (localStorage.getItem(STORAGE_KEY) || '').length * 2;
    } catch {
      return 0;
    }
  })();

  const onImport = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = parseBackup(await file.text());
      const ok = await ui.confirm({ title: 'Przywrócić kopię zapasową?', message: 'Obecne dane zostaną zastąpione danymi z pliku.', confirmLabel: 'Przywróć' });
      if (!ok) return;
      replaceAll(data);
      ui.toast('Przywrócono dane');
    } catch (err) {
      ui.toast(err.message, { error: true });
    }
  };

  const counts = [
    ['Treningi', state.trainings.length],
    ['Zawody', state.competitions.length],
    ['Wyniki i starty', state.results.length],
    ['Cele', state.goals.length],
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
              <input className="input" inputMode="numeric" value={s.weeklySessionsTarget || ''} placeholder="0" onChange={(e) => updateSettings({ weeklySessionsTarget: Math.max(0, Math.min(40, parseInt(e.target.value, 10) || 0)) })} />
            </div>
          </div>
        </List>

        <List header="Eksport danych" footer="Kopia JSON zawiera wszystkie dane i można ją przywrócić. Pliki CSV otworzysz w Excelu lub Numbers." style={{ '--i': 2 }}>
          <Row icon="FileJson" iconColor="var(--blue)" title="Kopia zapasowa (JSON)" onClick={() => { exportJSON(state); ui.toast('Pobrano kopię zapasową'); }} />
          <Row icon="FileSpreadsheet" iconColor="var(--green)" title="Treningi (CSV)" onClick={() => download(`swim-elite-treningi-${today()}.csv`, trainingsCSV(state), 'text/csv')} />
          <Row icon="FileSpreadsheet" iconColor="var(--pink)" title="Wyniki (CSV)" onClick={() => download(`swim-elite-wyniki-${today()}.csv`, resultsCSV(state), 'text/csv')} />
        </List>

        <List header="Zarządzanie danymi" footer={`Dane są zapisywane lokalnie w tej przeglądarce (${formatNumber(bytes / 1024, 0)} KB). Aplikacja jest przygotowana do podłączenia konta i synchronizacji w chmurze.`} style={{ '--i': 3 }}>
          {counts.map(([l, n]) => (
            <Row key={l} title={l} value={n} />
          ))}
          <Row icon="Upload" iconColor="var(--indigo)" title="Przywróć z kopii (JSON)" onClick={() => fileRef.current?.click()} />
          <Row
            icon="Sparkles"
            iconColor="var(--orange)"
            title="Wczytaj dane przykładowe"
            subtitle="Pokazowy sezon – zastępuje obecne dane"
            onClick={async () => {
              if (await ui.confirm({ title: 'Wczytać dane przykładowe?', message: 'Obecne dane zostaną zastąpione. Zrób wcześniej kopię, jeśli chcesz je zachować.', confirmLabel: 'Wczytaj' })) {
                replaceAll(createDemoState(state.profile));
                ui.toast('Wczytano dane przykładowe');
              }
            }}
          />
          <Row
            className="danger"
            title="Usuń wszystkie dane"
            onClick={async () => {
              if (await ui.confirm({ title: 'Usunąć wszystkie dane?', message: 'Treningi, zawody, wyniki, cele i profil zostaną trwale usunięte z tego urządzenia.', confirmLabel: 'Usuń wszystko' })) {
                await resetAll();
                ui.toast('Usunięto dane');
              }
            }}
          />
        </List>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onImport} />

        <div className="about" style={{ '--i': 4 }}>
          <div className="brand-mark" style={{ margin: '0 auto 8px' }}>
            <Icon name="Waves" size={18} stroke={2.4} />
          </div>
          <b>Swim Elite Pro</b>
          <div className="t-footnote muted">Wersja 1.0 · Twoje dane zostają na tym urządzeniu</div>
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
