import { useEffect, useState } from 'react';
import { useStore } from '../data/store.jsx';
import { listBackups, loadBackup } from '../data/backups.js';
import { download, parseBackup } from '../lib/exporter.js';
import { createEmptyState } from '../data/schema.js';
import { today } from '../lib/dates.js';
import { Button, List, Row } from '../components/ui.jsx';

export const backupTitle = (b) => new Date(b.at).toLocaleString('pl-PL', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

/** Shown when saved data cannot be read. Nothing is overwritten until a choice is made here. */
export function RecoveryScreen() {
  const { loadError, recover } = useStore();
  const [copies, setCopies] = useState([]);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    listBackups().then(setCopies).catch(() => {});
  }, []);
  const restore = async (getState) => {
    try {
      const state = await getState();
      if (state) await recover(state);
    } catch (e) {
      setMsg(e.message);
    }
  };
  return (
    <main className="page" style={{ maxWidth: 560, margin: '0 auto', paddingTop: 48 }}>
      <div className="stack">
        <h1 className="t-title1">Nie udało się odczytać danych</h1>
        <p className="muted">Zapis w przeglądarce jest uszkodzony. Nic nie zostało nadpisane – wybierz, co zrobić dalej.</p>
        {msg && <p style={{ color: 'var(--red)' }}>{msg}</p>}
        <List header="Kopie automatyczne" footer={copies.length ? undefined : 'Brak kopii automatycznych na tym urządzeniu.'}>
          {copies.map((b) => (
            <Row key={b.id} icon="History" iconColor="var(--blue)" title={backupTitle(b)} subtitle={`${b.label} · treningi: ${b.counts.trainings}, wyniki: ${b.counts.results}`} onClick={() => restore(() => loadBackup(b.id))} />
          ))}
        </List>
        <label className="btn tinted block">
          Przywróć z pliku JSON
          <input type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && restore(async () => parseBackup(await e.target.files[0].text()))} />
        </label>
        {loadError?.raw && (
          <Button variant="gray" className="block" onClick={() => download(`swim-elite-uszkodzone-${today()}.txt`, loadError.raw, 'text/plain')}>
            Pobierz uszkodzony zapis
          </Button>
        )}
        <Button variant="plain" className="block" onClick={() => restore(async () => createEmptyState())}>
          Zacznij od nowa (uszkodzony zapis zostanie zachowany)
        </Button>
      </div>
    </main>
  );
}
