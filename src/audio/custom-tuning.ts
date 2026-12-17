// Custom tuning of the tuner (docs/SPEC.md section 7.3, priority 2): one note per
// string, moved by semitones around the standard tuning of the instrument. Pure
// logic, without DOM. Tunings are MIDI notes from string 1 (highest) to the lowest.

/** How far a string may go below and above its standard note, in semitones (a fourth). */
export const CUSTOM_STEPS_DOWN = 5;
export const CUSTOM_STEPS_UP = 5;
/**
 * Lowest note a string may be set to: B flat 0, 29.14 Hz at 440 Hz. Below it a
 * string that is still flat would leave the measured range, which starts at 27 Hz.
 */
export const LOWEST_CUSTOM_MIDI = 22;

export interface NoteRange {
  min: number;
  max: number;
}

/** Notes a string may take, from its standard note. */
export function customStringRange(standard: number): NoteRange {
  const max = standard + CUSTOM_STEPS_UP;
  const min = Math.min(max, Math.max(LOWEST_CUSTOM_MIDI, standard - CUSTOM_STEPS_DOWN));
  return { min, max };
}

/** Brings a note back to a whole semitone inside the range of its string. */
export function clampCustomNote(midi: number, standard: number): number {
  if (!Number.isFinite(midi)) return standard;
  const { min, max } = customStringRange(standard);
  return Math.min(max, Math.max(min, Math.round(midi)));
}

/**
 * Custom tuning read from storage: null when it is not a list of numbers with one
 * note per string, otherwise the tuning with every note brought back into its range.
 */
export function sanitizeCustomTuning(value: unknown, standard: readonly number[]): number[] | null {
  if (!Array.isArray(value) || value.length !== standard.length || standard.length === 0) return null;
  const notes: number[] = [];
  for (const note of value as unknown[]) {
    if (typeof note !== 'number' || !Number.isFinite(note)) return null;
    notes.push(note);
  }
  return notes.map((note, i) => clampCustomNote(note, standard[i]));
}

function validIndex(standard: readonly number[], index: number): boolean {
  return Number.isInteger(index) && index >= 0 && index < standard.length;
}

/** Tuning to edit: the given one when it fits the instrument, the standard one otherwise. */
function editable(tuning: readonly number[], standard: readonly number[]): number[] {
  return sanitizeCustomTuning(tuning, standard) ?? standard.slice();
}

/** True when the string can move by `delta` semitones without leaving its range. */
export function canStepCustomString(
  tuning: readonly number[],
  standard: readonly number[],
  index: number,
  delta: number,
): boolean {
  if (!validIndex(standard, index)) return false;
  const current = editable(tuning, standard)[index];
  return clampCustomNote(current + delta, standard[index]) !== current;
}

/** New tuning with one string moved by `delta` semitones, kept inside its range. */
export function stepCustomString(
  tuning: readonly number[],
  standard: readonly number[],
  index: number,
  delta: number,
): number[] {
  const next = editable(tuning, standard);
  if (validIndex(standard, index)) next[index] = clampCustomNote(next[index] + delta, standard[index]);
  return next;
}

/** Distance of a string from its standard note, in semitones (negative when lowered). */
export function semitonesFromStandard(tuning: readonly number[], standard: readonly number[], index: number): number {
  if (!validIndex(standard, index) || tuning.length !== standard.length) return 0;
  return tuning[index] - standard[index];
}

export function isStandardTuning(tuning: readonly number[], standard: readonly number[]): boolean {
  return tuning.length === standard.length && tuning.every((note, i) => note === standard[i]);
}

/**
 * Flats rather than sharps for the note names: when every string is one semitone
 * below standard, as in the provided tuning of that name (E flat, A flat, D flat...).
 */
export function prefersFlats(tuning: readonly number[], standard: readonly number[]): boolean {
  return tuning.length > 0 && tuning.length === standard.length && tuning.every((note, i) => note === standard[i] - 1);
}
