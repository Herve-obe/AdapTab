// Fallbacks when a slice has no valid shape (docs/SPEC.md section 5.9).
// Used at the "playable first" level only.

import { identifyChord } from './identify';
import { WEIGHTS } from './weights';

export interface FallbackNote {
  /** Index of the note in the track. */
  index: number;
  pitch: number;
  /** A locked note is never removed nor transposed. */
  locked: boolean;
  /** Dead notes, harmonics and tapped notes keep their pitch. */
  fixedPitch: boolean;
  dead: boolean;
}

export interface KeptNote {
  index: number;
  pitch: number;
}

export interface FallbackOutcome {
  kept: KeptNote[];
  removed: number[];
  /** Indexes of the notes moved by an octave. */
  octave: number[];
}

type Role = 'top' | 'bass' | 'third' | 'seventh' | 'root' | 'extension' | 'fifth' | 'doubling' | 'dead';

/** Removal rank: the higher, the sooner the note goes (table of 5.9). */
const REMOVAL_RANK: Record<Role, number> = {
  top: 1,
  bass: 2,
  third: 3,
  seventh: 4,
  root: 4.5,
  extension: 5,
  fifth: 6,
  doubling: 7,
  dead: 8,
};

function pc(pitch: number): number {
  return ((pitch % 12) + 12) % 12;
}

export interface NoteRole {
  /** Rank used to order the removals. A second note of the same name is a doubling. */
  role: Role;
  /** Same name as the bass or as the top note, placed between the two (5.9, step 1). */
  outerDoubling: boolean;
  /** Perfect fifth above the root, neither the bass nor the top note (5.9, step 2). */
  fifth: boolean;
}

/** Role of every attacked note in the chord formed with the held notes. */
export function classify(
  attacked: FallbackNote[],
  heldPitches: number[],
  rootHint: number | null,
): Map<number, NoteRole> {
  const all = [...heldPitches, ...attacked.map((n) => n.pitch)];
  const bassPitch = Math.min(...all);
  const topPitch = Math.max(...all);
  const root = rootHint ?? identifyChord(all, bassPitch)?.root ?? pc(bassPitch);
  const roles = new Map<number, NoteRole>();
  const seenPc = new Set<number>(heldPitches.map(pc));
  let bassTaken = heldPitches.includes(bassPitch);
  let topTaken = heldPitches.includes(topPitch);

  // Outer voices first, so that an inner note of the same name is a doubling.
  const byPitch = attacked.slice().sort((a, b) => a.pitch - b.pitch || a.index - b.index);
  for (const n of byPitch) {
    if (n.dead || bassTaken || n.pitch !== bassPitch) continue;
    roles.set(n.index, { role: 'bass', outerDoubling: false, fifth: false });
    bassTaken = true;
    seenPc.add(pc(n.pitch));
  }
  for (let i = byPitch.length - 1; i >= 0; i--) {
    const n = byPitch[i];
    if (n.dead || roles.has(n.index) || topTaken || n.pitch !== topPitch) continue;
    roles.set(n.index, { role: 'top', outerDoubling: false, fifth: false });
    topTaken = true;
    seenPc.add(pc(n.pitch));
  }
  for (const n of byPitch) {
    if (roles.has(n.index)) continue;
    if (n.dead) {
      roles.set(n.index, { role: 'dead', outerDoubling: false, fifth: false });
      continue;
    }
    const cls = pc(n.pitch);
    const interval = (cls - root + 12) % 12;
    const outerDoubling = cls === pc(bassPitch) || cls === pc(topPitch);
    const fifth = interval === 7;
    let role: Role;
    if (seenPc.has(cls)) role = 'doubling';
    else if (interval === 0) role = 'root';
    else if (interval === 3 || interval === 4) role = 'third';
    else if (interval === 10 || interval === 11) role = 'seventh';
    else if (fifth) role = 'fifth';
    else role = 'extension';
    seenPc.add(cls);
    roles.set(n.index, { role, outerDoubling, fifth });
  }
  return roles;
}

/**
 * Tries the fallbacks of 5.9 in order and stops at the first playable set:
 * 1. remove the doublings of the bass and of the top note;
 * 2. remove the perfect fifth;
 * 3. move an inner voice by an octave, up then down;
 * 4. remove notes by increasing priority, 64 subsets at most.
 * Returns null when nothing is playable.
 */
