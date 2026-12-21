// Storage adapters. The app talks only to this interface:
//   load(): Promise<state|null>   save(state): Promise<void>   clear(): Promise<void>
//   subscribe(cb): unsubscribe   – notified when data changes elsewhere (other tab / cloud)
// A future CloudSyncAdapter (account + server sync) can implement the same methods;
// records already carry id / createdAt / updatedAt and deletions are kept as tombstones
// in meta.deleted, which is what a merge-based sync needs.

export const STORAGE_KEY = 'swimelite:v1';

export class LocalStorageAdapter {
  constructor(key = STORAGE_KEY) {
    this.key = key;
  }

  async load() {
    try {
      const raw = localStorage.getItem(this.key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      console.error('Nie udało się odczytać danych', e);
      return null;
    }
  }

  async save(state) {
    try {
      localStorage.setItem(this.key, JSON.stringify(state));
    } catch (e) {
      // Most likely the quota is exhausted (large profile photo).
      throw new Error('Brak miejsca w pamięci przeglądarki. Usuń zdjęcie profilowe lub wyeksportuj i wyczyść dane.');
    }
  }

  async clear() {
    localStorage.removeItem(this.key);
  }

  subscribe(cb) {
    const handler = (e) => {
      if (e.key === this.key && e.newValue) {
        try {
          cb(JSON.parse(e.newValue));
        } catch {
          /* ignore malformed */
        }
      }
    };
    window.addEventListener('storage', handler);
    return () => window.removeEventListener('storage', handler);
  }
}

/** In-memory adapter, used by tests and as a fallback when localStorage is unavailable. */
export class MemoryAdapter {
  constructor(initial = null) {
    this.data = initial;
  }
  async load() {
    return this.data ? structuredClone(this.data) : null;
  }
  async save(state) {
    this.data = structuredClone(state);
  }
  async clear() {
    this.data = null;
  }
  subscribe() {
    return () => {};
  }
}

export function createDefaultAdapter() {
  try {
    const k = '__swimelite_probe__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return new LocalStorageAdapter();
  } catch {
    return new MemoryAdapter();
  }
}
