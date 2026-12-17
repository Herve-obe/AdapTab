// Slices of a track (docs/SPEC.md section 5.2).
//
// A slice starts at every instant where at least one note is attacked; it holds
// these notes and the ones that still sound.

import type { AdaptContext, NoteEvent } from './types';

export interface Timeline {
  ticksPerQuarter: number;
  barStarts: number[];
  /** Index of the bar that contains a tick. */
  barOf(tick: number): number;
  /** End tick of the bar that contains a tick. */
  barEnd(tick: number): number;
  barLength(tick: number): number;
  barCount: number;
}

export function buildTimeline(notes: NoteEvent[], context: AdaptContext | undefined): Timeline {
  const ticksPerQuarter = context?.ticksPerQuarter ?? 960;
  const lastTick = notes.reduce((m, n) => Math.max(m, n.tick), 0);
  let barStarts = (context?.barStarts ?? []).slice().sort((a, b) => a - b);
  const defaultLength = 4 * ticksPerQuarter;
  if (barStarts.length === 0) {
    barStarts = [];
    for (let t = 0; t <= lastTick; t += defaultLength) barStarts.push(t);
    if (barStarts.length === 0) barStarts.push(0);
  }
  const lengthAt = (index: number): number => {
    if (index + 1 < barStarts.length) return barStarts[index + 1] - barStarts[index];
    if (index > 0) return barStarts[index] - barStarts[index - 1];
    return defaultLength;
  };
  const barOf = (tick: number): number => {
    let lo = 0;
    let hi = barStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (barStarts[mid] <= tick) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  return {
    ticksPerQuarter,
    barStarts,
    barOf,
    barEnd: (tick) => {
      const b = barOf(tick);
      return barStarts[b] + lengthAt(b);
    },
    barLength: (tick) => lengthAt(barOf(tick)),
    barCount: notes.length === 0 ? 0 : barStarts.length,
  };
}

export interface Slice {
  tick: number;
  bar: number;
  /** Indexes, in the note list, of the notes attacked at this tick. */
  attacked: number[];
  /** Indexes of the notes attacked earlier that still sound. */
  held: number[];
  /** Silence before this slice: ticks between the end of every earlier note and this onset. */
  restTicks: number;
  msFromPrev: number;
}

export interface SliceModel {
  slices: Slice[];
  /** For a tied note: index of the note it prolongs (the root of the chain). */
  tieOrigin: Map<number, number>;
  /** For a hammer-on, pull-off or slide: index of the note it comes from. */
  legatoOrigin: Map<number, number>;
  /** Tick at which each note stops sounding. */
  soundEnd: number[];
}

/**
 * Cuts the notes into slices. `notes` must be sorted by tick.
 *
 * A note stops sounding at its written end, or earlier when its original string
 * is struck again: a string carries one note at a time (5.4, rule 8).
 */
export function buildSlices(notes: NoteEvent[], timeline: Timeline): SliceModel {
  const tieOrigin = new Map<number, number>();
  const legatoOrigin = new Map<number, number>();
  const soundEnd = notes.map((n) => n.tick + Math.max(1, n.durationTicks));

  // Previous note of each original string, to resolve ties and legato.
  const lastOnString = new Map<number, number>();
  // Notes of one tick are all "previous" only for later ticks: collect by tick.
  let i = 0;
  while (i < notes.length) {
    let j = i;
    while (j < notes.length && notes[j].tick === notes[i].tick) j++;
    for (let k = i; k < j; k++) {
      const n = notes[k];
      const prev = lastOnString.get(n.string);
      if (prev === undefined) continue;
      if (n.fx.tied) {
        const root = tieOrigin.get(prev) ?? prev;
        tieOrigin.set(k, root);
      } else if (n.fx.hammerOrPull || n.fx.slide) {
        legatoOrigin.set(k, tieOrigin.get(prev) ?? prev);
      }
    }
    for (let k = i; k < j; k++) lastOnString.set(notes[k].string, k);
    i = j;
  }

  // Let ring: until the end of the bar.
  notes.forEach((n, k) => {
    if (n.fx.letRing) soundEnd[k] = Math.max(soundEnd[k], timeline.barEnd(n.tick));
  });
  // A tied note prolongs its origin.
  for (const [k, root] of tieOrigin) {
    soundEnd[root] = Math.max(soundEnd[root], soundEnd[k]);
  }
  // A string struck again cuts the note that was sounding on it.
  const nextOnString = new Map<number, number>();
  for (let k = notes.length - 1; k >= 0; k--) {
    const n = notes[k];
    if (tieOrigin.has(k)) continue;
    const next = nextOnString.get(n.string);
    if (next !== undefined && next > n.tick) soundEnd[k] = Math.min(soundEnd[k], next);
    nextOnString.set(n.string, n.tick);
  }

  const slices: Slice[] = [];
  let active: number[] = [];
  let latestEnd = Number.NEGATIVE_INFINITY;
  i = 0;
  while (i < notes.length) {
    const tick = notes[i].tick;
    let j = i;
    const attacked: number[] = [];
    while (j < notes.length && notes[j].tick === tick) {
      if (!tieOrigin.has(j)) attacked.push(j);
      j++;
    }
    if (attacked.length > 0) {
      active = active.filter((k) => soundEnd[k] > tick);
      const first = notes[attacked[0]];
      slices.push({
        tick,
        bar: timeline.barOf(tick),
        attacked,
        held: active.slice(),
        restTicks: latestEnd === Number.NEGATIVE_INFINITY ? 0 : Math.max(0, tick - latestEnd),
        msFromPrev: first.msFromPrevOnset,
      });
      for (const k of attacked) {
        active.push(k);
        latestEnd = Math.max(latestEnd, soundEnd[k]);
      }
    }
    i = j;
  }
  return { slices, tieOrigin, legatoOrigin, soundEnd };
}
