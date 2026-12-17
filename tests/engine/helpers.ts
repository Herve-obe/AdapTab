import type { Finger, HandProfile, Instrument, NoteEvent, AdaptedNote } from '../../src/engine/types';

export const TPQ = 960;
export const EIGHTH = TPQ / 2;

export const GUITAR: Instrument = {
  kind: 'guitar',
  tuning: [64, 59, 55, 50, 45, 40],
  scaleLengthMm: 648,
  fretCount: 22,
  capo: 0,
};

export const BASS: Instrument = {
  kind: 'bass',
  tuning: [43, 38, 33, 28],
  scaleLengthMm: 864,
  fretCount: 20,
  capo: 0,
};

export function profile(unavailable: Finger[] = [], extra: Partial<HandProfile> = {}): HandProfile {
  return { frettingHand: 'left', unavailable, thumbOver: false, handSize: 'M', ...extra };
}

export const FULL_HAND = profile();
/** Reference case of the specification: middle finger unavailable. */
export const NO_MIDDLE = profile([2]);

export const SINGLE_PROFILES: HandProfile[] = [profile([1]), profile([2]), profile([3]), profile([4])];
export const DOUBLE_PROFILES: HandProfile[] = [profile([2, 3]), profile([3, 4]), profile([1, 2])];

let counter = 0;
export function resetIds(): void {
  counter = 0;
}

export interface NoteOpts {
  duration?: number;
  ms?: number;
  fx?: NoteEvent['fx'];
  finger?: Finger;
  id?: string;
}

export function note(inst: Instrument, tick: number, string: number, fret: number, opts: NoteOpts = {}): NoteEvent {
  const n: NoteEvent = {
    id: opts.id ?? `n${counter++}`,
    tick,
    durationTicks: opts.duration ?? EIGHTH,
    msFromPrevOnset: opts.ms ?? 250,
    pitch: inst.tuning[string - 1] + inst.capo + fret,
    string,
    fret,
    fx: opts.fx ?? {},
  };
  if (opts.finger !== undefined) n.originalFinger = opts.finger;
  return n;
}

/** A melodic line: one note per eighth. Each entry is [string, fret]. */
export function line(inst: Instrument, frets: Array<[number, number]>, startTick = 0, opts: NoteOpts = {}): NoteEvent[] {
  return frets.map(([s, f], i) => note(inst, startTick + i * EIGHTH, s, f, opts));
}

/**
 * A chord written in compact notation from the lowest string to the highest,
 * for example `x32010`. Use an array for frets above 9.
 */
export function chord(
  inst: Instrument,
  pattern: string | Array<number | null>,
  tick = 0,
  opts: NoteOpts = {},
): NoteEvent[] {
  const cells = typeof pattern === 'string' ? [...pattern].map((c) => (c === 'x' ? null : Number(c))) : pattern;
  const count = inst.tuning.length;
  const out: NoteEvent[] = [];
  cells.forEach((fret, i) => {
    if (fret === null) return;
    out.push(note(inst, tick, count - i, fret, { duration: TPQ, ms: 500, ...opts }));
  });
  return out;
}

/** Deterministic pseudo random generator (mulberry32). */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CHORD_SHAPES = [
  '022100', 'x02220', 'xx0232', 'x32010', '320003', '133211', 'x02210', '022000', 'xx0231', 'x13331',
  '355433', 'x24442', 'x35553', '577655', 'x02020', '020100', 'x32310', 'xx0212', '3x0003', 'x3555x',
  '5x565x', 'x5756x', '8x798x', 'xx7989', '244322', 'x46654',
];

/** A random sequence mixing melodic lines, double stops and chords. */
export function randomSequence(inst: Instrument, seed: number, events = 18): NoteEvent[] {
  const rnd = prng(seed);
  const strings = inst.tuning.length;
  const notes: NoteEvent[] = [];
  let tick = 0;
  let position = 1 + Math.floor(rnd() * 9);
  let k = 0;
  const push = (s: number, f: number, dur: number, ms: number, fx: NoteEvent['fx'] = {}) =>
    notes.push(note(inst, tick, s, f, { duration: dur, ms, fx, id: `s${seed}-${k++}` }));
  for (let e = 0; e < events; e++) {
    const r = rnd();
    const ms = [125, 250, 250, 500][Math.floor(rnd() * 4)];
    const dur = Math.round((ms / 500) * TPQ);
    if (rnd() < 0.15) position = Math.max(1, Math.min(14, position + Math.floor(rnd() * 7) - 3));
    if (r < 0.6 || inst.kind === 'bass') {
      const s = 1 + Math.floor(rnd() * strings);
      const open = rnd() < 0.12;
      const f = open ? 0 : position + Math.floor(rnd() * 5);
      // Now and then a bass note is held under the following notes.
      const held = rnd() < 0.1 ? dur * 3 : dur;
      push(s, f, held, ms);
    } else if (r < 0.75) {
      const s = 1 + Math.floor(rnd() * (strings - 1));
      const f = position + Math.floor(rnd() * 4);
      push(s, f, dur, ms);
      push(s + 1, Math.max(0, f + Math.floor(rnd() * 3) - 1), dur, ms);
    } else if (r < 0.9) {
      const shape = CHORD_SHAPES[Math.floor(rnd() * CHORD_SHAPES.length)];
      [...shape].forEach((c, i) => {
        if (c !== 'x') push(strings - i, Number(c), dur, ms);
      });
    } else {
      // Random cluster in a four fret window.
      const count = 3 + Math.floor(rnd() * 3);
      const first = 1 + Math.floor(rnd() * (strings - count + 1));
      for (let i = 0; i < count; i++) push(first + i, position + Math.floor(rnd() * 4), dur, ms);
    }
    tick += dur;
  }
  return notes;
}

/**
 * Sounding notes at every onset, rebuilt independently of the engine slicer.
 * A note stops sounding at its end, or as soon as its original string is struck
 * again (by a kept or a removed note): a string carries one note at a time.
 */
export function soundingAtOnsets(notes: AdaptedNote[], removed: NoteEvent[] = []): AdaptedNote[][] {
  const onsets = [...new Set(notes.map((n) => n.tick))].sort((a, b) => a - b);
  const all: NoteEvent[] = [...notes, ...removed];
  const cutAt = (n: NoteEvent) => {
    let end = n.tick + n.durationTicks;
    for (const m of all) if (m.string === n.string && m.tick > n.tick && m.tick < end) end = m.tick;
    return end;
  };
  const ends = new Map(notes.map((n) => [n.id, cutAt(n)]));
  return onsets.map((t) => notes.filter((n) => n.tick <= t && t < (ends.get(n.id) as number)));
}

export function fingersOf(notes: AdaptedNote[]): Array<Finger | null> {
  return notes.map((n) => n.placement.finger);
}
