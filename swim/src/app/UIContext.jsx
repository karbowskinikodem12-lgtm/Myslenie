import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { ActionSheet } from '../components/Sheet.jsx';
import { Icon } from '../components/Icon.jsx';

const UICtx = createContext(null);

/**
 * App-wide UI services: toasts, confirmations, action sheets and editor sheets.
 * `editors` maps an editor name to a component receiving { onClose, ...props }.
 */
export function UIProvider({ editors, children }) {
  const [toasts, setToasts] = useState([]);
  const [stack, setStack] = useState([]);
  const [sheet, setSheet] = useState(null);
  const seq = useRef(0);

  const toast = useCallback((text, { error = false, icon, action, onAction } = {}) => {
    const id = ++seq.current;
    setToasts((t) => [...t, { id, text, error, icon, action, onAction }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 6000 : error ? 3600 : 2200);
  }, []);

  const openEditor = useCallback((name, props = {}) => {
    const key = ++seq.current;
    setStack((s) => [...s, { key, name, props }]);
  }, []);
  const closeEditor = useCallback((key) => setStack((s) => s.filter((x) => x.key !== key)), []);

  // Closing is animated, so by the time it finishes another sheet may be open (menu › "Usuń" ›
  // confirmation). Only the sheet that asked to close is removed.
  const closeSheet = useCallback((id) => setSheet((s) => (s?.id === id ? null : s)), []);

  const confirm = useCallback(
    ({ title, message, confirmLabel = 'Usuń', destructive = true }) =>
      new Promise((resolve) => {
        let done = false;
        const id = ++seq.current;
        setSheet({
          id,
          title,
          message,
          actions: [
            {
              label: confirmLabel,
              destructive,
              onClick: () => {
                done = true;
                resolve(true);
              },
            },
          ],
          onClose: () => {
            closeSheet(id);
            if (!done) resolve(false);
          },
        });
      }),
    [closeSheet],
  );

  /** Asks for one of several options; resolves with its value, or null when cancelled. */
  const choose = useCallback(
    ({ title, message, options }) =>
      new Promise((resolve) => {
        let picked = null;
        const id = ++seq.current;
        setSheet({ id, title, message, actions: options.map((o) => ({ label: o.label, destructive: o.destructive, onClick: () => { picked = o.value; resolve(o.value); } })), onClose: () => { closeSheet(id); if (picked == null) resolve(null); } });
      }),
    [closeSheet],
  );

  const actions = useCallback(({ title, message, actions: list }) => {
    const id = ++seq.current;
    setSheet({ id, title, message, actions: list, onClose: () => closeSheet(id) });
  }, [closeSheet]);

  const value = useMemo(() => ({ toast, openEditor, confirm, choose, actions }), [toast, openEditor, confirm, choose, actions]);

  return (
    <UICtx.Provider value={value}>
      {children}
      {stack.map(({ key, name, props }) => {
        const Editor = editors[name];
        if (!Editor) return null;
        return <Editor key={key} {...props} onClose={() => closeEditor(key)} />;
      })}
      {sheet && <ActionSheet key={sheet.id} {...sheet} />}
      <div className="toast-host" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.error ? 'err' : ''}`}>
            <span style={{ color: t.error ? 'var(--red)' : 'var(--green)', display: 'inline-flex' }}>
              <Icon name={t.icon || (t.error ? 'CircleAlert' : 'CircleCheck')} size={18} stroke={2.4} />
            </span>
            {t.text}
            {t.action && (
              <button type="button" className="toast-action" onClick={() => { t.onAction?.(); setToasts((all) => all.filter((x) => x.id !== t.id)); }}>
                {t.action}
              </button>
            )}
          </div>
        ))}
      </div>
    </UICtx.Provider>
  );
}

export function useUI() {
  const ctx = useContext(UICtx);
  if (!ctx) throw new Error('useUI poza UIProvider');
  return ctx;
}
