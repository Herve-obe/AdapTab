// Chord types and chord symbols (docs/SPEC.md sections 8.1 and 6.4).

export interface ChordType {
  family: 'triads' | 'suspended' | 'sixths' | 'sevenths' | 'extended' | 'altered';
  /** Symbol after the root: '' for major, 'm', '7'... */
  symbol: string;
  /** Semitones above the root. */
  intervals: number[];
  /** Intervals that a position may leave out. */
  omissible: number[];
}

export const CHORD_TYPES: ChordType[] = [
  { family: 'triads', symbol: '', intervals: [0, 4, 7], omissible: [] },
  { family: 'triads', symbol: 'm', intervals: [0, 3, 7], omissible: [] },
  { family: 'triads', symbol: '5', intervals: [0, 7], omissible: [] },
  { family: 'triads', symbol: 'dim', intervals: [0, 3, 6], omissible: [] },
  { family: 'triads', symbol: 'aug', intervals: [0, 4, 8], omissible: [] },
  { family: 'suspended', symbol: 'sus2', intervals: [0, 2, 7], omissible: [] },
  { family: 'suspended', symbol: 'sus4', intervals: [0, 5, 7], omissible: [] },
  { family: 'suspended', symbol: '7sus4', intervals: [0, 5, 7, 10], omissible: [7] },
  { family: 'sixths', symbol: '6', intervals: [0, 4, 7, 9], omissible: [7] },
  { family: 'sixths', symbol: 'm6', intervals: [0, 3, 7, 9], omissible: [7] },
  { family: 'sevenths', symbol: '7', intervals: [0, 4, 7, 10], omissible: [7] },
  { family: 'sevenths', symbol: 'maj7', intervals: [0, 4, 7, 11], omissible: [7] },
  { family: 'sevenths', symbol: 'm7', intervals: [0, 3, 7, 10], omissible: [7] },
  { family: 'sevenths', symbol: 'm(maj7)', intervals: [0, 3, 7, 11], omissible: [7] },
  { family: 'sevenths', symbol: 'm7b5', intervals: [0, 3, 6, 10], omissible: [] },
  { family: 'sevenths', symbol: 'dim7', intervals: [0, 3, 6, 9], omissible: [] },
  { family: 'extended', symbol: 'add9', intervals: [0, 4, 7, 14], omissible: [7] },
  { family: 'extended', symbol: '9', intervals: [0, 4, 7, 10, 14], omissible: [7] },
  { family: 'extended', symbol: 'maj9', intervals: [0, 4, 7, 11, 14], omissible: [7] },
  { family: 'extended', symbol: 'm9', intervals: [0, 3, 7, 10, 14], omissible: [7] },
  { family: 'extended', symbol: '11', intervals: [0, 7, 10, 14, 17], omissible: [7, 14] },
  { family: 'extended', symbol: '13', intervals: [0, 4, 7, 10, 14, 21], omissible: [7, 14] },
  { family: 'altered', symbol: '7b9', intervals: [0, 4, 7, 10, 13], omissible: [7] },
  { family: 'altered', symbol: '7#9', intervals: [0, 4, 7, 10, 15], omissible: [7] },
];

export interface ChordSpec {
  /** Pitch class of the root, 0 = C. */
  root: number;
  /** Symbol of a chord type of the table. */
  type: string;
  /** Imposed bass (slash chord), as a pitch class. */
  bass?: number;
}

export function chordType(symbol: string): ChordType | undefined {
  return CHORD_TYPES.find((t) => t.symbol === symbol);
}

/** Pitch classes of a chord, root first, without duplicates. */
export function chordPitchClasses(spec: ChordSpec): number[] {
  const type = chordType(spec.type) ?? CHORD_TYPES[0];
  const out: number[] = [];
  for (const i of type.intervals) {
    const pc = (spec.root + i) % 12;
    if (!out.includes(pc)) out.push(pc);
  }
  return out;
}

