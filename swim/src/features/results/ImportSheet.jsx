import { useMemo, useState } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Sheet } from '../../components/Sheet.jsx';
import { FBlock, FGroup, FRow, SelectField } from '../../components/Form.jsx';
import { Button, List, Notice, Row, Segmented } from '../../components/ui.jsx';
import { Icon } from '../../components/Icon.jsx';
import { eventName } from '../../data/constants.js';
import { allEvents } from '../../data/schema.js';
import { htmlToLines, planImport, readResults, textToLines } from '../../lib/swimrankings.js';
import { formatDate, plural } from '../../lib/dates.js';
import { formatSwimTime } from '../../lib/time.js';

const resultsWord = (n) => `${n} ${plural(n, ['wynik', 'wyniki', 'wyników'])}`;
const quality = (f) => f.results.length * 10 + f.results.filter((r) => r.stroke && r.pool).length;

/** Results pasted from a SwimRankings profile: paste, check the list, add. */
export function ImportSheet({ onClose }) {
  const { state, apply, removeMany } = useStore();
  const ui = useUI();
  const [found, setFound] = useState(null);
  const [missing, setMissing] = useState({ eventId: '', pool: null });
  const [off, setOff] = useState(() => new Set());

  const read = (html, text) => {
    const options = [html && htmlToLines(html), text && textToLines(text)].filter(Boolean).map((l) => readResults(l));
    if (!options.length) return;
    setOff(new Set());
    setMissing({ eventId: '', pool: null });
    setFound(options.find((o) => o.pdf) ?? options.reduce((a, b) => (quality(b) > quality(a) ? b : a)));
  };
  const fromClipboard = async () => {
    try {
      const data = { html: '', text: '' };
      for (const item of await navigator.clipboard.read()) {
        if (item.types.includes('text/html')) data.html += await (await item.getType('text/html')).text();
        if (item.types.includes('text/plain')) data.text += await (await item.getType('text/plain')).text();
      }
      if (data.html || data.text) read(data.html, data.text);
      else ui.toast('Schowek jest pusty', { error: true });
    } catch {
      ui.toast('Brak dostępu do schowka. Wklej ręcznie w pole poniżej.', { error: true });
    }
  };

  const plan = useMemo(() => (found ? planImport(state, found.results, missing) : null), [state, found, missing]);
  const rows = plan?.rows ?? [];
  const addable = rows.map((r, i) => ({ ...r, i })).filter((r) => r.item);
  const chosen = addable.filter((r) => !off.has(r.i));
  const saved = rows.filter((r) => r.status === 'saved').length;
  const noEvent = found?.results.some((r) => !r.stroke);
  const noPool = found?.results.some((r) => !r.pool);
  const incomplete = rows.filter((r) => r.status === 'incomplete').length;
  const left = found && [found.laps && `międzyczasy: ${found.laps}`, found.relays && `sztafety: ${found.relays}`, found.unclear && `nieczytelne: ${found.unclear}`].filter(Boolean).join(', ');

  const toggle = (i) => setOff((s) => {
    const n = new Set(s);
    if (!n.delete(i)) n.add(i);
    return n;
  });

  const onSave = () => {
    const used = new Set(chosen.map((r) => r.event.id));
    const events = plan.customEvents.filter((e) => used.has(e.id));
    const undo = apply([
      { type: 'upsertMany', collection: 'customEvents', items: events },
      { type: 'upsertMany', collection: 'results', items: chosen.map((r) => r.item) },
    ]);
    ui.toast(`Dodano ${resultsWord(chosen.length)}`, {
      action: 'Cofnij',
      onAction: () => {
        removeMany('results', chosen.filter((r) => r.status === 'new').map((r) => r.item.id));
        removeMany('customEvents', events.map((e) => e.id));
        undo();
      },
    });
    return true;
  };

  return (
    <Sheet title="Import ze SwimRankings" onClose={onClose} onSave={onSave} saveLabel={chosen.length ? `Dodaj ${chosen.length}` : 'Dodaj'} saveDisabled={!chosen.length} dirty={chosen.length > 0}>
      {!found?.results.length ? (
        <>
          <ol className="steps">
            <li>
              Otwórz <a href="https://www.swimrankings.net/" target="_blank" rel="noreferrer">swimrankings.net</a> i swój profil. Strona może poprosić o darmowe konto.
            </li>
            <li>
              Skopiuj tabelę z wynikami albo całą stronę. Na komputerze: <b>Ctrl+A</b>, <b>Ctrl+C</b> (Mac: <b>⌘A</b>, <b>⌘C</b>). Na telefonie: przytrzymaj nazwę pierwszej konkurencji, przeciągnij zaznaczenie do końca tabeli i wybierz <b>Kopiuj</b>.
            </li>
            <li>Wróć tutaj i wklej. Zanim cokolwiek się zapisze, zobaczysz listę wyników.</li>
          </ol>
          <Button className="block" icon="Copy" onClick={fromClipboard}>
            Wklej ze schowka
          </Button>
          <FGroup title="Albo wklej tutaj" note="Profil pokazuje tylko najlepsze czasy. Aby dodać wszystkie starty w konkurencji, otwórz ją na swoim profilu i skopiuj tamtą stronę.">
            <FBlock>
              <textarea
                className="textarea"
                rows={4}
                aria-label="Skopiowana strona"
                placeholder="Przytrzymaj i wybierz Wklej"
                value=""
                onChange={(e) => read('', e.target.value)}
                onPaste={(e) => {
                  e.preventDefault();
                  read(e.clipboardData.getData('text/html'), e.clipboardData.getData('text/plain'));
                }}
              />
            </FBlock>
          </FGroup>
          {found && (
            <div style={{ marginTop: 14 }}>
              <Notice icon="CircleAlert" color="var(--orange)" title={found.pdf ? 'To jest wydruk PDF' : 'Nie znaleziono wyników'} text={found.pdf ? 'W skopiowanym PDF kolumny się mieszają i czasy tracą konkurencje. Skopiuj tabelę bezpośrednio ze strony profilu, nie z PDF.' : `Skopiuj tabelę razem z czasami i datami. Strona powinna być po angielsku, polsku lub niemiecku.${left ? ` Pominięto: ${left}.` : ''}`} />
            </div>
          )}
        </>
      ) : (
        <>
          <p className="t-subhead" style={{ margin: '4px 4px 0' }}>
            Znaleziono {resultsWord(rows.length)}.{saved > 0 && ` Już zapisane: ${saved}.`}
            {left && ` Pominięto: ${left}.`}
          </p>
          {(noEvent || noPool) && (
            <FGroup title="Uzupełnij" note="Tego nie było w skopiowanym fragmencie. Wybór dotyczy wszystkich wyników, którym tego brakuje.">
              {noEvent && <SelectField label="Konkurencja" placeholder="Wybierz" options={allEvents(state).map((e) => ({ value: e.id, label: eventName(e) }))} value={missing.eventId} onChange={(e) => setMissing({ ...missing, eventId: e.target.value })} />}
              {noPool && (
                <FRow label="Basen">
                  <Segmented value={missing.pool} onChange={(pool) => setMissing({ ...missing, pool })} options={[{ value: 25, label: '25 m' }, { value: 50, label: '50 m' }]} style={{ width: 150 }} />
                </FRow>
              )}
            </FGroup>
          )}
          {addable.length > 0 && (
            <div style={{ marginTop: 18 }}>
              <List header={`Do dodania: ${chosen.length}`} footer="Dotknij wyniku, aby go pominąć.">
                {addable.map((r) => (
                  <Row
                    key={r.i}
                    aria-pressed={!off.has(r.i)}
                    chevron={false}
                    onClick={() => toggle(r.i)}
                    iconNode={
                      <span style={{ color: off.has(r.i) ? 'var(--label-3)' : 'var(--blue)', display: 'flex' }}>
                        <Icon name={off.has(r.i) ? 'Circle' : 'CircleCheck'} size={22} />
                      </span>
                    }
                    title={eventName(r.event)}
                    subtitle={[`${r.pool} m`, formatDate(r.date, 'medium'), r.status === 'start' ? 'uzupełni zaplanowany start' : r.meet || r.city].filter(Boolean).join(' · ')}
                    value={formatSwimTime(r.timeMs)}
                  />
                ))}
              </List>
            </div>
          )}
          {!addable.length && !incomplete && (
            <div style={{ marginTop: 14 }}>
              <Notice icon="CircleCheck" color="var(--green)" title="Wszystko już masz" text="Każdy z tych wyników jest zapisany w aplikacji." />
            </div>
          )}
          <Button variant="plain" className="block" style={{ marginTop: 14 }} onClick={() => setFound(null)}>
            Wklej inną stronę
          </Button>
        </>
      )}
    </Sheet>
  );
}
