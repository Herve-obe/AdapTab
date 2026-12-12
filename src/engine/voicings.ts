// Adapted chord dictionary (docs/SPEC.md section 8).
//
// No stored position: for each chord, the playable positions are computed with
// the hand model of the engine (5.4 and 5.5), for any removed finger, any tuning
// and any instrument.

import { chordPitchClasses, chordType, CHORD_TYPES, type ChordSpec } from './chords';
import { pressPoint, spanMm } from './geometry';
import { handFactor } from './hand';
import { adapt } from './index';
import { placementOptions, searchFingerings, type PlacedNote } from './shapes';
import type { AdaptedNote, Finger, HandProfile, Instrument, NoteEvent } from './types';
import { WEIGHTS } from './weights';

export interface Voicing {
  /** Fret of each string from the lowest to the highest; null = muted, 0 = open. */
  frets: Array<number | null>;
  fingers: Array<Finger | null>;
  barre: boolean[];
  /** MIDI pitch of each string, null when muted. */
  pitches: Array<number | null>;
  /** Comfort cost of the best fingering (5.5). */
  cost: number;
  /** Final score (8.2, point 4): the lower, the easier. */
  score: number;
  label: 'easy' | 'medium' | 'hard';
  /** Hand position (fret of the index or nominal), null for open strings only. */
  position: number | null;
  /** Lowest fretted fret, 1 when the shape only uses open strings. */
  baseFret: number;
  /** Omissible intervals this position leaves out. */
  omitted: number[];
  /** True when the lowest note is neither the root nor the imposed bass. */
  inverted: boolean;
}

export interface VoicingResult {
  positions: Voicing[];
  /**
   * Best position for a full hand. When the profile cannot play it, the interface
   * shows it greyed out, next to the adapted position that shares most notes with it.
   */
  standard: { position: Voicing; playable: boolean; closest: number | null } | null;
}

export interface VoicingOptions {
  limit?: number;
  inversions?: boolean;
}

function instrumentKey(instrument: Instrument): string {
  return `${instrument.kind}/${instrument.tuning.join(',')}/${instrument.scaleLengthMm}/${instrument.fretCount}/${instrument.capo}`;
}

function profileKey(profile: HandProfile): string {
  return `${[...profile.unavailable].sort().join('')}/${profile.thumbOver ? 1 : 0}/${profile.handSize}`;
}

function fullHand(profile: HandProfile): HandProfile {
  return { frettingHand: profile.frettingHand, unavailable: [], thumbOver: false, handSize: profile.handSize };
}

export interface FretFingering {
  fingers: Array<Finger | null>;
  barre: boolean[];
  cost: number;
  position: number | null;
}

const fingeringCache = new Map<string, FretFingering | null>();
const FINGERING_CACHE_LIMIT = 60000;

/**
 * Best valid fingering of a fret pattern for a profile, or null when no hand
 * shape plays it. `frets` goes from the lowest string to the highest.
 */
export function bestFingering(
  frets: Array<number | null>,
  instrument: Instrument,
  profile: HandProfile,
): FretFingering | null {
  const key = `${instrumentKey(instrument)}#${profileKey(profile)}#${frets.map((f) => (f === null ? 'x' : f)).join('.')}`;
  const cached = fingeringCache.get(key);
  if (cached !== undefined) return cached;

  const strings = instrument.tuning.length;
  const placed: PlacedNote[] = [];
  const stringIndex: number[] = [];
  frets.forEach((fret, i) => {
    if (fret === null) return;
    placed.push({ string: strings - i, fret });
    stringIndex.push(i);
  });
  let result: FretFingering | null = null;
  const found = searchFingerings(placed, instrument, profile, 1);
  if (found.length > 0) {
    const fingers: Array<Finger | null> = frets.map(() => null);
    const barre: boolean[] = frets.map(() => false);
    stringIndex.forEach((i, k) => {
      fingers[i] = found[0].fingers[k];
      barre[i] = found[0].barre[k];
    });
    // Muted strings inside a chord of three notes and more (5.5).
    let muted = 0;
    if (placed.length >= 3) {
      const first = stringIndex[0];
      const last = stringIndex[stringIndex.length - 1];
      for (let i = first + 1; i < last; i++) if (frets[i] === null) muted++;
    }
    result = { fingers, barre, cost: found[0].cost + muted * WEIGHTS.innerMuted, position: found[0].position };
  }
  if (fingeringCache.size >= FINGERING_CACHE_LIMIT) fingeringCache.clear();
  fingeringCache.set(key, result);
  return result;
}

