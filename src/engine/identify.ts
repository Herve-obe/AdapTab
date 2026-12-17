// Chord recognition by template (docs/SPEC.md section 8.3).

import { CHORD_TYPES } from './chords';

export interface IdentifiedChord {
  root: number;
  type: string;
  score: number;
}

/**
 * Compares a set of pitch classes to the templates of the chord table for the
 * twelve roots. Score = template notes present, minus foreign notes, minus 2 for
 * each missing essential note. On a tie, the root equal to the bass wins, then
 * the simpler chord.
 */
export function identifyChord(pitchClasses: number[], bass: number): IdentifiedChord | null {
  const present = new Set(pitchClasses.map((p) => ((p % 12) + 12) % 12));
  if (present.size < 2) return null;
  const bassPc = ((bass % 12) + 12) % 12;

  let best: IdentifiedChord | null = null;
  let bestSize = 0;
  for (let root = 0; root < 12; root++) {
    for (const type of CHORD_TYPES) {
      const template = new Set(type.intervals.map((i) => (root + i) % 12));
      const omissible = new Set(type.omissible.map((i) => (root + i) % 12));
      let score = 0;
      for (const pc of template) {
        if (present.has(pc)) score += 1;
        else if (!omissible.has(pc)) score -= 2;
      }
      for (const pc of present) if (!template.has(pc)) score -= 1;
      if (best === null) {
        best = { root, type: type.symbol, score };
        bestSize = template.size;
        continue;
      }
      let better = false;
      if (score > best.score) better = true;
      else if (score === best.score) {
        const bassWins = root === bassPc && best.root !== bassPc;
        const bassLoses = root !== bassPc && best.root === bassPc;
        if (bassWins) better = true;
        else if (!bassLoses && template.size < bestSize) better = true;
      }
      if (better) {
        best = { root, type: type.symbol, score };
        bestSize = template.size;
      }
    }
  }
  if (best === null || best.score < 2) return null;
  return best;
}
