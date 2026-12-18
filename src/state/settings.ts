// Application settings (docs/SPEC.md sections 4.5 and 9.3).

import { create } from 'zustand';
import { sanitizeCustomTuning } from '../audio/custom-tuning';
import { sanitizeChannel } from '../audio/input-channel';
import { defaultPreset, INSTRUMENT_IDS, type InstrumentId } from '../engine/instruments';
import { readJson, removeKey, STORAGE_KEYS, writeJson } from './storage';

export type LanguageSetting = 'auto' | 'fr' | 'en';
export type ThemeSetting = 'system' | 'light' | 'dark';
export type NoteNamesSetting = 'auto' | 'latin' | 'letters';
/** What the Adapt tab draws: the original, the adapted tablature with its changes marked, the adapted one alone, or both versions. */
export type ScoreViewSetting = 'original' | 'changes' | 'adapted' | 'both';
/** Custom tuning of the tuner for each instrument: MIDI notes, string 1 (highest) first. */
export type CustomTunings = Partial<Record<InstrumentId, number[]>>;

export interface Settings {
  language: LanguageSetting;
  theme: ThemeSetting;
  /** Concert pitch in hertz, 415 to 466. */
  a4: number;
  /** Chosen audio input device, null for the system default. */
  audioInputId: string | null;
  /** Channel of the audio input that feeds the tuner, from 0; null for the default behaviour. */
  audioInputChannel: number | null;
  noteNames: NoteNamesSetting;
  customTunings: CustomTunings;
  scoreView: ScoreViewSetting;
}

export interface SettingsState extends Settings {
  update: (patch: Partial<Settings>) => void;
  reset: () => void;
}

export const DEFAULT_SETTINGS: Settings = {
  language: 'auto',
  theme: 'system',
  a4: 440,
  audioInputId: null,
  audioInputChannel: null,
  noteNames: 'auto',
  customTunings: {},
  scoreView: 'changes',
};

export const A4_MIN = 415;
export const A4_MAX = 466;

/** Keeps the custom tunings that fit their instrument; a damaged one falls back on the standard tuning. */
function sanitizeCustomTunings(stored: unknown): CustomTunings {
  const tunings: CustomTunings = {};
  if (!stored || typeof stored !== 'object') return tunings;
  const entries = stored as Record<string, unknown>;
  for (const id of INSTRUMENT_IDS) {
    const tuning = sanitizeCustomTuning(entries[id], defaultPreset(id).tuning);
    if (tuning) tunings[id] = tuning;
  }
  return tunings;
}

function sanitize(stored: Partial<Settings> | null): Settings {
  const s = stored && typeof stored === 'object' ? stored : {};
  const a4 = typeof s.a4 === 'number' && s.a4 >= A4_MIN && s.a4 <= A4_MAX ? Math.round(s.a4) : 440;
  return {
    language: s.language === 'fr' || s.language === 'en' ? s.language : 'auto',
    theme: s.theme === 'light' || s.theme === 'dark' ? s.theme : 'system',
    a4,
    audioInputId: typeof s.audioInputId === 'string' ? s.audioInputId : null,
    audioInputChannel: sanitizeChannel(s.audioInputChannel),
    noteNames: s.noteNames === 'latin' || s.noteNames === 'letters' ? s.noteNames : 'auto',
    customTunings: sanitizeCustomTunings(s.customTunings),
    scoreView: s.scoreView === 'original' || s.scoreView === 'adapted' || s.scoreView === 'both' ? s.scoreView : 'changes',
  };
}

function snapshot(s: SettingsState): Settings {
  return {
    language: s.language,
    theme: s.theme,
    a4: s.a4,
    audioInputId: s.audioInputId,
    audioInputChannel: s.audioInputChannel,
    noteNames: s.noteNames,
    customTunings: s.customTunings,
    scoreView: s.scoreView,
  };
}

export const useSettings = create<SettingsState>((set, get) => ({
  ...sanitize(readJson<Partial<Settings>>(STORAGE_KEYS.settings)),
  update: (patch) => {
    set((s) => {
      const next = sanitize({ ...snapshot(s), ...patch });
      // Same object while the tunings are untouched: the tuner does not restart its measure.
      return patch.customTunings === undefined ? { ...next, customTunings: s.customTunings } : next;
    });
    writeJson(STORAGE_KEYS.settings, snapshot(get()));
  },
  reset: () => {
    removeKey(STORAGE_KEYS.settings);
    set({ ...DEFAULT_SETTINGS });
  },
}));
