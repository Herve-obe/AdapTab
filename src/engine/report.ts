// Difficulty and adaptation report (docs/SPEC.md section 5.11).

import type { AdaptationReport, AdaptedNote, ChangeKind, NoteEvent } from './types';
import type { SolveResult } from './viterbi';
import { WEIGHTS } from './weights';

export function emptyCounts(): Record<ChangeKind, number> {
  return { refingered: 0, moved: 0, octave: 0, removed: 0, legatoRemoved: 0, unplayable: 0 };
}

/** Difficulty of a bar from 0 to 10: 10 × (1 − exp(−c / 8)), c = mean cost per slice. */
export function difficultyOf(meanCost: number): number {
  const c = Math.max(0, meanCost);
  return Math.round(10 * (1 - Math.exp(-c / WEIGHTS.difficultyScale)) * 100) / 100;
}

export function difficultyByBar(solved: SolveResult): number[] {
  const bars = solved.timeline.barCount;
  const sum = new Array<number>(bars).fill(0);
  const count = new Array<number>(bars).fill(0);
  const blocked = new Array<boolean>(bars).fill(false);
  solved.sliceBar.forEach((bar, i) => {
    if (bar >= bars) return;
    sum[bar] += solved.sliceCost[i];
    count[bar] += 1;
    if (solved.sliceUnplayable[i]) blocked[bar] = true;
  });
  return sum.map((s, bar) => (blocked[bar] ? 10 : count[bar] === 0 ? 0 : difficultyOf(s / count[bar])));
}

/** Changes that alter what is heard or cannot be played: their bars are flagged. */
const FLAGGING: ChangeKind[] = ['octave', 'removed', 'legatoRemoved', 'unplayable'];

export function buildReport(
  notes: AdaptedNote[],
  removed: NoteEvent[],
  solved: SolveResult,
  difficultyBefore: number[],
): AdaptationReport {
  const counts = emptyCounts();
  const timeline = solved.timeline;
  const flagged = new Set<number>();
  const unplayableBars = new Set<number>();

  for (const n of notes) {
    if (n.change === null) continue;
    counts[n.change] += 1;
    const bar = timeline.barOf(n.tick);
    if (FLAGGING.includes(n.change)) flagged.add(bar);
    if (n.change === 'unplayable') unplayableBars.add(bar);
  }
  for (const n of removed) {
    counts.removed += 1;
    flagged.add(timeline.barOf(n.tick));
  }

  // Bars that hold at least one note.
  const barsWithNotes = new Set<number>(solved.sliceBar);
  const total = barsWithNotes.size;
  const blockedBefore = new Set<number>();
  solved.sliceBar.forEach((bar, i) => {
    if (!solved.sliceOriginalPlayable[i]) blockedBefore.add(bar);
  });

  return {
    counts,
    playableBarsBefore: total === 0 ? 1 : (total - blockedBefore.size) / total,
    playableBarsAfter: total === 0 ? 1 : (total - unplayableBars.size) / total,
    difficultyByBar: difficultyByBar(solved),
    flaggedBars: [...flagged].sort((a, b) => a - b),
    difficultyByBarBefore: difficultyBefore,
  };
}