export function reduceSlice(
  attacked: FallbackNote[],
  heldPitches: number[],
  rootHint: number | null,
  isPlayable: (notes: KeptNote[]) => boolean,
): FallbackOutcome | null {
  if (attacked.length === 0) return null;
  const roles = classify(attacked, heldPitches, rootHint);
  const roleOf = (n: FallbackNote): NoteRole => roles.get(n.index) as NoteRole;
  const rank = (n: FallbackNote): number => REMOVAL_RANK[roleOf(n).role];
  const all = [...heldPitches, ...attacked.map((n) => n.pitch)];
  const bassPitch = Math.min(...all);
  const topPitch = Math.max(...all);

  // Notes that may go, the first to remove first.
  const removable = attacked
    .filter((n) => !n.locked)
    .sort((a, b) => rank(b) - rank(a) || a.pitch - b.pitch || a.index - b.index);

  const outcome = (removedSet: Set<number>, shifted?: { index: number; pitch: number }): FallbackOutcome => ({
    kept: attacked
      .filter((n) => !removedSet.has(n.index))
      .map((n) => ({ index: n.index, pitch: shifted && shifted.index === n.index ? shifted.pitch : n.pitch })),
    removed: [...removedSet],
    octave: shifted ? [shifted.index] : [],
  });
  const attempt = (removedSet: Set<number>, shifted?: { index: number; pitch: number }): FallbackOutcome | null => {
    const result = outcome(removedSet, shifted);
    if (result.kept.length === 0) return null;
    return isPlayable(result.kept) ? result : null;
  };

  // Removes the notes of a group on top of `base`: each one alone first, then
  // one more at each try. Returns the first playable outcome.
  const removeAmong = (group: FallbackNote[], base: Set<number>): FallbackOutcome | null => {
    if (group.length > 1) {
      for (const n of group) {
        const hit = attempt(new Set([...base, n.index]));
        if (hit) return hit;
      }
    }
    const set = new Set(base);
    for (const n of group) {
      set.add(n.index);
      const hit = attempt(set);
      if (hit) return hit;
    }
    return null;
  };

  // 1. Doublings of the bass and of the top note.
  const doublings = removable.filter((n) => roleOf(n).outerDoubling || roleOf(n).role === 'dead');
  const first = removeAmong(doublings, new Set());
  if (first) return first;
  const withoutDoublings = new Set(doublings.map((n) => n.index));

  // 2. The perfect fifth.
  const fifths = removable.filter((n) => roleOf(n).fifth && !withoutDoublings.has(n.index));
  const second = removeAmong(fifths, withoutDoublings);
  if (second) return second;

  // 3. An inner voice moved by an octave: first with every note, then without the doublings.
  for (const base of [new Set<number>(), withoutDoublings]) {
    if (base === withoutDoublings && withoutDoublings.size === 0) continue;
    const pitches = new Set([...heldPitches, ...attacked.filter((n) => !base.has(n.index)).map((n) => n.pitch)]);
    for (const n of removable) {
      const role = roleOf(n).role;
      if (base.has(n.index) || n.fixedPitch || role === 'top' || role === 'bass' || role === 'dead') continue;
      for (const delta of [12, -12]) {
        const moved = n.pitch + delta;
        if (moved <= bassPitch || moved >= topPitch || pitches.has(moved)) continue;
        const hit = attempt(base, { index: n.index, pitch: moved });
        if (hit) return hit;
      }
    }
  }

  // 4. Subsets by increasing priority loss. Bit i removes the i-th removable note,
  //    so counting upwards removes the least important notes first.
  const total = removable.length;
  const allMask = total >= 31 ? Number.MAX_SAFE_INTEGER : (1 << total) - 1;
  for (let mask = 1; mask <= WEIGHTS.maxSubsets && mask < allMask; mask++) {
    const set = new Set<number>();
    for (let bit = 0; bit < total; bit++) if (mask & (1 << bit)) set.add(removable[bit].index);
    const hit = attempt(set);
    if (hit) return hit;
  }

  // Last try: the most important note alone.
  if (removable.length > 1) {
    const keep = removable[removable.length - 1];
    const set = new Set(removable.filter((n) => n !== keep).map((n) => n.index));
    const hit = attempt(set);
    if (hit) return hit;
  }
  return null;
}
