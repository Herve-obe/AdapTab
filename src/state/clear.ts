// Erases everything the application stored on the device (docs/SPEC.md 4.5).

import { LIBRARY_DB, useLibrary } from './library';
import { useProfile } from './profile';
import { useSettings } from './settings';
import { removeKey, STORAGE_KEYS } from './storage';

export { LIBRARY_DB };

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      const request = indexedDB.deleteDatabase(name);
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
      request.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

/** Profile, settings, favourites and the library of recent files. The first launch assistant comes back. */
export async function clearAllLocalData(): Promise<void> {
  removeKey(STORAGE_KEYS.favourites);
  useSettings.getState().reset();
  await deleteDatabase(LIBRARY_DB);
  await useLibrary.getState().refresh();
  useProfile.getState().reset();
}
