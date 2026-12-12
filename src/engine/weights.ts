// Every weight and threshold of the engine lives here (docs/SPEC.md section 5.12).
// Adjustments are logged in docs/engine-tuning.md.

export interface SpanLimit {
  comfort: number;
  max: number;
}

export const WEIGHTS = {
  /** Scale factor of the spans by hand size (5.1). */
  handScale: { S: 0.9, M: 1.0, L: 1.1 },

  /** Comfort and maximal spans in millimetres, by finger pair (5.4). */
  spans: {
    '1-2': { comfort: 45, max: 70 },
    '2-3': { comfort: 35, max: 55 },
    '3-4': { comfort: 35, max: 55 },
    '1-3': { comfort: 75, max: 100 },
    '2-4': { comfort: 65, max: 90 },
    '1-4': { comfort: 105, max: 135 },
  } as Record<string, SpanLimit>,

  /** Widest barre, in strings, for fingers 1 to 4 (5.4, rule 4). Index: any width. */
  barreMaxStrings: [1, 99, 2, 3, 2],

  /** Thumb over the neck (5.4, rule 7). */
  thumbMaxFret: 12,
  thumbIndexMaxDistance: 1,

  // Comfort cost of a shape (5.5).
  stretch: 6,
  positionPerFret: 0.1,
  positionHighFrom: 12,
  positionHighPerFret: 0.3,
  indexBarre2: 1,
  indexBarre3: 2,
  otherBarre2: 3.5,
  otherBarre3: 5,
  /** Cost of a finger, per fretted note: thumb, index, middle, ring, little finger. */
  fingerUse: [2.5, 0, 0, 0.3, 0.8],
  crossing: 3,
  innerMuted: 2,
  moved: 1.5,
  originalFingerKept: -0.3,
  /** Added term, see docs/engine-tuning.md: ring and little finger on different frets. */
  ringPinkySplit: 0.5,
  bendIndex: 1,
  bendPinky: 2,
  bendSupport: -0.5,

  // Transition cost between two slices (5.6).
  shiftBase: 2,
  shiftMmPerUnit: 30,
  shiftEasedFactor: 0.5,
  shiftSlideFactor: 0.7,
  sameFingerJump: 4,
  sameFingerRoll: 2.5,
  sameFingerSameString: 1.5,
  speedReferenceMs: 250,
  speedMin: 0.5,
  speedMax: 4,
  /** Penalty used to rank candidates when no pair respects a legato constraint. */
  legatoBreak: 20,

  // Search (5.7, 5.8, 5.9).
  maxShapes: 12,
  maxCombos: 240,
  beamWidth: 16,
  maxSubsets: 64,

  // Report (5.11).
  difficultyScale: 8,

  // Chord dictionary (8.2).
  voicingWindow: 5,
  voicingLastWindowStart: 12,
  voicingOmittedPenalty: 1,
  voicingSoundingBonus: 0.3,
  voicingInversionPenalty: 1.5,
  voicingLimit: 8,
  voicingEasyBelow: 3,
  voicingHardAbove: 6,

  // Change between two chords of the dictionary (8.4, priority 2): level of the
  // transition cost of 5.6. See docs/engine-tuning.md.
  /** Easy below the cost of one finger that jumps to another string and fret (`sameFingerJump`). */
  chordChangeEasyBelow: 4,
  /** Hard above the cost of two such jumps. */
  chordChangeHardAbove: 8,
} as const;

export type Weights = typeof WEIGHTS;
