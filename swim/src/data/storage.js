// Storage adapters. The app talks only to this interface:
//   load(): Promise<state|null>   save(state): Promise<void>   clear(): Promise<void>
//   exitDemo(): Promise<state|null>
//   subscribe(cb): unsubscribe   – notified when data changes elsewhere (other tab / cloud)
// A future CloudSyncAdapter (account + server sync) can implement the same methods;
// records already carry id / createdAt / updatedAt and deletions are kept as tombstones
// in meta.deleted, which is what a merge-based sync needs.

export const STORAGE_KEY = 'swimelite:v1';
// Sample data lives in its own slot, so it can never replace the athlete's records.
export const DEMO_KEY = 'swimelite:demo';
const MODE_KEY = 'swimelite:mode';

/** Saved data exists but cannot be read. `raw` is the untouched text, for recovery. */
export class StorageCorruptError extends Error {
  constructor(raw) {
    super('Zapisanych danych nie da się odczytać.');
    this.name = 'StorageCorruptError';
    this.raw = raw;
  }
}

export class LocalStorageAdapter {
  constructor(key = STORAGE_KEY, demoKey = DEMO_KEY) {
    this.key = key;
    this.demoKey = demoKey;
  }

  async load() {
    if (localStorage.getItem(MODE_KEY) === 'demo') {
      try {
        const demo = JSON.parse(localStorage.getItem(this.demoKey));
        if (demo) return demo;
      } catch {
        /* sample data is disposable: fall through to the real data */
      }
      localStorage.removeItem(MODE_KEY);
    }
    return this.read();
  }

  read() {
    const raw = localStorage.getItem(this.key);
    if (!raw) return null;
    try {
      const data = JSON.parse(raw);
      if (data && typeof data === 'object') return data;
    } catch {
      /* reported below */
    }
    throw new StorageCorruptError(raw);
  }

  async save(state) {
    const demo = !!state.meta?.demo;
    try {
      localStorage.setItem(demo ? this.demoKey : this.key, JSON.stringify(state));
      if (demo) localStorage.setItem(MODE_KEY, 'demo');
    } catch (e) {
      // Most likely the quota is exhausted (large profile photo).
      throw new Error('Ostatnia zmiana nie została zapisana – brak miejsca w pamięci przeglądarki. Pobierz kopię zapasową w Ustawieniach i usuń zdjęcie profilowe.');
    }
  }

  async exitDemo() {
    localStorage.removeItem(MODE_KEY);
    localStorage.removeItem(this.demoKey);
    return this.read();
  }

  /** Keeps the unreadable text aside before the app starts writing again. */
  async setAside(raw) {
    localStorage.setItem(`${this.key}:uszkodzone`, raw);
    localStorage.removeItem(this.key);
  }

  async clear() {
    localStorage.removeItem(this.key);
  }

  subscribe(cb) {
    const handler = (e) => {
      if ((e.key === this.key || e.key === this.demoKey) && e.newValue) {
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
    this.demo = null;
    this.volatile = true;
  }
  async load() {
    return this.data ? structuredClone(this.data) : null;
  }
  async save(state) {
    if (state.meta?.demo) this.demo = structuredClone(state);
    else this.data = structuredClone(state);
  }
  async exitDemo() {
    this.demo = null;
    return this.load();
  }
  async setAside() {}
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
