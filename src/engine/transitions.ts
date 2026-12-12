// Transition cost between two slices and technique constraints
// (docs/SPEC.md section 5.6).

import { pressPoint, spanMm } from './geometry';
import { spanLimit } from './hand';
import type { Finger, HandProfile, Instrument, Placement } from './types';
import { WEIGHTS } from './weights';

/** What the transition needs to know about the shape it leaves. */
export interface TransitionFrom {
  placements: Placement[];
  /** Effective hand position: the position of the shape, or the inherited one. */
  position: number | null;
  hasOpen: boolean;
  unplayable: boolean;
}

export interface TransitionTo {
  placements: Placement[];
  position: number | null;
  hasOpen: boolean;
  unplayable: boolean;
  /** True for the notes attacked in the slice (the others are held). */
  attacked: boolean[];
}

export interface TransitionContext {
  instrument: Instrument;
  profile: HandProfile;
  /** Real time between the two onsets, in milliseconds. */
  ms: number;
  uniformSpeed: boolean;
  /** Silence between the two slices, in ticks. */
  restTicks: number;
  ticksPerQuarter: number;
  barTicks: number;
}

export function speedFactor(ms: number, uniformSpeed: boolean): number {
  if (uniformSpeed || !(ms > 0)) return 1;
  const raw = WEIGHTS.speedReferenceMs / ms;
  return Math.min(WEIGHTS.speedMax, Math.max(WEIGHTS.speedMin, raw));
}

/** Cost of going from one shape to the next (5.6), without the technique constraints. */
export function transitionCost(from: TransitionFrom, to: TransitionTo, ctx: TransitionContext): number {
  // A slice nobody can play, or a silence of one bar or more, frees the hand.
  if (from.unplayable || to.unplayable) return 0;
  if (ctx.restTicks >= ctx.barTicks) return 0;

  const W = WEIGHTS;
  const capo = ctx.instrument.capo;
  const scale = ctx.instrument.scaleLengthMm;
  let cost = 0;
  let sameFingerSlides = false;

  // Same finger on a new note.
  for (let f = 0; f <= 4; f++) {
    let best = Number.POSITIVE_INFINITY;
    for (let i = 0; i < to.placements.length; i++) {
      const p = to.placements[i];
      if (!to.attacked[i] || p.finger !== f) continue;
      for (const q of from.placements) {
        if (q.finger !== f) continue;
        let c: number;
        if (q.fret === p.fret) {
          if (q.string === p.string) c = 0;
          else if (Math.abs(q.string - p.string) === 1) c = W.sameFingerRoll;
          else c = W.sameFingerJump;
        } else if (q.string === p.string) {
          c = W.sameFingerSameString;
          sameFingerSlides = true;
        } else {
          c = W.sameFingerJump;
        }
        if (c < best) best = c;
      }
    }
    // A barre kept from one slice to the next costs nothing for its new strings.
    if (best !== Number.POSITIVE_INFINITY) {
      const keptBarre = to.placements.some(
        (p, i) => !to.attacked[i] && p.finger === f && from.placements.some((q) => q.finger === f && q.fret === p.fret),
      );
      cost += keptBarre ? 0 : best;
    }
  }

  // Shift of the hand position.
  const toPosition = to.position ?? from.position;
  if (from.position !== null && toPosition !== null && from.position !== toPosition) {
    const distance = Math.abs(pressPoint(toPosition + capo, scale) - pressPoint(from.position + capo, scale));
    let shift = W.shiftBase + distance / W.shiftMmPerUnit;
    if (from.hasOpen || to.hasOpen || ctx.restTicks >= ctx.ticksPerQuarter) shift *= W.shiftEasedFactor;
    if (sameFingerSlides) shift *= W.shiftSlideFactor;
    cost += shift;
  }

  return cost * speedFactor(ctx.ms, ctx.uniformSpeed);
}

/**
 * Hard constraint of a hammer-on or a pull-off (5.6): same string, two different
 * fingers in the right order, or an open string at one end.
 */
export function legatoPossible(
  origin: Placement,
  target: Placement,
  instrument: Instrument,
  profile: HandProfile,
): boolean {
  if (origin.string !== target.string) return false;
  if (origin.fret === target.fret) return false;
  // From an open string, or back to it.
  if (origin.fret === 0) return target.finger !== null;
  if (target.fret === 0) return origin.finger !== null;
  const a = origin.finger;
  const b = target.finger;
  if (a === null || b === null || a === 0 || b === 0 || a === b) return false;
  const rising = target.fret > origin.fret;
  if (rising !== b > a) return false;
  // Both fingers are down at once: the pair must be within reach.
  const gap = spanMm(origin.fret + instrument.capo, target.fret + instrument.capo, instrument.scaleLengthMm);
  return gap <= spanLimit(a as Finger, b as Finger, profile).max + 1e-9;
}

/** Hard constraint of a slide (5.6): same string and same finger for both notes. */
export function slidePossible(origin: Placement, target: Placement): boolean {
  return (
    origin.string === target.string &&
    origin.finger !== null &&
    origin.finger === target.finger &&
    origin.fret !== target.fret
  );
}