interface Pattern {
  frets: Array<number | null>;
  inverted: boolean;
}

/** Step 1 and 2 of 8.2: sweep the neck by windows and keep the acceptable combinations. */
function enumeratePatterns(
  spec: ChordSpec,
  instrument: Instrument,
  profile: HandProfile,
  inversions: boolean,
): Pattern[] {
  const type = chordType(spec.type) ?? CHORD_TYPES[0];
  const strings = instrument.tuning.length;
  const capo = instrument.capo;
  const scale = instrument.scaleLengthMm;
  const pcs = chordPitchClasses(spec);
  const pcSet = new Set(pcs);
  if (spec.bass !== undefined) pcSet.add(spec.bass);
  const essential = type.intervals
    .filter((i) => !type.omissible.includes(i))
    .map((i) => (spec.root + i) % 12);
  if (spec.bass !== undefined && !essential.includes(spec.bass)) essential.push(spec.bass);
  const bassPc = spec.bass ?? spec.root;
  const minSounding = type.symbol === '5' ? 2 : 3;
  const maxFret = instrument.fretCount - capo;
  const maxSpan = WEIGHTS.spans['1-4'].max * handFactor(profile);
  // Open pitch of each string, from the lowest to the highest.
  const open = Array.from({ length: strings }, (_, i) => instrument.tuning[strings - 1 - i] + capo);

  const seen = new Map<string, Pattern>();
  const frets: Array<number | null> = new Array<number | null>(strings).fill(null);

  for (let w = 0; w <= WEIGHTS.voicingLastWindowStart; w++) {
    const from = Math.max(1, w);
    const to = Math.min(maxFret, w + WEIGHTS.voicingWindow - 1);
    const options: number[][] = open.map((pitch) => {
      const list: number[] = [];
      if (pcSet.has(pitch % 12)) list.push(0);
      for (let f = from; f <= to; f++) if (pcSet.has((pitch + f) % 12)) list.push(f);
      return list;
    });

    // `pending` counts the muted strings met since the last sounding string: they
    // become inner muted strings only if another string sounds after them.
    const walk = (
      i: number,
      sounding: number,
      innerMuted: number,
      pending: number,
      lo: number,
      hi: number,
    ): void => {
      if (i === strings) {
        if (sounding < minSounding) return;
        const present = new Set<number>();
        frets.forEach((f, k) => {
          if (f !== null) present.add((open[k] + f) % 12);
        });
        for (const pc of essential) if (!present.has(pc)) return;
        // The root, or the imposed bass, must be the lowest note that sounds:
        // an open string can be lower than a fretted note of a lower string.
        let lowest = Number.POSITIVE_INFINITY;
        frets.forEach((f, k) => {
          if (f !== null) lowest = Math.min(lowest, open[k] + f);
        });
        const inverted = lowest % 12 !== bassPc;
        if (inverted && (!inversions || spec.bass !== undefined)) return;
        const key = frets.map((f) => (f === null ? 'x' : f)).join('.');
        if (!seen.has(key)) seen.set(key, { frets: frets.slice(), inverted });
        return;
      }
      // Not enough strings left to reach the minimum.
      if (sounding + (strings - i) < minSounding) return;
      // Muted string.
      frets[i] = null;
      walk(i + 1, sounding, innerMuted, sounding === 0 ? 0 : pending + 1, lo, hi);
      // Sounding string: at most one muted string between two sounding strings.
      const inner = innerMuted + pending;
      if (inner > 1) return;
      for (const f of options[i]) {
        let nlo = lo;
        let nhi = hi;
        if (f > 0) {
          nlo = Math.min(lo, f);
          nhi = Math.max(hi, f);
          if (spanMm(nlo + capo, nhi + capo, scale) > maxSpan + 1e-9) continue;
        }
        frets[i] = f;
        walk(i + 1, sounding + 1, inner, 0, nlo, nhi);
      }
      frets[i] = null;
    };
    walk(0, 0, 0, 0, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY);
  }
  return [...seen.values()];
}

