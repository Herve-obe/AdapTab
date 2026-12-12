// Change between two chords of the dictionary (docs/SPEC.md section 8.4,
// priority 2): the best pair of positions and the cost of going from the first
// to the second.
//
// Nothing new is modelled here. The pair comes from the path search of the
// chord sheets (6.4) and the cost is the transition cost of 5.6, read at a
// speed factor of 1 because the dictionary has no tempo.

import type { ChordSpec } from './chords';
import { transitionCost } from './transitions';
import type { Finger, HandProfile, Instrument, Placement } from './types';
import { chooseVoicingPath, type Voicing } from './voicings';
import { WEIGHTS } from './weights';

/**
 * What a finger does between the two shapes, in the terms of table 5.6:
 * `kept` same string and same fret, `slide` same string and another fret,
 * `roll` same fret on the neighbouring string, `jump` anywhere else,
 * `placed` only used by the second shape, `lifted` only used by the first.
 */
export type FingerMoveKind = 'kept' | 'slide' | 'roll' | 'jump' | 'placed' | 'lifted';

export interface FingerMove {
  finger: Finger;
  kind: FingerMoveKind;
}

export interface ChordChange {
  /** Transition cost of 5.6 between the two shapes, at a speed factor of 1. */
  cost: number;
  /** Level of the cost: thresholds `chordChangeEasyBelow` and `chordChangeHardAbove`. */
  label: 'easy' | 'medium' | 'hard';
  /** Frets the hand position moves by: positive towards the body, 0 when the hand stays. */
  shiftFrets: number;
  /** One entry per finger used by either shape, thumb first. */
  fingers: FingerMove[];
}

export interface ChordChangeResult {
  /** Chosen position of each chord, null when the profile plays none. */
  from: Voicing | null;
  to: Voicing | null;
  /** Null when one of the two chords has no playable position. */
  change: ChordChange | null;
}

/** Sounding strings of a position as engine placements (string 1 = highest). */
function placementsOf(voicing: Voicing): Placement[] {
  const strings = voicing.frets.length;
  const out: Placement[] = [];
  voicing.frets.forEach((fret, i) => {
    if (fret === null) return;
    out.push({ string: strings - i, fret, finger: voicing.fingers[i], barre: voicing.barre[i] });
  });
  return out;
}

const MOVE_COST: Record<'kept' | 'slide' | 'roll' | 'jump', number> = {
  kept: 0,
  slide: WEIGHTS.sameFingerSameString,
  roll: WEIGHTS.sameFingerRoll,
  jump: WEIGHTS.sameFingerJump,
};

function moveBetween(a: Placement, b: Placement): 'kept' | 'slide' | 'roll' | 'jump' {
  if (a.string === b.string) return a.fret === b.fret ? 'kept' : 'slide';
  return a.fret === b.fret && Math.abs(a.string - b.string) === 1 ? 'roll' : 'jump';
}

/** Cheapest move of every finger, as the transition cost counts it (5.6). */
function fingerMoves(from: Placement[], to: Placement[]): FingerMove[] {
  const moves: FingerMove[] = [];
  for (const finger of [0, 1, 2, 3, 4] as Finger[]) {
    const before = from.filter((p) => p.finger === finger);
    const after = to.filter((p) => p.finger === finger);
    if (before.length === 0 && after.length === 0) continue;
    if (before.length === 0) moves.push({ finger, kind: 'placed' });
    else if (after.length === 0) moves.push({ finger, kind: 'lifted' });
    else {
      let best: 'kept' | 'slide' | 'roll' | 'jump' = 'jump';
      for (const a of before) {
        for (const b of after) {
          const kind = moveBetween(a, b);
          if (MOVE_COST[kind] < MOVE_COST[best]) best = kind;
        }
      }
      moves.push({ finger, kind: best });
    }
  }
  return moves;
}

/**
 * Cost of going from one position to another (5.6) and what moves: the shift
 * of the hand and the move of each finger. Pure and deterministic.
 */
export function voicingChange(from: Voicing, to: Voicing, instrument: Instrument, profile: HandProfile): ChordChange {
  const before = placementsOf(from);
  const after = placementsOf(to);
  const raw = transitionCost(
    { placements: before, position: from.position, hasOpen: from.frets.includes(0), unplayable: false },
    {
      placements: after,
      position: to.position,
      hasOpen: to.frets.includes(0),
      unplayable: false,
      // A chord change attacks every note of the second chord.
      attacked: after.map(() => true),
    },
    // No tempo and no silence in the dictionary: speed factor 1, no rest.
    { instrument, profile, ms: 0, uniformSpeed: true, restTicks: 0, ticksPerQuarter: 960, barTicks: 3840 },
  );
  const cost = Math.round(raw * 1000) / 1000;
  return {
    cost,
    label: cost < WEIGHTS.chordChangeEasyBelow ? 'easy' : cost <= WEIGHTS.chordChangeHardAbove ? 'medium' : 'hard',
    shiftFrets: from.position !== null && to.position !== null ? to.position - from.position : 0,
    fingers: fingerMoves(before, after),
  };
}

/**
 * Best pair of positions for two chords played one after the other, with the
 * cost of the change. The pair is the one the chord sheets show for the same
 * two chords (`chooseVoicingPath`).
 */
export function bestChordChange(
  first: ChordSpec,
  second: ChordSpec,
  instrument: Instrument,
  profile: HandProfile,
): ChordChangeResult {
  const [from, to] = chooseVoicingPath([first, second], instrument, profile);
  if (!from || !to) return { from: from ?? null, to: to ?? null, change: null };
  return { from, to, change: voicingChange(from, to, instrument, profile) };
}
