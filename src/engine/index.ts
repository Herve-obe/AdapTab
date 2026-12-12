// Single entry point of the adaptation engine (docs/SPEC.md section 5.1).

import { buildReport, difficultyByBar } from './report';
import { placementOptions } from './shapes';
import type {
  AdaptContext,
  AdaptLevel,
  AdaptationResult,
  AdaptedNote,
  ChangeKind,
  Finger,
  HandProfile,
  Instrument,
  NoteEvent,
  Placement,
  ProgressCallback,
} from './types';
import { solve } from './viterbi';
import { thumbAllowedAt } from './hand';

export * from './types';
export { WEIGHTS } from './weights';
export { fretDistance, pressPoint, spanMm } from './geometry';
export { validateShape, availableFingers } from './hand';
export { CHORD_TYPES, chordName, chordPitchClasses, midiNoteName, parseChordSymbol, pitchClassName } from './chords';
export type { ChordSpec, ChordType, NoteNaming } from './chords';
export { identifyChord } from './identify';
export { bassArpeggio, bassDoubleStops, bestFingering, chooseVoicingPath, findVoicings } from './voicings';
export type { Voicing, VoicingResult } from './voicings';
export { bestChordChange, voicingChange } from './chord-change';
export type { ChordChange, ChordChangeResult, FingerMove, FingerMoveKind } from './chord-change';

/** A hand with every finger, same size, no thumb: the reference player. */
function fullHand(profile: HandProfile): HandProfile {
  return { frettingHand: profile.frettingHand, unavailable: [], thumbOver: false, handSize: profile.handSize };
}

function cleanLocks(
  locks: Record<string, Placement> | undefined,
  notes: NoteEvent[],
  instrument: Instrument,
  profile: HandProfile,
): Record<string, Placement> {
  const out: Record<string, Placement> = {};
  if (!locks) return out;
  const known = new Set(notes.map((n) => n.id));
  for (const [id, lock] of Object.entries(locks)) {
    if (!known.has(id)) continue;
    if (lock.string < 1 || lock.string > instrument.tuning.length) continue;
    if (lock.fret < 0 || lock.fret + instrument.capo > instrument.fretCount) continue;
    let finger: Finger | null = lock.fret === 0 ? null : lock.finger;
    if (finger === 0 && !thumbAllowedAt(lock.string, lock.fret, instrument, profile)) finger = null;
    if (finger !== null && finger !== 0 && profile.unavailable.includes(finger)) finger = null;
    out[id] = { string: lock.string, fret: lock.fret, finger, barre: false };
  }
  return out;
}

/**
 * Adapts a track to a hand profile.
 *
 * Returns the same track where every note has a string, a fret and an allowed
 * finger, with the log of everything that changed. Pure and deterministic.
 */
export function adapt(
  notes: NoteEvent[],
  instrument: Instrument,
  profile: HandProfile,
  level: AdaptLevel,
  locks?: Record<string, Placement>,
  onProgress?: ProgressCallback,
  context?: AdaptContext,
): AdaptationResult {
  // Work on a sorted copy; the input order is restored at the end.
  const order = notes.map((_, i) => i).sort((a, b) => notes[a].tick - notes[b].tick || a - b);
  const sorted = order.map((i) => notes[i]);
  const activeLocks = cleanLocks(locks, sorted, instrument, profile);

  // Reference: the piece as written, fingered by a full hand. It gives the
  // difficulty "before" and tells which fingers the profile imposes.
  const needsBaseline = profile.unavailable.length > 0 || profile.thumbOver;
  const report = (from: number, to: number): ProgressCallback | undefined =>
    onProgress ? (r) => onProgress(Math.min(1, from + (to - from) * r)) : undefined;
  const baseline = needsBaseline
    ? solve(sorted, instrument, fullHand(profile), 'fingeringOnly', {}, context, report(0, 0.25))
    : null;
  const solved = solve(
    sorted,
    instrument,
    profile,
    level,
    activeLocks,
    context,
    report(needsBaseline ? 0.25 : 0, 1),
  );

  const adaptedSorted: Array<AdaptedNote | null> = sorted.map((n, k) => {
    if (solved.removed[k]) return null;
    const original: Placement = { string: n.string, fret: n.fret, finger: null, barre: false };
    const placement = solved.placements[k] ?? original;
    let change: ChangeKind | null = null;
    if (solved.unplayable[k]) change = 'unplayable';
    else if (solved.octave[k]) change = 'octave';
    else if (solved.legatoRemoved[k]) change = 'legatoRemoved';
    else if (placement.string !== n.string || placement.fret !== n.fret) change = 'moved';
    else if (placement.finger !== null) {
      const reference = n.originalFinger ?? baseline?.placements[k]?.finger ?? null;
      if (reference !== null && reference !== placement.finger) change = 'refingered';
    }
    return { ...n, fx: { ...n.fx }, pitch: solved.pitches[k], placement: { ...placement }, change };
  });

  // Back to the input order.
  const byInput: Array<AdaptedNote | null> = new Array<AdaptedNote | null>(notes.length).fill(null);
  order.forEach((inputIndex, k) => {
    byInput[inputIndex] = adaptedSorted[k];
  });
  const kept: AdaptedNote[] = [];
  const removed: NoteEvent[] = [];
  byInput.forEach((n, i) => {
    if (n) kept.push(n);
    else removed.push({ ...notes[i], fx: { ...notes[i].fx } });
  });

  const before = baseline ? difficultyByBar(baseline) : difficultyByBar(solved);
  if (onProgress) onProgress(1);
  return { notes: kept, removed, report: buildReport(kept, removed, solved, before) };
}

/**
 * Other playable placements of one note (4.2, priority 2): every string and
 * fret that sounds its pitch, for the user to lock one.
 */
export function alternativePlacements(note: NoteEvent, instrument: Instrument): Array<{ string: number; fret: number }> {
  return placementOptions(note.pitch, instrument);
}