function buildVoicing(pattern: Pattern, spec: ChordSpec, instrument: Instrument, profile: HandProfile): Voicing | null {
  const fingering = bestFingering(pattern.frets, instrument, profile);
  if (!fingering) return null;
  const type = chordType(spec.type) ?? CHORD_TYPES[0];
  const strings = instrument.tuning.length;
  const pitches = pattern.frets.map((f, i) =>
    f === null ? null : instrument.tuning[strings - 1 - i] + instrument.capo + f,
  );
  const present = new Set(pitches.filter((p): p is number => p !== null).map((p) => p % 12));
  const omitted = type.omissible.filter((i) => !present.has((spec.root + i) % 12));
  const sounding = pitches.filter((p) => p !== null).length;
  const score =
    fingering.cost +
    WEIGHTS.voicingOmittedPenalty * omitted.length -
    WEIGHTS.voicingSoundingBonus * sounding +
    (pattern.inverted ? WEIGHTS.voicingInversionPenalty : 0);
  const fretted = pattern.frets.filter((f): f is number => f !== null && f > 0);
  const rounded = Math.round(score * 1000) / 1000;
  return {
    frets: pattern.frets,
    fingers: fingering.fingers,
    barre: fingering.barre,
    pitches,
    cost: Math.round(fingering.cost * 1000) / 1000,
    score: rounded,
    label: rounded < WEIGHTS.voicingEasyBelow ? 'easy' : rounded <= WEIGHTS.voicingHardAbove ? 'medium' : 'hard',
    position: fingering.position,
    baseFret: fretted.length > 0 ? Math.min(...fretted) : 1,
    omitted,
    inverted: pattern.inverted,
  };
}

function compareVoicings(a: Voicing, b: Voicing): number {
  if (Math.abs(a.score - b.score) > 1e-9) return a.score - b.score;
  if (a.baseFret !== b.baseFret) return a.baseFret - b.baseFret;
  const ka = a.frets.map((f) => (f === null ? 'x' : String(f).padStart(2, '0'))).join('');
  const kb = b.frets.map((f) => (f === null ? 'x' : String(f).padStart(2, '0'))).join('');
  return ka < kb ? -1 : ka > kb ? 1 : 0;
}

/** True when every sounding string of `inner` is played the same way in `outer`. */
function isSubsetOf(inner: Voicing, outer: Voicing): boolean {
  let fewer = false;
  for (let i = 0; i < inner.frets.length; i++) {
    if (inner.frets[i] === null) {
      if (outer.frets[i] !== null) fewer = true;
      continue;
    }
    if (inner.frets[i] !== outer.frets[i]) return false;
  }
  return fewer;
}

const voicingCache = new Map<string, Voicing[]>();
const VOICING_CACHE_LIMIT = 400;

function allVoicings(spec: ChordSpec, instrument: Instrument, profile: HandProfile, inversions: boolean): Voicing[] {
  const key = `${instrumentKey(instrument)}#${profileKey(profile)}#${spec.root}/${spec.type}/${spec.bass ?? ''}/${inversions ? 1 : 0}`;
  const cached = voicingCache.get(key);
  if (cached) return cached;
  const list: Voicing[] = [];
  for (const pattern of enumeratePatterns(spec, instrument, profile, inversions)) {
    const v = buildVoicing(pattern, spec, instrument, profile);
    if (v) list.push(v);
  }
  list.sort(compareVoicings);
  // Remove a position that is only a part of a better one (step 5: no duplicates).
  const kept: Voicing[] = [];
  for (const v of list) {
    if (!kept.some((better) => isSubsetOf(v, better))) kept.push(v);
  }
  if (voicingCache.size >= VOICING_CACHE_LIMIT) voicingCache.clear();
  voicingCache.set(key, kept);
  return kept;
}

