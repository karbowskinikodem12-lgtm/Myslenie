import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { reducer } from './reducer.js';
import { createEmptyState, normalizeState } from './schema.js';
import { createDefaultAdapter } from './storage.js';
import { uid } from '../lib/id.js';

const StoreContext = createContext(null);

export function StoreProvider({ adapter: adapterProp, children }) {
  const adapter = useMemo(() => adapterProp ?? createDefaultAdapter(), [adapterProp]);
  const [state, dispatch] = useReducer(reducer, null, createEmptyState);
  const [ready, setReady] = useState(false);
  const [saveError, setSaveError] = useState('');
  const fromOutside = useRef(false);

  // Load once.
  useEffect(() => {
    let alive = true;
    adapter.load().then((loaded) => {
      if (!alive) return;
      if (loaded) dispatch({ type: 'hydrate', state: loaded });
      setReady(true);
    });
    const unsub = adapter.subscribe((external) => {
      fromOutside.current = true;
      dispatch({ type: 'hydrate', state: external });
    });
    return () => {
      alive = false;
      unsub();
    };
  }, [adapter]);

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

  const api = useMemo(
    () => ({
      save(collection, item) {
        const withId = item.id ? item : { ...item, id: uid(collection.slice(0, 3)) };
        dispatch({ type: 'upsert', collection, item: withId });
        return withId;
      },
      saveMany(collection, items) {
        const withIds = items.map((it) => (it.id ? it : { ...it, id: uid(collection.slice(0, 3)) }));
        dispatch({ type: 'upsertMany', collection, items: withIds });
        return withIds;
      },
      remove(collection, id) {
        dispatch({ type: 'remove', collection, id });
      },
      updateProfile(patch) {
        dispatch({ type: 'profile', patch });
      },
      updateSettings(patch) {
        dispatch({ type: 'settings', patch });
      },
      replaceAll(next) {
        dispatch({ type: 'replace', state: normalizeState(next) });
      },
      async resetAll() {
        await adapter.clear();
        dispatch({ type: 'replace', state: createEmptyState() });
      },
    }),
    [adapter],
  );

  const value = useMemo(() => ({ state, ready, saveError, ...api }), [state, ready, saveError, api]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore musi być użyte wewnątrz StoreProvider');
  return ctx;
}

/** Memoised selector helper. */
export function useSelector(fn, deps = []) {
  const { state } = useStore();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => fn(state), [state, ...deps]);
}

export function useStableCallback(fn) {
  const ref = useRef(fn);
  ref.current = fn;
  return useCallback((...a) => ref.current(...a), []);
}
