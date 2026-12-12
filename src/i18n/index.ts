// Internationalisation (docs/SPEC.md section 9.2): no visible string lives in a
// component. The language follows the system and can be changed in Settings.

import { useCallback, useMemo } from 'react';
import type { NoteNaming } from '../engine/chords';
import { useSettings, type LanguageSetting, type NoteNamesSetting } from '../state/settings';
import { en } from './en';
import { fr } from './fr';

export type Lang = 'fr' | 'en';
export type MessageKey = keyof typeof fr;
export type MessageParams = Record<string, string | number>;
export type Translate = (key: MessageKey, params?: MessageParams) => string;

const TABLES: Record<Lang, Record<MessageKey, string>> = { fr, en };

/** Language of the system: French when the browser asks for it, English otherwise. */
export function detectLanguage(): Lang {
  try {
    const list = navigator.languages && navigator.languages.length > 0 ? navigator.languages : [navigator.language];
    for (const tag of list) {
      const code = tag.toLowerCase();
      if (code.startsWith('fr')) return 'fr';
      if (code.startsWith('en')) return 'en';
    }
  } catch {
    // No navigator: fall through.
  }
  return 'en';
}

export function resolveLanguage(setting: LanguageSetting): Lang {
  return setting === 'auto' ? detectLanguage() : setting;
}

export function resolveNaming(setting: NoteNamesSetting, lang: Lang): NoteNaming {
  if (setting === 'auto') return lang === 'fr' ? 'latin' : 'letters';
  return setting;
}

export function translate(lang: Lang, key: MessageKey, params?: MessageParams): string {
  const template = TABLES[lang][key] ?? TABLES.fr[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    params[name] === undefined ? match : String(params[name]),
  );
}

export interface I18n {
  t: Translate;
  lang: Lang;
  naming: NoteNaming;
  /** Formats a number with the conventions of the language (decimal comma in French). */
  n: (value: number, digits?: number) => string;
}

export function useI18n(): I18n {
  const language = useSettings((s) => s.language);
  const noteNames = useSettings((s) => s.noteNames);
  const lang = resolveLanguage(language);
  const t = useCallback<Translate>((key, params) => translate(lang, key, params), [lang]);
  const n = useCallback(
    (value: number, digits = 0) =>
      value.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }),
    [lang],
  );
  return useMemo(() => ({ t, lang, naming: resolveNaming(noteNames, lang), n }), [t, lang, noteNames, n]);
}