/**
 * Playable positions of a chord for a hand profile, from the easiest to the
 * hardest (8.2). Results are cached by profile, tuning and chord.
 */
export function findVoicings(
  spec: ChordSpec,
  instrument: Instrument,
  profile: HandProfile,
  options: VoicingOptions = {},
): VoicingResult {
  const limit = options.limit ?? WEIGHTS.voicingLimit;
  const inversions = options.inversions === true;
  const positions = allVoicings(spec, instrument, profile, inversions).slice(0, limit);

  const reference = allVoicings(spec, instrument, fullHand(profile), inversions)[0];
  if (!reference) return { positions, standard: null };
  const playable = bestFingering(reference.frets, instrument, profile) !== null;
  let closest: number | null = null;
  let bestShared = -1;
  positions.forEach((p, i) => {
    let shared = 0;
    for (let s = 0; s < p.frets.length; s++) {
      if (p.frets[s] !== null && p.frets[s] === reference.frets[s]) shared++;
    }
    if (shared > bestShared) {
      bestShared = shared;
      closest = i;
    }
  });
  return { positions, standard: { position: reference, playable, closest } };
}

/**
 * Best position of each chord of a sheet, chosen to limit the moves from one
 * chord to the next (6.4): shortest path over the positions of the dictionary.
 */
export function chooseVoicingPath(
  chords: ChordSpec[],
  instrument: Instrument,
  profile: HandProfile,
): Array<Voicing | null> {
  const layers = chords.map((c) => findVoicings(c, instrument, profile).positions);
  const scale = instrument.scaleLengthMm;
  const capo = instrument.capo;
  const move = (a: Voicing, b: Voicing): number => {
    if (a.position === null || b.position === null || a.position === b.position) return 0;
    const distance = Math.abs(pressPoint(a.position + capo, scale) - pressPoint(b.position + capo, scale));
    return WEIGHTS.shiftBase + distance / WEIGHTS.shiftMmPerUnit;
  };

  const best: number[][] = [];
  const back: number[][] = [];
  let previous = -1;
  layers.forEach((layer, t) => {
    best.push(layer.map((v) => v.score));
    back.push(layer.map(() => -1));
    if (layer.length === 0) return;
    if (previous >= 0) {
      layer.forEach((v, i) => {
        let min = Number.POSITIVE_INFINITY;
        let arg = -1;
        layers[previous].forEach((u, j) => {
          const c = best[previous][j] + move(u, v);
          if (c < min - 1e-9) {
            min = c;
            arg = j;
          }
        });
        best[t][i] = v.score + min;
        back[t][i] = arg;
      });
    }
    previous = t;
  });

  const path: Array<Voicing | null> = chords.map(() => null);
  let at = -1;
  for (let t = layers.length - 1; t >= 0; t--) {
    if (layers[t].length === 0) continue;
    if (at < 0) {
      at = 0;
      best[t].forEach((c, i) => {
        if (c < best[t][at] - 1e-9) at = i;
      });
    }
    path[t] = layers[t][at];
    at = back[t][at];
  }
  return path;
}

function arpeggioIntervals(spec: ChordSpec): number[] {
  const type = chordType(spec.type) ?? CHORD_TYPES[0];
  const within = type.intervals.map((i) => i % 12);
  const pick = (...choices: number[]): number | null => choices.find((c) => within.includes(c)) ?? null;
  const third = pick(4, 3, 5, 2);
  const fifth = pick(7, 6, 8);
  const seventh = pick(10, 11, 9);
  const out = [0];
  if (third !== null) out.push(third);
  if (fifth !== null) out.push(fifth);
  if (seventh !== null && seventh !== third && seventh !== fifth) out.push(seventh);
  out.push(12);
  return out;
}

