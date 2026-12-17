// Hand profile (docs/SPEC.md section 4.1), saved locally and applied everywhere.

import { create } from 'zustand';
import type { Finger, HandProfile } from '../engine/types';
import type { InstrumentId } from '../engine/instruments';
import { readJson, removeKey, STORAGE_KEYS, writeJson } from './storage';

export interface ProfileState {
  profile: HandProfile;
  defaultInstrument: InstrumentId;
  /** True once the first launch assistant is done. */
  onboarded: boolean;
  setProfile: (patch: Partial<HandProfile>) => void;
  toggleFinger: (finger: Finger) => void;
  setDefaultInstrument: (id: InstrumentId) => void;
  completeOnboarding: () => void;
  reset: () => void;
}

export const DEFAULT_PROFILE: HandProfile = {
  frettingHand: 'left',
  unavailable: [],
  thumbOver: false,
  handSize: 'M',
};

interface Stored {
  profile: HandProfile;
  defaultInstrument: InstrumentId;
  onboarded: boolean;
}

function sanitize(stored: Stored | null): Stored {
  const base: Stored = { profile: { ...DEFAULT_PROFILE }, defaultInstrument: 'guitar6', onboarded: false };
  if (!stored || typeof stored !== 'object' || !stored.profile) return base;
  const p = stored.profile;
  const unavailable = Array.isArray(p.unavailable)
    ? ([...new Set(p.unavailable)].filter((f) => f === 1 || f === 2 || f === 3 || f === 4) as Finger[])
    : [];
  return {
    profile: {
      frettingHand: p.frettingHand === 'right' ? 'right' : 'left',
      // At least one finger stays available.
      unavailable: unavailable.length >= 4 ? [] : unavailable.sort(),
      thumbOver: p.thumbOver === true,
      handSize: p.handSize === 'S' || p.handSize === 'L' ? p.handSize : 'M',
    },
    defaultInstrument: ['guitar6', 'guitar7', 'bass4', 'bass5'].includes(stored.defaultInstrument)
      ? stored.defaultInstrument
      : 'guitar6',
    onboarded: stored.onboarded === true,
  };
}

function persist(state: ProfileState): void {
  writeJson(STORAGE_KEYS.profile, {
    profile: state.profile,
    defaultInstrument: state.defaultInstrument,
    onboarded: state.onboarded,
  });
}

export const useProfile = create<ProfileState>((set, get) => ({
  ...sanitize(readJson<Stored>(STORAGE_KEYS.profile)),
  setProfile: (patch) => {
    set((s) => ({ profile: { ...s.profile, ...patch } }));
    persist(get());
  },
  toggleFinger: (finger) => {
    if (finger === 0) return;
    set((s) => {
      const has = s.profile.unavailable.includes(finger);
      const next = has ? s.profile.unavailable.filter((f) => f !== finger) : [...s.profile.unavailable, finger].sort();
      // Never the four fingers at once.
      if (next.length >= 4) return s;
      return { profile: { ...s.profile, unavailable: next } };
    });
    persist(get());
  },
  setDefaultInstrument: (id) => {
    set({ defaultInstrument: id });
    persist(get());
  },
  completeOnboarding: () => {
    set({ onboarded: true });
    persist(get());
  },
  reset: () => {
    removeKey(STORAGE_KEYS.profile);
    set({ profile: { ...DEFAULT_PROFILE }, defaultInstrument: 'guitar6', onboarded: false });
  },
}));
