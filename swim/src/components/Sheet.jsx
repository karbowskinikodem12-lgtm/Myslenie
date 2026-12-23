import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

let openCount = 0;
function lockScroll(on) {
  openCount += on ? 1 : -1;
  document.documentElement.style.overflow = openCount > 0 ? 'hidden' : '';
}

// Open sheets, newest last. Escape is handled only by the one on top.
const stack = [];
function useEscape(close) {
  useEffect(() => {
    const me = { close };
    stack.push(me);
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || stack.at(-1) !== me) return;
      e.preventDefault();
      close();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      stack.splice(stack.indexOf(me), 1);
      window.removeEventListener('keydown', onKey);
    };
  }, [close]);
}

/** Hook giving a closing animation before unmount. */
export function useClosable(onClose, ms = 230) {
  const [closing, setClosing] = useState(false);
  const started = useRef(false);
  const close = useCallback(() => {
    if (started.current) return;
    started.current = true;
    setClosing(true);
    setTimeout(onClose, ms);
  }, [onClose, ms]);
  return [closing, close];
}

/**
 * iOS-style modal sheet: slides up on phones, centred card on larger screens.
 * The top bar follows iOS: Cancel on the left, title, primary action on the right.
 */
export function Sheet({ title, onClose, onSave, saveLabel = 'Zapisz', saveDisabled, cancelLabel = 'Anuluj', wide, children, footer, hideCancel, dirty }) {
  const [closing, close] = useClosable(onClose);
  const [asking, setAsking] = useState(false);
  const busy = useRef(false);
  const isDirty = useRef(dirty);
  isDirty.current = dirty;
  const cancel = useCallback(() => (isDirty.current ? setAsking(true) : close()), [close]);
  useEscape(cancel);
  const [scrolled, setScrolled] = useState(false);
  const bodyRef = useRef(null);

  useEffect(() => {
    lockScroll(true);
    return () => lockScroll(false);
  }, []);

  const handleSave = async () => {
    if (busy.current) return;
    busy.current = true;
    const ok = await onSave?.();
    if (ok !== false) close();
    else busy.current = false;
  };

  return createPortal(
    <div className={`sheet-backdrop ${closing ? 'closing' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && cancel()}>
      <div className={`sheet ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-grabber" />
        <div className={`sheet-bar ${scrolled ? 'scrolled' : ''}`}>
          <div className="l">
            {!hideCancel && (
              <button type="button" className="btn plain" onClick={cancel}>
                {cancelLabel}
              </button>
            )}
          </div>
          <div className="ttl">{title}</div>
          <div className="r">
            {onSave ? (
              <button type="button" className="btn plain strong" disabled={saveDisabled} onClick={handleSave}>
                {saveLabel}
              </button>
            ) : (
              hideCancel && (
                <button type="button" className="btn plain strong" onClick={close}>
                  Gotowe
                </button>
              )
            )}
          </div>
        </div>
        <div className="sheet-body" ref={bodyRef} onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 4)}>
          {typeof children === 'function' ? children({ close }) : children}
          {footer}
        </div>
      </div>
      {asking && <ActionSheet title="Odrzucić zmiany?" message="Wpisane dane nie zostały zapisane." actions={[{ label: 'Odrzuć zmiany', destructive: true, onClick: close }]} cancelLabel="Wróć do edycji" onClose={() => setAsking(false)} />}
    </div>,
    document.body,
  );
}

/** iOS action sheet for confirmations and choices. */
export function ActionSheet({ title, message, actions, onClose, cancelLabel = 'Anuluj' }) {
  const [closing, close] = useClosable(onClose, 200);
  useEscape(close);
  useEffect(() => {
    lockScroll(true);
    return () => lockScroll(false);
  }, []);
  return createPortal(
    <div className={`sheet-backdrop ${closing ? 'closing' : ''}`} style={{ zIndex: 110 }} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="action-sheet" role="alertdialog" aria-label={title} style={closing ? { animation: 'sheet-up .2s var(--ease) reverse both' } : undefined}>
        <div className="group">
          {(title || message) && (
            <div className="msg">
              {title && <b>{title}</b>}
              {message}
            </div>
          )}
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              className={a.destructive ? 'destructive' : ''}
              onClick={() => {
                a.onClick?.();
                close();
              }}
            >
              {a.label}
            </button>
          ))}
        </div>
        <button type="button" className="cancel" onClick={close}>
          {cancelLabel}
        </button>
      </div>
    </div>,
    document.body,
  );
}