function lowestRoot(spec: ChordSpec, instrument: Instrument): number {
  const lowest = instrument.tuning[instrument.tuning.length - 1] + instrument.capo;
  let pitch = lowest;
  while (pitch % 12 !== spec.root) pitch++;
  return pitch;
}

function makeNote(id: string, tick: number, pitch: number, near: number, instrument: Instrument): NoteEvent | null {
  const options = placementOptions(pitch, instrument);
  if (options.length === 0) return null;
  // Closest to the root fret, lower strings first.
  const sorted = options
    .slice()
    .sort((a, b) => Math.abs(a.fret - near) - Math.abs(b.fret - near) || b.string - a.string);
  return {
    id,
    tick,
    durationTicks: 480,
    msFromPrevOnset: 250,
    pitch,
    string: sorted[0].string,
    fret: sorted[0].fret,
    fx: {},
  };
}

/**
 * Arpeggio of a chord for the bass (8.5): root, third, fifth, seventh when the
 * chord has one, octave, in one position, fingered by the engine like a melody.
 */
export function bassArpeggio(spec: ChordSpec, instrument: Instrument, profile: HandProfile): AdaptedNote[] {
  const root = lowestRoot(spec, instrument);
  const rootOptions = placementOptions(root, instrument);
  if (rootOptions.length === 0) return [];
  const rootFret = rootOptions[rootOptions.length - 1].fret;
  const notes: NoteEvent[] = [];
  arpeggioIntervals(spec).forEach((interval, i) => {
    const n = makeNote(`arp${i}`, i * 480, root + interval, rootFret + 1, instrument);
    if (n) notes.push(n);
  });
  return adapt(notes, instrument, profile, 'sameNotes').notes;
}

export interface DoubleStop {
  kind: 'fifth' | 'tenth';
  notes: AdaptedNote[];
  playable: boolean;
}

/** Two double stops for the bass (8.5): root and fifth, root and tenth. */
export function bassDoubleStops(spec: ChordSpec, instrument: Instrument, profile: HandProfile): DoubleStop[] {
  const type = chordType(spec.type) ?? CHORD_TYPES[0];
  const within = type.intervals.map((i) => i % 12);
  const fifth = [7, 6, 8].find((i) => within.includes(i)) ?? 7;
  const third = [4, 3, 5, 2].find((i) => within.includes(i)) ?? 4;
  const root = lowestRoot(spec, instrument);
  const rootOptions = placementOptions(root, instrument);
  if (rootOptions.length === 0) return [];
  const rootPlace = rootOptions[rootOptions.length - 1];

  const build = (kind: DoubleStop['kind'], interval: number): DoubleStop => {
    const low: NoteEvent = {
      id: `${kind}0`,
      tick: 0,
      durationTicks: 960,
      msFromPrevOnset: 500,
      pitch: root,
      string: rootPlace.string,
      fret: rootPlace.fret,
      fx: {},
    };
    const candidates = placementOptions(root + interval, instrument).filter((o) => o.string !== rootPlace.string);
    candidates.sort((a, b) => Math.abs(a.fret - rootPlace.fret) - Math.abs(b.fret - rootPlace.fret) || b.string - a.string);
    const notes: NoteEvent[] = [low];
    if (candidates.length > 0) {
      notes.push({ ...low, id: `${kind}1`, pitch: root + interval, string: candidates[0].string, fret: candidates[0].fret });
    }
    const result = adapt(notes, instrument, profile, 'sameNotes');
    const sorted = result.notes.slice().sort((a, b) => a.pitch - b.pitch);
    return { kind, notes: sorted, playable: sorted.length === 2 && sorted.every((n) => n.change !== 'unplayable') };
  };
  return [build('fifth', fifth), build('tenth', third + 12)];
}
