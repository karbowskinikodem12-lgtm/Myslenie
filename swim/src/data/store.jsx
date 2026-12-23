import { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { changedRecords, reducer } from './reducer.js';
import { createEmptyState, mergeStates, normalizeState } from './schema.js';
import { createDefaultAdapter } from './storage.js';
import { backupBefore, dailyBackup } from './backups.js';
import { createDemoState } from './demo.js';
import { extendSchedule } from './schedules.js';
import { uid } from '../lib/id.js';

const StoreContext = createContext(null);

export function StoreProvider({ adapter: adapterProp, children }) {
  const adapter = useMemo(() => adapterProp ?? createDefaultAdapter(), [adapterProp]);
  const [state, dispatch] = useReducer(reducer, null, createEmptyState);
  const [ready, setReady] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [loadError, setLoadError] = useState(null);
  const fromOutside = useRef(false);
  const latest = useRef(state);
  latest.current = state;

  // Load once. When saved data cannot be read, nothing is written until the athlete decides.
  useEffect(() => {
    let alive = true;
    adapter
      .load()
      .then((loaded) => {
        if (!alive) return;
        if (loaded) {
          dispatch({ type: 'hydrate', state: loaded });
          dailyBackup(normalizeState(loaded)).catch(() => {});
          navigator.storage?.persist?.().catch(() => {});
        }
        setReady(true);
      })
      .catch((e) => alive && setLoadError(e));
    const unsub = adapter.subscribe((external) => {
      if (!!external.meta?.demo !== !!latest.current.meta.demo) return;
      fromOutside.current = true;
      dispatch({ type: 'hydrate', state: external });
    });
    return () => {
      alive = false;
      unsub();
    };
  }, [adapter]);

  // Fixed schedules reach a set number of weeks ahead: checked at start, after a change and
  // whenever the app comes back to the screen (it can stay open for days).
  useEffect(() => {
    if (!ready) return undefined;
    const extend = () => {
      if (document.hidden) return;
      let { trainings } = latest.current;
      for (const s of latest.current.schedules) {
        const r = extendSchedule(s, trainings);
        if (!r) continue;
        trainings = [...trainings, ...r.items];
        dispatch({ type: 'extendSchedule', id: s.id, ...r });
      }
    };
    extend();
    document.addEventListener('visibilitychange', extend);
    return () => document.removeEventListener('visibilitychange', extend);
  }, [ready, state.schedules]);

  // Persist every change after the initial load.
  useEffect(() => {
    if (!ready) return;
    if (fromOutside.current) {
      fromOutside.current = false;
      return;
    }
    adapter
      .save(state)
      .then(() => setSaveError(''))
      .catch((e) => setSaveError(e.message));
  }, [state, ready, adapter]);

  const api = useMemo(() => {
    const withId = (collection, item) => (item.id ? item : { ...item, id: uid(collection.slice(0, 3)) });
    /** Runs an action and returns a function that puts the affected records back. */
    const undoable = (actions) => {
      const before = latest.current;
      const after = actions.reduce(reducer, before);
      const records = changedRecords(before, after);
      const profile = before.profile !== after.profile ? before.profile : null;
      actions.forEach(dispatch);
      return () => dispatch({ type: 'restore', records, profile });
    };
    // In demo mode the athlete's own slot must not be written, so replacing is not offered.
    const ownDataOnly = () => {
      if (latest.current.meta.demo) throw new Error('Najpierw wróć do swoich danych.');
    };
    const copyFirst = async (label, skip) => {
      if (skip) return;
      try {
        await backupBefore(label, latest.current);
      } catch (cause) {
        throw Object.assign(new Error('Nie udało się zapisać kopii automatycznej.'), { cause, noCopy: true });
      }
    };
    return {
      save(collection, item) {
        const it = withId(collection, item);
        dispatch({ type: 'upsert', collection, item: it });
        return it;
      },
      saveMany(collection, items) {
        const list = items.map((it) => withId(collection, it));
        dispatch({ type: 'upsertMany', collection, items: list });
        return list;
      },
      remove: (collection, id) => undoable([{ type: 'remove', collection, id }]),
      /** Several actions as one step; returns undo for what was changed or removed. */
      apply: undoable,
      removeMany: (collection, ids) => undoable(ids.map((id) => ({ type: 'remove', collection, id }))),
      updateProfile: (patch) => dispatch({ type: 'profile', patch }),
      updateSettings: (patch) => dispatch({ type: 'settings', patch }),
      /** Replaces everything (restore from a copy). The current data is copied first. */
      async replaceAll(next, { skipCopy } = {}) {
        ownDataOnly();
        await copyFirst('Przed przywróceniem kopii', skipCopy);
        dispatch({ type: 'replace', state: normalizeState({ ...next, meta: { ...next.meta, demo: undefined } }) });
      },
      async mergeAll(next, { skipCopy } = {}) {
        ownDataOnly();
        await copyFirst('Przed scaleniem danych', skipCopy);
        dispatch({ type: 'replace', state: mergeStates(latest.current, next) });
      },
      async resetAll({ skipCopy } = {}) {
        ownDataOnly();
        await copyFirst('Przed usunięciem danych', skipCopy);
        await adapter.clear();
        dispatch({ type: 'replace', state: createEmptyState() });
      },
      /** Sample data is stored in a separate slot; the athlete's own data stays untouched. */
      enterDemo() {
        const demo = createDemoState();
        dispatch({ type: 'replace', state: { ...demo, settings: { ...demo.settings, theme: latest.current.settings.theme }, meta: { ...demo.meta, demo: true } } });
      },
      async exitDemo() {
        let own;
        try {
          own = await adapter.exitDemo();
        } catch (e) {
          // The athlete's own save is unreadable: stop saving and show the recovery screen.
          setReady(false);
          setLoadError(e);
          return;
        }
        dispatch({ type: 'replace', state: normalizeState(own) });
      },
      /** After a failed load: start from a copy, or empty. The unreadable text is kept aside. */
      async recover(next) {
        if (loadError?.raw) await adapter.setAside(loadError.raw);
        dispatch({ type: 'replace', state: normalizeState(next) });
        setLoadError(null);
        setReady(true);
      },
    };
  }, [adapter, loadError]);

  const value = useMemo(() => ({ state, ready, saveError, loadError, volatile: !!adapter.volatile, ...api }), [state, ready, saveError, loadError, adapter, api]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore musi być użyte wewnątrz StoreProvider');
  return ctx;
}
