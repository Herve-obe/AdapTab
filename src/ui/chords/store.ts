// State of the chords tab. The selection lives for the session, so that it is
// found again when coming back from another tab; favourites are stored on the
// device (docs/SPEC.md sections 8.4 and 9.3).

import { create } from 'zustand';
import { CHORD_TYPES } from '../../engine/chords';
import { TUNING_PRESETS, defaultPreset, type InstrumentId } from '../../engine/instruments';
import { useProfile } from '../../state/profile';
import { readJson, STORAGE_KEYS, writeJson } from '../../state/storage';

export type LabelMode = 'notes' | 'degrees';

export interface Favourite {
  /** Identifier of a tuning preset. */
  tuning: string;
  root: number;
  type: string;
  bass: number | null;
  inversions: boolean;
  /** Fret of each string from the lowest to the highest; null = muted. */
  frets: Array<number | null>;
}

export const FAVOURITES_LIMIT = 24;

export function favouriteKey(f: Favourite): string {
  return `${f.tuning}|${f.root}|${f.type}|${f.bass ?? ''}|${f.frets.map((x) => (x === null ? 'x' : x)).join('.')}`;
}

function isFavourite(value: unknown): value is Favourite {
  if (!value || typeof value !== 'object') return false;
  const f = value as Record<string, unknown>;
  return (
    typeof f.tuning === 'string' &&
    TUNING_PRESETS.some((p) => p.id === f.tuning) &&
    typeof f.root === 'number' &&
    Number.isInteger(f.root) &&
    f.root >= 0 &&
    f.root < 12 &&
    typeof f.type === 'string' &&
    CHORD_TYPES.some((c) => c.symbol === f.type) &&
    (f.bass === null || (typeof f.bass === 'number' && Number.isInteger(f.bass) && f.bass >= 0 && f.bass < 12)) &&
    typeof f.inversions === 'boolean' &&
    Array.isArray(f.frets) &&
    f.frets.every((x) => x === null || (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= 30))
  );
}

/** Favourites read from the device; anything unreadable is ignored. */
function loadFavourites(): Favourite[] {
  const stored = readJson<unknown>(STORAGE_KEYS.favourites);
  if (!Array.isArray(stored)) return [];
  const seen = new Set<string>();
  const out: Favourite[] = [];
  for (const item of stored) {
    if (!isFavourite(item)) continue;
    const key = favouriteKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= FAVOURITES_LIMIT) break;
  }
  return out;
}

export interface ChordsState {
  root: number;
  type: string;
  bass: number | null;
  /** null until the user chooses: the default instrument of the profile applies. */
  instrument: InstrumentId | null;
  /** Identifier of a tuning preset; null for the first preset of the instrument. */
  tuning: string | null;
  inversions: boolean;
  labels: LabelMode;
  /** Change to a second chord (8.4, priority 2): shown on demand, guitar only. */
  changeOn: boolean;
  secondRoot: number;
  secondType: string;
  favourites: Favourite[];
  set: (
    patch: Partial<
      Pick<ChordsState, 'root' | 'type' | 'bass' | 'inversions' | 'labels' | 'changeOn' | 'secondRoot' | 'secondType'>
    >,
  ) => void;
  setInstrument: (id: InstrumentId) => void;
  setTuning: (id: string) => void;
  toggleFavourite: (favourite: Favourite) => void;
  removeFavourite: (key: string) => void;
  showFavourite: (favourite: Favourite) => void;
}

export const useChords = create<ChordsState>((set, get) => ({
  root: 0,
  type: '',
  bass: null,
  instrument: null,
  tuning: null,
  inversions: false,
  labels: 'notes',
  changeOn: false,
  // G major: the usual neighbour of the C major the tab opens on.
  secondRoot: 7,
  secondType: '',
  favourites: loadFavourites(),
  set: (patch) => set(patch),
  setInstrument: (id) => set({ instrument: id, tuning: defaultPreset(id).id }),
  setTuning: (id) => set({ tuning: id }),
  toggleFavourite: (favourite) => {
    const key = favouriteKey(favourite);
    const current = get().favourites;
    const next = current.some((f) => favouriteKey(f) === key)
      ? current.filter((f) => favouriteKey(f) !== key)
      : [favourite, ...current].slice(0, FAVOURITES_LIMIT);
    set({ favourites: next });
    writeJson(STORAGE_KEYS.favourites, next);
  },
  removeFavourite: (key) => {
    const next = get().favourites.filter((f) => favouriteKey(f) !== key);
    set({ favourites: next });
    writeJson(STORAGE_KEYS.favourites, next);
  },
  showFavourite: (favourite) => {
    const preset = TUNING_PRESETS.find((p) => p.id === favourite.tuning);
    if (!preset) return;
    set({
      instrument: preset.instrument,
      tuning: preset.id,
      root: favourite.root,
      type: favourite.type,
      bass: favourite.bass,
      inversions: favourite.inversions || get().inversions,
    });
  },
}));

// "Erase all data" in Settings removes the stored favourites and resets the
// profile: the copy kept in memory goes with them.
useProfile.subscribe((state) => {
  if (!state.onboarded && useChords.getState().favourites.length > 0) useChords.setState({ favourites: [] });
});
