// Candidate hand shapes of a slice (docs/SPEC.md sections 5.4, 5.5 and 5.7).
//
// A slice is a set of notes that sound together. For each note the caller gives
// the placements it may take; this file combines them, one note per string,
// enumerates the finger assignments that respect the hard constraints, and keeps
// the most comfortable shapes.

import { spanMm } from './geometry';
import { availableFingers, handFactor, spanLimit, thumbAllowedAt } from './hand';
import type { Finger, HandProfile, Instrument, Placement } from './types';
import { WEIGHTS } from './weights';

const EPS = 1e-9;

/** A note with a chosen string and fret, waiting for a finger. */
export interface PlacedNote {
  string: number;
  fret: number;
  /** Imposed finger (held note, lock). `undefined` lets the search choose. */
  fixedFinger?: Finger | null;
  /** Tapped notes and notes held from an unplayable slice only occupy their string. */
  ignored?: boolean;
  originalFinger?: Finger;
  bend?: boolean;
}

export interface Fingering {
  fingers: Array<Finger | null>;
  barre: boolean[];
  cost: number;
  /** Hand position: fret of the index, or the nominal one (5.5). null without fretted note. */
  position: number | null;
}

/** What the caller knows about one note of a slice. */
export interface NoteSpec {
  options: Array<{ string: number; fret: number }>;
  origString: number;
  origFret: number;
  originalFinger?: Finger;
  fixedFinger?: Finger | null;
  /** False for a note held from a previous slice. */
  attacked: boolean;
  ignored: boolean;
  bend: boolean;
}

export interface Shape {
  /** One placement per note of the slice, in the order of the specs. */
  placements: Placement[];
  cost: number;
  position: number | null;
  hasOpen: boolean;
  /** Number of notes placed elsewhere than in the original. */
  moved: number;
  key: string;
  unplayable: boolean;
}

/** Every (string, fret) that sounds a pitch on the instrument, from string 1 down. */
export function placementOptions(pitch: number, instrument: Instrument): Array<{ string: number; fret: number }> {
  const out: Array<{ string: number; fret: number }> = [];
  const maxFret = instrument.fretCount - instrument.capo;
  for (let s = 1; s <= instrument.tuning.length; s++) {
    const fret = pitch - instrument.tuning[s - 1] - instrument.capo;
    if (fret >= 0 && fret <= maxFret) out.push({ string: s, fret });
  }
  return out;
}

function needsFinger(n: PlacedNote): boolean {
  return n.fret > 0 && !n.ignored;
}

/** Hand position of a set of fingers (5.5). `fingerFret[f]` is -1 when finger f is unused. */
export function handPosition(fingerFret: number[]): number | null {
  if (fingerFret[1] >= 0) return fingerFret[1];
  let best: number | null = null;
  for (let f = 2; f <= 4; f++) {
    if (fingerFret[f] < 0) continue;
    const p = Math.max(1, fingerFret[f] - (f - 1));
    if (best === null || p < best) best = p;
  }
  if (best === null && fingerFret[0] >= 0) best = fingerFret[0];
  return best;
}

/**
 * Comfort cost of a fingered shape (5.5), without the terms that depend on the
 * slice (moved notes, muted strings), which the caller adds.
 */
export function comfortCost(
  notes: PlacedNote[],
  fingers: Array<Finger | null>,
  instrument: Instrument,
  profile: HandProfile,
): { cost: number; position: number | null } {
  const W = WEIGHTS;
  const scale = instrument.scaleLengthMm;
  const capo = instrument.capo;
  const fingerFret = [-1, -1, -1, -1, -1];
  const count = [0, 0, 0, 0, 0];
  const stringSum = [0, 0, 0, 0, 0];
  let cost = 0;

  for (let i = 0; i < notes.length; i++) {
    const f = fingers[i];
    if (f === null) continue;
    fingerFret[f] = notes[i].fret;
    count[f]++;
    stringSum[f] += notes[i].string;
    cost += W.fingerUse[f];
    if (notes[i].originalFinger === f) cost += W.originalFingerKept;
  }

  // Stretch, by pair of fingers.
  for (let a = 1; a <= 3; a++) {
    if (fingerFret[a] < 0) continue;
    for (let b = a + 1; b <= 4; b++) {
      if (fingerFret[b] < 0) continue;
      const limit = spanLimit(a as Finger, b as Finger, profile);
      const gap = spanMm(fingerFret[a] + capo, fingerFret[b] + capo, scale);
      if (gap > limit.comfort) {
        const x = (gap - limit.comfort) / (limit.max - limit.comfort);
        cost += W.stretch * x * x;
      }
      // Crossing: same fret, the lower numbered finger on the treble side.
      if (fingerFret[a] === fingerFret[b] && stringSum[a] / count[a] < stringSum[b] / count[b]) {
        cost += W.crossing;
      }
    }
  }

  // Ring and little finger on different frets (docs/engine-tuning.md).
  if (fingerFret[3] >= 0 && fingerFret[4] >= 0 && fingerFret[3] !== fingerFret[4]) cost += W.ringPinkySplit;

  // Barres.
  if (count[1] === 2) cost += W.indexBarre2;
  else if (count[1] >= 3) cost += W.indexBarre3;
  for (let f = 2; f <= 4; f++) {
    if (count[f] === 2) cost += W.otherBarre2;
    else if (count[f] >= 3) cost += W.otherBarre3;
  }

  // Position.
  const position = handPosition(fingerFret);
  if (position !== null) {
    cost += W.positionPerFret * Math.max(0, position - 1);
    cost += W.positionHighPerFret * Math.max(0, position + capo - W.positionHighFrom);
  }

  // Bends.
  for (let i = 0; i < notes.length; i++) {
    const f = fingers[i];
    if (!notes[i].bend || f === null) continue;
    let extra = f === 1 ? W.bendIndex : f === 4 ? W.bendPinky : 0;
    if (extra > 0) {
      for (let g = 1; g < f; g++) {
        if (fingerFret[g] < 0 && !profile.unavailable.includes(g as Finger)) {
          extra += W.bendSupport;
          break;
        }
      }
    }
    cost += extra;
  }

  return { cost, position };
}

