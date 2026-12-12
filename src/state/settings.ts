// Application settings (docs/SPEC.md sections 4.5 and 9.3).

import { create } from 'zustand';
import { readJson, removeKey, STORAGE_KEYS, writeJson } from './storage';

export type LanguageSetting = 'auto' | 'fr' | 'en';
export type ThemeSetting = 'system' | 'light' | 'dark';
export type NoteNamesSetting = 'auto' | 'latin' | 'letters';

export interface Settings {
  language: LanguageSetting;
  theme: ThemeSetting;
  /** Concert pitch in hertz, 415 to 466. */
  a4: number;
  /** Chosen audio input device, null for the system default. */
  audioInputId: string | null;
  noteNames: NoteNamesSetting;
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
  noteNames: 'auto',
};

export const A4_MIN = 415;
export const A4_MAX = 466;

function sanitize(stored: Partial<Settings> | null): Settings {
  const s = stored && typeof stored === 'object' ? stored : {};
  const a4 = typeof s.a4 === 'number' && s.a4 >= A4_MIN && s.a4 <= A4_MAX ? Math.round(s.a4) : 440;
  return {
    language: s.language === 'fr' || s.language === 'en' ? s.language : 'auto',
    theme: s.theme === 'light' || s.theme === 'dark' ? s.theme : 'system',
    a4,
    audioInputId: typeof s.audioInputId === 'string' ? s.audioInputId : null,
    noteNames: s.noteNames === 'latin' || s.noteNames === 'letters' ? s.noteNames : 'auto',
  };
}

function snapshot(s: SettingsState): Settings {
  return { language: s.language, theme: s.theme, a4: s.a4, audioInputId: s.audioInputId, noteNames: s.noteNames };
}

export const useSettings = create<SettingsState>((set, get) => ({
  ...sanitize(readJson<Partial<Settings>>(STORAGE_KEYS.settings)),
  update: (patch) => {
    set((s) => sanitize({ ...snapshot(s), ...patch }));
    writeJson(STORAGE_KEYS.settings, snapshot(get()));
  },
  reset: () => {
    removeKey(STORAGE_KEYS.settings);
    set({ ...DEFAULT_SETTINGS });
  },
}));