const LETTERS_SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const LETTERS_FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const LATIN_SHARP = ['Do', 'Do♯', 'Ré', 'Ré♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];
const LATIN_FLAT = ['Do', 'Ré♭', 'Ré', 'Mi♭', 'Mi', 'Fa', 'Sol♭', 'Sol', 'La♭', 'La', 'Si♭', 'Si'];

export type NoteNaming = 'letters' | 'latin';

export function pitchClassName(pc: number, naming: NoteNaming, preferFlats = false): string {
  const i = ((pc % 12) + 12) % 12;
  if (naming === 'latin') return (preferFlats ? LATIN_FLAT : LATIN_SHARP)[i];
  return (preferFlats ? LETTERS_FLAT : LETTERS_SHARP)[i];
}

/** Name of a MIDI note with its octave, for example E2 or Mi2 (C4 = 60). */
export function midiNoteName(midi: number, naming: NoteNaming, preferFlats = false): string {
  return `${pitchClassName(midi, naming, preferFlats)}${Math.floor(midi / 12) - 1}`;
}

export function chordName(spec: ChordSpec, naming: NoteNaming, preferFlats = false): string {
  const bass = spec.bass !== undefined && spec.bass !== spec.root ? `/${pitchClassName(spec.bass, naming, preferFlats)}` : '';
  return `${pitchClassName(spec.root, naming, preferFlats)}${spec.type}${bass}`;
}

const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const LATIN_NAMES: Array<[string, number]> = [
  ['sol', 7],
  ['do', 0],
  ['ré', 2],
  ['re', 2],
  ['mi', 4],
  ['fa', 5],
  ['la', 9],
  ['si', 11],
];

/** Quality spellings accepted in chord sheets, mapped to the symbols of the table. */
const QUALITY_ALIASES: Record<string, string> = {
  '': '',
  maj: '',
  M: '',
  m: 'm',
  min: 'm',
  mi: 'm',
  '-': 'm',
  '5': '5',
  dim: 'dim',
  '°': 'dim',
  o: 'dim',
  aug: 'aug',
  '+': 'aug',
  sus2: 'sus2',
  sus4: 'sus4',
  sus: 'sus4',
  '7sus4': '7sus4',
  '7sus': '7sus4',
  '6': '6',
  m6: 'm6',
  min6: 'm6',
  '7': '7',
  dom7: '7',
  maj7: 'maj7',
  M7: 'maj7',
  'Δ': 'maj7',
  'Δ7': 'maj7',
  m7: 'm7',
  min7: 'm7',
  '-7': 'm7',
  'm(maj7)': 'm(maj7)',
  mmaj7: 'm(maj7)',
  mM7: 'm(maj7)',
  'min(maj7)': 'm(maj7)',
  m7b5: 'm7b5',
  'ø': 'm7b5',
  'ø7': 'm7b5',
  min7b5: 'm7b5',
  dim7: 'dim7',
  '°7': 'dim7',
  o7: 'dim7',
  add9: 'add9',
  '9': '9',
  maj9: 'maj9',
  M9: 'maj9',
  m9: 'm9',
  min9: 'm9',
  '11': '11',
  '13': '13',
  '7b9': '7b9',
  '7#9': '7#9',
};

function parseAccidental(text: string, at: number): { shift: number; next: number } {
  const c = text[at];
  if (c === '#' || c === '♯') return { shift: 1, next: at + 1 };
  if (c === 'b' || c === '♭') return { shift: -1, next: at + 1 };
  return { shift: 0, next: at };
}

function parseRoot(text: string, latin: boolean): { pc: number; next: number } | null {
  if (latin) {
    // Latin names are capitalised, so that lyrics such as "la la la" are not chords.
    if (text[0] !== text[0].toUpperCase() || text[0] === text[0].toLowerCase()) return null;
    const lower = text.toLowerCase();
    for (const [name, pc] of LATIN_NAMES) {
      if (lower.startsWith(name) && text.slice(1, name.length) === name.slice(1)) {
        const acc = parseAccidental(text, name.length);
        return { pc: (pc + acc.shift + 12) % 12, next: acc.next };
      }
    }
    return null;
  }
  const base = LETTER_PC[text[0]];
  if (base === undefined) return null;
  const acc = parseAccidental(text, 1);
  return { pc: (base + acc.shift + 12) % 12, next: acc.next };
}

function parseWith(symbol: string, latin: boolean): ChordSpec | null {
  const root = parseRoot(symbol, latin);
  if (!root) return null;
  let rest = symbol.slice(root.next);
  let bass: number | undefined;
  const slash = rest.lastIndexOf('/');
  if (slash >= 0) {
    const bassText = rest.slice(slash + 1);
    const parsed = parseRoot(bassText, latin) ?? parseRoot(bassText, !latin);
    if (!parsed || parsed.next !== bassText.length) return null;
    bass = parsed.pc;
    rest = rest.slice(0, slash);
  }
  rest = rest.replace(/♯/g, '#').replace(/♭/g, 'b').replace(/\s/g, '');
  let type = QUALITY_ALIASES[rest];
  if (type === undefined) type = QUALITY_ALIASES[rest.replace(/[()]/g, '')];
  if (type === undefined) return null;
  const spec: ChordSpec = { root: root.pc, type };
  if (bass !== undefined) spec.bass = bass;
  return spec;
}

/**
 * Reads a chord symbol: root from A to G or a latin name (Do, Ré, Mi, Fa, Sol,
 * La, Si), optional accidental, quality, optional bass after a slash.
 * Returns null when the text is not a chord of the table.
 */
export function parseChordSymbol(text: string): ChordSpec | null {
  const symbol = text.trim();
  if (symbol.length === 0 || symbol.length > 14) return null;
  return parseWith(symbol, true) ?? parseWith(symbol, false);
}