function compareFingerings(a: Fingering, b: Fingering): number {
  if (Math.abs(a.cost - b.cost) > EPS) return a.cost - b.cost;
  const pa = a.position ?? 0;
  const pb = b.position ?? 0;
  if (pa !== pb) return pa - pb;
  for (let i = 0; i < a.fingers.length; i++) {
    const fa = a.fingers[i] ?? -1;
    const fb = b.fingers[i] ?? -1;
    if (fa !== fb) return fa - fb;
  }
  return 0;
}

/**
 * Enumerates, by backtracking, the finger assignments of placed notes that
 * respect the constraints of 5.4, and returns the `keep` cheapest ones.
 */
export function searchFingerings(
  notes: PlacedNote[],
  instrument: Instrument,
  profile: HandProfile,
  keep: number,
): Fingering[] {
  const capo = instrument.capo;
  const scale = instrument.scaleLengthMm;
  const free = availableFingers(profile);
  const maxSpanAll = WEIGHTS.spans['1-4'].max * handFactor(profile);

  // Fretted notes, from the lowest fret up, bass strings first.
  const order: number[] = [];
  for (let i = 0; i < notes.length; i++) if (needsFinger(notes[i])) order.push(i);
  order.sort((x, y) => notes[x].fret - notes[y].fret || notes[y].string - notes[x].string);

  const fingers: Array<Finger | null> = notes.map(() => null);
  const results: Fingering[] = [];

  if (order.length === 0) {
    results.push({ fingers, barre: notes.map(() => false), cost: 0, position: null });
    return results;
  }

  // Quick rejection: the fretted notes cannot be further apart than fingers 1 and 4.
  const lowFret = notes[order[0]].fret;
  const highFret = notes[order[order.length - 1]].fret;
  if (spanMm(lowFret + capo, highFret + capo, scale) > maxSpanAll + EPS) return results;

  const fingerFret = [-1, -1, -1, -1, -1];
  const fingerLow = [0, 0, 0, 0, 0]; // highest string number (bass side)
  const fingerHigh = [0, 0, 0, 0, 0]; // lowest string number (treble side)
  const fingerCount = [0, 0, 0, 0, 0];

  const canPlace = (f: Finger, string: number, fret: number): boolean => {
    if (f === 0) {
      return fingerFret[0] < 0 && thumbAllowedAt(string, fret, instrument, profile);
    }
    if (fingerFret[f] >= 0) {
      // The finger is already down: only a barre at the same fret is possible.
      if (fingerFret[f] !== fret) return false;
      const low = Math.max(fingerLow[f], string);
      const high = Math.min(fingerHigh[f], string);
      return low - high + 1 <= WEIGHTS.barreMaxStrings[f];
    }
    for (let g = 1; g <= 4; g++) {
      if (g === f || fingerFret[g] < 0) continue;
      // Rule 5: order of the fingers along the neck.
      if (g < f && fingerFret[g] > fret) return false;
      if (g > f && fingerFret[g] < fret) return false;
      // Rule 6: maximal span of the pair.
      const limit = spanLimit(f, g as Finger, profile);
      if (spanMm(fingerFret[g] + capo, fret + capo, scale) > limit.max + EPS) return false;
    }
    return true;
  };

  const finish = (): void => {
    // Rule 3: inside a barre, no string sounds below the barre.
    for (let f = 1; f <= 4; f++) {
      if (fingerCount[f] < 2) continue;
      for (const n of notes) {
        if (n.string >= fingerHigh[f] && n.string <= fingerLow[f] && n.fret < fingerFret[f]) return;
      }
    }
    // Rule 7: the thumb stays within one fret of the index.
    if (
      fingerFret[0] >= 0 &&
      fingerFret[1] >= 0 &&
      Math.abs(fingerFret[0] - fingerFret[1]) > WEIGHTS.thumbIndexMaxDistance
    ) {
      return;
    }
    const assigned = fingers.slice();
    const { cost, position } = comfortCost(notes, assigned, instrument, profile);
    const barre = assigned.map((f) => f !== null && fingerCount[f] >= 2);
    const candidate: Fingering = { fingers: assigned, barre, cost, position };
    // Insert in order, keep the best `keep`.
    let at = results.length;
    while (at > 0 && compareFingerings(candidate, results[at - 1]) < 0) at--;
    if (at < keep) {
      results.splice(at, 0, candidate);
      if (results.length > keep) results.pop();
    }
  };

  const place = (k: number): void => {
    if (k === order.length) {
      finish();
      return;
    }
    const index = order[k];
    const n = notes[index];
    let candidates: Finger[];
    if (n.fixedFinger !== undefined && n.fixedFinger !== null) {
      candidates = [n.fixedFinger];
    } else {
      candidates = thumbAllowedAt(n.string, n.fret, instrument, profile) ? [...free, 0] : free;
    }
    for (const f of candidates) {
      // An imposed finger that breaks a constraint makes the shape invalid.
      if (!canPlace(f, n.string, n.fret)) continue;
      const prevFret = fingerFret[f];
      const prevLow = fingerLow[f];
      const prevHigh = fingerHigh[f];
      if (prevFret < 0) {
        fingerFret[f] = n.fret;
        fingerLow[f] = n.string;
        fingerHigh[f] = n.string;
      } else {
        fingerLow[f] = Math.max(prevLow, n.string);
        fingerHigh[f] = Math.min(prevHigh, n.string);
      }
      fingerCount[f]++;
      fingers[index] = f;
      place(k + 1);
      fingers[index] = null;
      fingerCount[f]--;
      fingerFret[f] = prevFret;
      fingerLow[f] = prevLow;
      fingerHigh[f] = prevHigh;
    }
  };

  place(0);
  return results;
}

