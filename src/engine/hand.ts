// Hand model: span limits and the independent checker of the hard constraints
// of a hand shape (docs/SPEC.md section 5.4).

import { spanMm } from './geometry';
import type { Finger, HandProfile, Instrument, ShapeNote } from './types';
import { WEIGHTS, type SpanLimit } from './weights';

export function handFactor(profile: HandProfile): number {
  return WEIGHTS.handScale[profile.handSize];
}

/** Comfort and maximal span of a pair of fingers among 1 to 4, scaled to the hand size. */
export function spanLimit(a: Finger, b: Finger, profile: HandProfile): SpanLimit {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const base = WEIGHTS.spans[`${lo}-${hi}`];
  const k = handFactor(profile);
  return { comfort: base.comfort * k, max: base.max * k };
}

/** Fingers 1 to 4 the profile can use, in ascending order. */
export function availableFingers(profile: HandProfile): Finger[] {
  const all: Finger[] = [1, 2, 3, 4];
  return all.filter((f) => !profile.unavailable.includes(f));
}

/** True when the thumb may fret this placement (5.4, rule 7, without the index distance). */
export function thumbAllowedAt(string: number, fret: number, instrument: Instrument, profile: HandProfile): boolean {
  return (
    profile.thumbOver &&
    instrument.kind === 'guitar' &&
    string === instrument.tuning.length &&
    fret >= 1 &&
    fret + instrument.capo <= WEIGHTS.thumbMaxFret
  );
}

/**
 * Checks a hand shape against the eight hard constraints of 5.4 and returns the
 * list of violations (empty when the shape is valid).
 *
 * This checker is written independently of the generator of `shapes.ts`: it reads
 * a finished shape rule by rule, where the generator prunes while it searches.
 * The tests use it to verify everything the engine produces.
 */
export function validateShape(notes: ShapeNote[], instrument: Instrument, profile: HandProfile): string[] {
  const problems: string[] = [];
  const strings = instrument.tuning.length;
  const scale = instrument.scaleLengthMm;
  const capo = instrument.capo;

  // Rule 8: a string carries one note at a time.
  const seen = new Set<number>();
  for (const n of notes) {
    if (n.string < 1 || n.string > strings) problems.push(`string ${n.string} does not exist`);
    if (seen.has(n.string)) problems.push(`rule 8: string ${n.string} carries two notes`);
    seen.add(n.string);
    if (n.fret < 0 || n.fret + capo > instrument.fretCount) problems.push(`fret ${n.fret} is out of range`);
    if (n.fret === 0 && n.finger !== null) problems.push(`open string ${n.string} has a finger`);
    if (n.fret > 0 && n.finger === null) problems.push(`fretted note on string ${n.string} has no finger`);
  }

  const fretted = notes.filter((n) => n.fret > 0 && n.finger !== null);

  // Rule 1: no unavailable finger.
  for (const n of fretted) {
    const f = n.finger as Finger;
    if (f !== 0 && profile.unavailable.includes(f)) problems.push(`rule 1: finger ${f} is unavailable`);
  }

  // Group the notes by finger.
  const byFinger = new Map<Finger, ShapeNote[]>();
  for (const n of fretted) {
    const f = n.finger as Finger;
    const list = byFinger.get(f) ?? [];
    list.push(n);
    byFinger.set(f, list);
  }

  for (const [finger, held] of byFinger) {
    // Rule 2: a finger presses a single fret.
    const frets = new Set(held.map((n) => n.fret));
    if (frets.size > 1) {
      problems.push(`rule 2: finger ${finger} presses frets ${[...frets].join(' and ')}`);
      continue;
    }
    if (held.length < 2) continue;
    const barreFret = held[0].fret;
    const lowString = Math.max(...held.map((n) => n.string));
    const highString = Math.min(...held.map((n) => n.string));

    // Rule 4: width of the barre.
    const width = lowString - highString + 1;
    if (width > WEIGHTS.barreMaxStrings[finger]) {
      problems.push(`rule 4: finger ${finger} cannot barre ${width} strings`);
    }

    // Rule 3: inside the barre, every sounding string is fretted at the barre or above.
    for (const n of notes) {
      if (n.string < highString || n.string > lowString) continue;
      if (n.fret < barreFret) {
        problems.push(`rule 3: string ${n.string} sounds below the barre of finger ${finger}`);
      }
    }
  }

  // Rules 5 and 6: order of the fingers along the neck, and maximal spans.
  const used = [...byFinger.keys()].filter((f) => f !== 0).sort((a, b) => a - b);
  for (let i = 0; i < used.length; i++) {
    for (let j = i + 1; j < used.length; j++) {
      const a = used[i];
      const b = used[j];
      const fa = (byFinger.get(a) as ShapeNote[])[0].fret;
      const fb = (byFinger.get(b) as ShapeNote[])[0].fret;
      if (fa > fb) problems.push(`rule 5: finger ${a} is above finger ${b}`);
      const gap = spanMm(fa + capo, fb + capo, scale);
      const limit = spanLimit(a, b, profile);
      if (gap > limit.max + 1e-9) {
        problems.push(`rule 6: fingers ${a} and ${b} are ${gap.toFixed(1)} mm apart`);
      }
    }
  }

  // Rule 7: the thumb.
  const thumb = byFinger.get(0);
  if (thumb) {
    if (!profile.thumbOver) problems.push('rule 7: the thumb option is off');
    if (instrument.kind !== 'guitar') problems.push('rule 7: the thumb is for the guitar only');
    for (const n of thumb) {
      if (n.string !== strings) problems.push('rule 7: the thumb only frets the lowest string');
      if (n.fret + capo > WEIGHTS.thumbMaxFret) problems.push('rule 7: the thumb stops at fret 12');
    }
    const index = byFinger.get(1);
    if (index && Math.abs(index[0].fret - thumb[0].fret) > WEIGHTS.thumbIndexMaxDistance) {
      problems.push('rule 7: the thumb is more than one fret away from the index');
    }
  }

  return problems;
}
