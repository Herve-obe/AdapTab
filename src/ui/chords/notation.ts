// Names, compact notation and text equivalents of the chords tab. Pure
// functions: the texts come from the translation function they receive.

import { chordType, pitchClassName, type ChordSpec, type NoteNaming } from '../../engine/chords';
import type { Finger } from '../../engine/types';
import type { Lang, Translate } from '../../i18n';

/** Compact notation, lowest string first: `x32010`, or `x-10-12-12-11-10` above fret 9. */
export function compactNotation(frets: Array<number | null>): string {
  const parts = frets.map((f) => (f === null ? 'x' : String(f)));
  return parts.join(frets.some((f) => f !== null && f > 9) ? '-' : '');
}

/** Finger numbers used by a position, ascending, joined by commas (thumb = 0). */
export function fingersUsed(fingers: Array<Finger | null>): string {
  const used = [...new Set(fingers.filter((f): f is Finger => f !== null))].sort((a, b) => a - b);
  return used.join(',');
}

/** Usual spelling of the accidentals of a chord: flats for F, B flat, E flat, C minor... */
export function prefersFlats(spec: ChordSpec): boolean {
  const intervals = chordType(spec.type)?.intervals ?? [];
  const minorThird = intervals.includes(3);
  const flatSeventh = intervals.includes(10);
  if ([3, 5, 10].includes(spec.root)) return true;
  if ([1, 8].includes(spec.root)) return !minorThird;
  if ([0, 7].includes(spec.root)) return minorThird || flatSeventh;
  if (spec.root === 2) return minorThird && flatSeventh;
  return false;
}

/** Name of a root in a selector: both spellings for the five altered notes. */
export function rootOptionLabel(pc: number, naming: NoteNaming): string {
  const sharp = pitchClassName(pc, naming, false);
  const flat = pitchClassName(pc, naming, true);
  return sharp === flat ? sharp : `${sharp} / ${flat}`;
}

/** Chord name as shown in titles: "Fa majeur", "Fam7", "Ré majeur/Fa♯". */
export function displayChordName(spec: ChordSpec, naming: NoteNaming, majorWord: string): string {
  const flats = prefersFlats(spec);
  const root = pitchClassName(spec.root, naming, flats);
  const bass = spec.bass !== undefined && spec.bass !== spec.root ? `/${pitchClassName(spec.bass, naming, flats)}` : '';
  return spec.type === '' ? `${root} ${majorWord}${bass}` : `${root}${spec.type}${bass}`;
}

const DEGREES: Record<number, string> = {
  0: '1',
  1: '♭2',
  2: '2',
  3: '♭3',
  4: '3',
  5: '4',
  6: '♭5',
  7: '5',
  8: '♯5',
  9: '6',
  10: '♭7',
  11: '7',
  13: '♭9',
  14: '9',
  15: '♯9',
  17: '11',
  21: '13',
};

/** Degree of a note in a chord: 1, ♭3, 5, ♭7, 9... */
export function degreeLabel(pitch: number, spec: ChordSpec): string {
  const offset = (((pitch - spec.root) % 12) + 12) % 12;
  if (spec.type === 'dim7' && offset === 9) return '♭♭7';
  const interval = chordType(spec.type)?.intervals.find((i) => i % 12 === offset) ?? offset;
  return DEGREES[interval] ?? DEGREES[offset];
}

/** Text under each string of a diagram: note names or degrees. */
export function stringLabels(
  pitches: Array<number | null>,
  spec: ChordSpec,
  mode: 'notes' | 'degrees',
  naming: NoteNaming,
): string[] {
  const flats = prefersFlats(spec);
  return pitches.map((p) => {
    if (p === null) return '';
    return mode === 'degrees' ? degreeLabel(p, spec) : pitchClassName(p, naming, flats);
  });
}

function lower(text: string, lang: Lang): string {
  return text.toLocaleLowerCase(lang);
}

/** "case 3, auriculaire", "à vide", "muette": how one string is played. */
export function placeDetail(
  fret: number | null,
  finger: Finger | null,
  barre: boolean,
  t: Translate,
  lang: Lang,
  unavailable: Finger[] = [],
): string {
  if (fret === null) return lower(t('finger.muted'), lang);
  if (fret === 0) return t('fret.open');
  const parts = [t('fret.n', { n: fret })];
  if (finger !== null) {
    const name = lower(t(`finger.${finger}`), lang);
    parts.push(unavailable.includes(finger) ? `${name} (${t('chords.text.unavailable')})` : name);
  }
  if (barre) parts.push(t('chords.text.barre'));
  return parts.join(', ');
}

/**
 * Text equivalent of a chord position: each string from the lowest to the
 * highest with its fret and its finger (docs/SPEC.md sections 8.4 and 10.6).
 */
export function describeVoicing(
  voicing: { frets: Array<number | null>; fingers: Array<Finger | null>; barre: boolean[] },
  t: Translate,
  lang: Lang,
  unavailable: Finger[] = [],
): string {
  const strings = voicing.frets.length;
  return voicing.frets
    .map((fret, i) =>
      t('chords.text.string', {
        string: t('string.n', { n: strings - i }),
        detail: placeDetail(fret, voicing.fingers[i], voicing.barre[i], t, lang, unavailable),
      }),
    )
    .join(' ');
}

export type IntervalRole =
  | 'root'
  | 'second'
  | 'third'
  | 'fourth'
  | 'fifth'
  | 'sixth'
  | 'seventh'
  | 'octave'
  | 'ninth'
  | 'tenth'
  | 'eleventh';

/** Role of a note of a bass arpeggio or double stop, from its distance to the root in semitones. */
export function intervalRole(semitones: number): IntervalRole {
  if (semitones === 12) return 'octave';
  if (semitones === 13 || semitones === 14) return 'ninth';
  if (semitones === 15 || semitones === 16) return 'tenth';
  if (semitones === 17) return 'eleventh';
  const within = ((semitones % 12) + 12) % 12;
  if (within === 0) return 'root';
  if (within <= 2) return 'second';
  if (within <= 4) return 'third';
  if (within === 5) return 'fourth';
  if (within <= 8) return 'fifth';
  if (within === 9) return 'sixth';
  return 'seventh';
}