function compareShapes(a: Shape, b: Shape): number {
  if (Math.abs(a.cost - b.cost) > EPS) return a.cost - b.cost;
  const pa = a.position ?? 0;
  const pb = b.position ?? 0;
  if (pa !== pb) return pa - pb;
  if (a.moved !== b.moved) return a.moved - b.moved;
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

function specKey(specs: NoteSpec[]): string {
  let key = '';
  for (const s of specs) {
    key += `${s.origString}.${s.origFret}.${s.originalFinger ?? ''}.${s.fixedFinger === undefined ? 'u' : s.fixedFinger}.`;
    key += `${s.attacked ? 'a' : 'h'}${s.ignored ? 'i' : ''}${s.bend ? 'b' : ''}:`;
    for (const o of s.options) key += `${o.string},${o.fret};`;
    key += '|';
  }
  return key;
}

const shapeCache = new Map<string, Shape[]>();
const SHAPE_CACHE_LIMIT = 20000;

/**
 * Builds the candidate shapes of a slice (5.7): combines the placements, one
 * note per string, enumerates the fingerings, and keeps the best ones. The shape
 * that keeps the original placements is always kept when it is valid.
 */
export function generateShapes(
  specs: NoteSpec[],
  instrument: Instrument,
  profile: HandProfile,
  limit: number = WEIGHTS.maxShapes,
): Shape[] {
  const cacheKey = `${instrument.kind}/${instrument.tuning.join(',')}/${instrument.scaleLengthMm}/${instrument.fretCount}/${
    instrument.capo
  }#${profile.unavailable.join('')}/${profile.thumbOver ? 1 : 0}/${profile.handSize}#${limit}#${specKey(specs)}`;
  const cached = shapeCache.get(cacheKey);
  if (cached) return cached;

  const capo = instrument.capo;
  const scale = instrument.scaleLengthMm;
  const maxSpanAll = WEIGHTS.spans['1-4'].max * handFactor(profile);
  const count = specs.length;

  // 1. Combine the placements, one note per string.
  interface Combo {
    choice: number[];
    moved: number;
    fretSum: number;
  }
  const combos: Combo[] = [];
  const choice: number[] = new Array<number>(count).fill(0);
  const usedStrings = new Set<number>();
  const COMBO_SEARCH_LIMIT = 4000;

  const combine = (i: number, minFret: number, maxFret: number, moved: number, fretSum: number): void => {
    if (combos.length >= COMBO_SEARCH_LIMIT) return;
    if (i === count) {
      combos.push({ choice: choice.slice(), moved, fretSum });
      return;
    }
    const spec = specs[i];
    for (let o = 0; o < spec.options.length; o++) {
      const opt = spec.options[o];
      if (usedStrings.has(opt.string)) continue;
      let lo = minFret;
      let hi = maxFret;
      if (opt.fret > 0 && !spec.ignored) {
        lo = Math.min(lo, opt.fret);
        hi = Math.max(hi, opt.fret);
        if (hi >= lo && spanMm(lo + capo, hi + capo, scale) > maxSpanAll + EPS) continue;
      }
      const isMoved = opt.string !== spec.origString || opt.fret !== spec.origFret;
      usedStrings.add(opt.string);
      choice[i] = o;
      combine(i + 1, lo, hi, moved + (isMoved ? 1 : 0), fretSum + opt.fret);
      usedStrings.delete(opt.string);
    }
  };
  combine(0, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, 0);

  combos.sort((a, b) => a.moved - b.moved || a.fretSum - b.fretSum || compareChoice(a.choice, b.choice));
  if (combos.length > WEIGHTS.maxCombos) combos.length = WEIGHTS.maxCombos;

  // 2. Finger every combination and price it.
  const attackedCount = specs.reduce((n, s) => n + (s.attacked ? 1 : 0), 0);
  const perCombo: Shape[][] = [];
  let originalBest: Shape | null = null;

  for (const combo of combos) {
    const placed: PlacedNote[] = specs.map((s, i) => {
      const opt = s.options[combo.choice[i]];
      const p: PlacedNote = { string: opt.string, fret: opt.fret, ignored: s.ignored, bend: s.bend };
      if (s.fixedFinger !== undefined) p.fixedFinger = s.fixedFinger;
      if (s.originalFinger !== undefined) p.originalFinger = s.originalFinger;
      return p;
    });

    // Muted strings inside a chord of three attacked notes or more (5.5).
    let muted = 0;
    if (attackedCount >= 3) {
      let low = 0;
      let high = Number.POSITIVE_INFINITY;
      const sounding = new Set<number>();
      placed.forEach((p, i) => {
        sounding.add(p.string);
        if (specs[i].attacked) {
          low = Math.max(low, p.string);
          high = Math.min(high, p.string);
        }
      });
      for (let s = high + 1; s < low; s++) if (!sounding.has(s)) muted++;
    }
    const extra = combo.moved * WEIGHTS.moved + muted * WEIGHTS.innerMuted;

    const fingerings = searchFingerings(placed, instrument, profile, limit);
    if (fingerings.length === 0) continue;
    const shapes = fingerings.map((fg): Shape => {
      const placements: Placement[] = placed.map((p, i) => ({
        string: p.string,
        fret: p.fret,
        finger: fg.fingers[i],
        barre: fg.barre[i],
      }));
      return {
        placements,
        cost: fg.cost + extra,
        position: fg.position,
        hasOpen: placed.some((p) => p.fret === 0 && !p.ignored),
        moved: combo.moved,
        key: placements.map((p) => `${p.string}:${p.fret}:${p.finger ?? '-'}`).join(' '),
        unplayable: false,
      };
    });
    perCombo.push(shapes);
    if (combo.moved === 0 && originalBest === null) originalBest = shapes[0];
  }

  // 3. Keep the best shape of each combination first, then the runners-up.
  const firsts = perCombo.map((s) => s[0]).sort(compareShapes);
  const others = perCombo.flatMap((s) => s.slice(1)).sort(compareShapes);
  const kept = firsts.slice(0, limit);
  for (const s of others) {
    if (kept.length >= limit) break;
    kept.push(s);
  }
  if (originalBest !== null && !kept.includes(originalBest)) kept[kept.length - 1] = originalBest;
  kept.sort(compareShapes);

  if (shapeCache.size >= SHAPE_CACHE_LIMIT) shapeCache.clear();
  shapeCache.set(cacheKey, kept);
  return kept;
}

function compareChoice(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/** The pseudo shape of a slice no hand can play: original placements, no fingers (5.9). */
export function unplayableShape(specs: NoteSpec[]): Shape {
  const placements: Placement[] = specs.map((s) => {
    const kept = s.attacked ? { string: s.origString, fret: s.origFret } : s.options[0];
    return {
      string: kept.string,
      fret: kept.fret,
      finger: s.attacked ? null : (s.fixedFinger ?? null),
      barre: false,
    };
  });
  return {
    placements,
    cost: 0,
    position: null,
    hasOpen: false,
    moved: 0,
    key: 'unplayable ' + placements.map((p) => `${p.string}:${p.fret}`).join(' '),
    unplayable: true,
  };
}
