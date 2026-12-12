// Library of recent files kept on the device (docs/SPEC.md sections 4.2 and
// 9.3, priority 2): the original file, the chosen level, the locked placements
// and the date. The adapted version is computed again from these when a file
// is opened from the list. Every access is protected: a browser without
// IndexedDB simply has no list.

import { create } from 'zustand';
import type { AdaptLevel, Placement } from '../engine/types';

export const LIBRARY_DB = 'adaptab-library';
const STORE = 'files';
/** Number of files kept; the oldest one leaves when a new one comes in. */
export const LIBRARY_LIMIT = 10;
/** Larger originals are opened as usual but not kept, in bytes. */
export const LIBRARY_MAX_BYTES = 5_000_000;

export interface LibraryEntry {
  id: string;
  /** File name, or the generic name of a pasted text. */
  name: string;
  title: string;
  /** Original content: the bytes of a file, or a pasted text. */
  bytes?: Uint8Array;
  text?: string;
  level: AdaptLevel;
  trackIndex: number;
  locks: Record<string, Placement>;
  /** Last opening, in milliseconds since 1970. */
  date: number;
}

/** What the list shows: an entry without its content. */
export type LibrarySummary = Omit<LibraryEntry, 'bytes' | 'text'>;

/** Identifier of a content: its name and a hash of its bytes (FNV-1a, 32 bits). */
export function libraryId(name: string, content: Uint8Array | string): string {
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193);
  }
  return `${name}:${bytes.length}:${(hash >>> 0).toString(16)}`;
}

/** Entries to delete so that the newest `limit` remain. */
export function overflowIds(entries: Array<Pick<LibraryEntry, 'id' | 'date'>>, limit = LIBRARY_LIMIT): string[] {
  return entries
    .slice()
    .sort((a, b) => b.date - a.date)
    .slice(limit)
    .map((entry) => entry.id);
}

function openDatabase(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(LIBRARY_DB, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/** Runs one request in a transaction; resolves to null when anything fails. */
async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  const db = await openDatabase();
  if (!db) return null;
  return new Promise<T | null>((resolve) => {
    try {
      const transaction = db.transaction(STORE, mode);
      const request = work(transaction.objectStore(STORE));
      let value: T | null = null;
      request.onsuccess = () => {
        value = request.result;
      };
      transaction.oncomplete = () => {
        db.close();
        resolve(value);
      };
      const fail = (): void => {
        db.close();
        resolve(null);
      };
      transaction.onerror = fail;
      transaction.onabort = fail;
    } catch {
      db.close();
      resolve(null);
    }
  });
}

function summary(entry: LibraryEntry): LibrarySummary {
  return { id: entry.id, name: entry.name, title: entry.title, level: entry.level, trackIndex: entry.trackIndex, locks: entry.locks, date: entry.date };
}

async function readAll(): Promise<LibraryEntry[]> {
  return (await run<LibraryEntry[]>('readonly', (store) => store.getAll() as IDBRequest<LibraryEntry[]>)) ?? [];
}

export function loadEntry(id: string): Promise<LibraryEntry | null> {
  return run<LibraryEntry | undefined>('readonly', (store) => store.get(id) as IDBRequest<LibraryEntry | undefined>).then((entry) => entry ?? null);
}

interface LibraryState {
  entries: LibrarySummary[];
  refresh: () => Promise<void>;
  /** Adds or updates a file, then drops the oldest ones beyond the limit. */
  save: (entry: LibraryEntry) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

export const useLibrary = create<LibraryState>((set, get) => ({
  entries: [],

  async refresh() {
    const all = await readAll();
    set({ entries: all.map(summary).sort((a, b) => b.date - a.date) });
  },

  async save(entry) {
    const size = entry.bytes ? entry.bytes.length : (entry.text ?? '').length;
    if (size > LIBRARY_MAX_BYTES) return;
    await run('readwrite', (store) => store.put(entry));
    for (const id of overflowIds(await readAll())) await run('readwrite', (store) => store.delete(id));
    await get().refresh();
  },

  async remove(id) {
    await run('readwrite', (store) => store.delete(id));
    await get().refresh();
  },
}));
