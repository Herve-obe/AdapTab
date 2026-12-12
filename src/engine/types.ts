// Types of the adaptation engine (docs/SPEC.md section 5.1).
// Pure TypeScript: no DOM, no alphaTab, no React.

/** Fretting hand fingers. 0 = thumb (written T), 1 = index, 2 = middle, 3 = ring, 4 = little finger. */
export type Finger = 0 | 1 | 2 | 3 | 4;

export interface HandProfile {
  frettingHand: 'left' | 'right';
  /** Forbidden fingers among 1 to 4; never all four at once. */
  unavailable: Finger[];
  /** Allows the thumb on the lowest string (guitar only). */
  thumbOver: boolean;
  /** Scale factor of the spans: 0.9, 1.0, 1.1. */
  handSize: 'S' | 'M' | 'L';
}

export interface Instrument {
  kind: 'guitar' | 'bass';
  /** Open string MIDI notes, from string 1 (highest) to the lowest. */
  tuning: number[];
  /** 648 by default on guitar, 864 on bass. */
  scaleLengthMm: number;
  /** 22 by default on guitar, 20 on bass. */
  fretCount: number;
  /** 0 = no capo; frets are counted from the capo. */
  capo: number;
}

export interface NoteFx {
  /** This note prolongs the previous note of its string. */
  tied?: boolean;
  /** This note is reached by a hammer-on or a pull-off from the previous note of its string. */
  hammerOrPull?: boolean;
  /** This note is reached by a slide from the previous note of its string. */
  slide?: boolean;
  bend?: boolean;
  harmonic?: boolean;
  dead?: boolean;
  letRing?: boolean;
  tapped?: boolean;
}

export interface NoteEvent {
  id: string;
  /** Start, in MIDI ticks. */
  tick: number;
  durationTicks: number;
  /** Real time since the previous onset, computed with the tempo. */
  msFromPrevOnset: number;
  /** Real MIDI pitch. */
  pitch: number;
  /** Original placement. */
  string: number;
  fret: number;
  /** When the file provides one. */
  originalFinger?: Finger;
  fx: NoteFx;
}

export interface Placement {
  string: number;
  /** 0 = open string. */
  fret: number;
  /** null for an open string or a tapped note. */
  finger: Finger | null;
  /** True when this finger holds several strings in this shape. */
  barre: boolean;
}

export type ChangeKind =
  | 'refingered' // same string, same fret, finger imposed by the profile
  | 'moved' // same pitch, other string or other fret
  | 'octave' // same note name, other octave
  | 'removed' // note removed from the chord
  | 'legatoRemoved' // legato (hammer-on, pull-off, slide) replaced by an attack
  | 'unplayable'; // left as written and flagged

export interface AdaptedNote extends NoteEvent {
  placement: Placement;
  change: ChangeKind | null;
}

export interface AdaptationReport {
  counts: Record<ChangeKind, number>;
  /** Share of the bars playable without changing anything, from 0 to 1. */
  playableBarsBefore: number;
  playableBarsAfter: number;
  /** 0 to 10. */
  difficultyByBar: number[];
  flaggedBars: number[];
  /** Extension: difficulty of the piece as written, for a full hand (4.2, point 5). */
  difficultyByBarBefore: number[];
}

export interface AdaptationResult {
  notes: AdaptedNote[];
  removed: NoteEvent[];
  report: AdaptationReport;
}

export type AdaptLevel = 'fingeringOnly' | 'sameNotes' | 'playableFirst';

/**
 * Extension of the entry point: what the engine cannot read from the notes alone.
 * Every field is optional; the defaults are 4/4 bars at 960 ticks per quarter note.
 */
export interface AdaptContext {
  /** Start tick of every bar, ascending. */
  barStarts?: number[];
  ticksPerQuarter?: number;
  /** Chord roots carried by the file (pitch class 0 to 11), each valid from its tick on. */
  chordRoots?: Array<{ tick: number; root: number }>;
  /** True when the rhythm is unknown (text tablature): the speed factor is 1. */
  uniformSpeed?: boolean;
}

export type ProgressCallback = (ratio: number) => void;

/** A note of a hand shape, as checked by `validateShape`. */
export interface ShapeNote {
  string: number;
  fret: number;
  finger: Finger | null;
}
