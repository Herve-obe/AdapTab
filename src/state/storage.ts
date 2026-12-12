// Protected access to localStorage (docs/SPEC.md section 9.3): when storage is
// unavailable the application runs with the default values.

export function readJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as T);
  } catch {
    return null;
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the session keeps working in memory.
  }
}

export function removeKey(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Nothing to do.
  }
}

export const STORAGE_KEYS = {
  profile: 'adaptab.profile.v1',
  settings: 'adaptab.settings.v1',
  favourites: 'adaptab.favourites.v1',
} as const;
