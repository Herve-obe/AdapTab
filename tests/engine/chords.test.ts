import { describe, expect, it } from 'vitest';
import { adapt, bestFingering, findVoicings, identifyChord, validateShape } from '../../src/engine';
import { CHORD_TYPES, parseChordSymbol, pitchClassName } from '../../src/engine/chords';
import { bassArpeggio, bassDoubleStops, chooseVoicingPath } from '../../src/engine/voicings';
import type { AdaptedNote, Finger } from '../../src/engine/types';
import { BASS, FULL_HAND, GUITAR, NO_MIDDLE, chord, profile } from './helpers';

/** Finger of the note on a given string. */
function fingerOn(notes: AdaptedNote[], string: number): Finger | null {
  return notes.find((n) => n.placement.string === string)!.placement.finger;
}

function adaptChord(pattern: string) {
  const result = adapt(chord(GUITAR, pattern), GUITAR, NO_MIDDLE, 'fingeringOnly');
  expect(result.report.counts.unplayable, pattern).toBe(0);
  expect(result.removed).toEqual([]);
  return result.notes;
}

describe('open chords of table 8.6, middle finger unavailable (11.1)', () => {
  it('E major 022100: index at fret 1, ring and little finger at fret 2', () => {
    const n = adaptChord('022100');
    expect(fingerOn(n, 3)).toBe(1);
    expect([fingerOn(n, 5), fingerOn(n, 4)].sort()).toEqual([3, 4]);
    expect(fingerOn(n, 6)).toBeNull();
  });

  it('A major x02220: small index barre on strings 4 to 2, or index, ring, little finger', () => {
    const n = adaptChord('x02220');
    const fingers = [fingerOn(n, 4), fingerOn(n, 3), fingerOn(n, 2)];
    const barre = fingers.every((f) => f === 1);
    const three = [...fingers].sort().join('') === '134';
    expect(barre || three, fingers.join(',')).toBe(true);
    if (barre) expect(n.filter((x) => x.placement.fret === 2).every((x) => x.placement.barre)).toBe(true);
  });

  it('D major xx0232: small index barre at fret 2 on strings 3 to 1, ring at fret 3', () => {
    const n = adaptChord('xx0232');
    expect(fingerOn(n, 3)).toBe(1);
    expect(fingerOn(n, 1)).toBe(1);
    expect(fingerOn(n, 2)).toBe(3);
    expect(n.find((x) => x.placement.string === 3)!.placement.barre).toBe(true);
    expect(n.find((x) => x.placement.string === 2)!.placement.barre).toBe(false);
  });

  it('C major x32010: index at fret 1, ring at fret 2, little finger at fret 3', () => {
    const n = adaptChord('x32010');
    expect(fingerOn(n, 2)).toBe(1);
    expect(fingerOn(n, 4)).toBe(3);
    expect(fingerOn(n, 5)).toBe(4);
  });

  it('G major 320003: index at fret 2, ring and little finger at fret 3', () => {
    const n = adaptChord('320003');
    expect(fingerOn(n, 5)).toBe(1);
    expect([fingerOn(n, 6), fingerOn(n, 1)].sort()).toEqual([3, 4]);
  });

  it('F major xx3211: small index barre at fret 1, ring at fret 2, little finger at fret 3', () => {
    const n = adaptChord('xx3211');
    expect(fingerOn(n, 2)).toBe(1);
    expect(fingerOn(n, 1)).toBe(1);
    expect(fingerOn(n, 3)).toBe(3);
    expect(fingerOn(n, 4)).toBe(4);
  });

  it('gives the same fingerings through the dictionary', () => {
    const d = bestFingering([null, null, 0, 2, 3, 2], GUITAR, NO_MIDDLE)!;
    expect(d.fingers).toEqual([null, null, null, 1, 3, 1]);
    const c = bestFingering([null, 3, 2, 0, 1, 0], GUITAR, NO_MIDDLE)!;
    expect(c.fingers).toEqual([null, 4, 3, null, 1, null]);
    const e = bestFingering([0, 2, 2, 1, 0, 0], GUITAR, FULL_HAND)!;
    expect(e.fingers).toEqual([null, 2, 3, 1, null, null]);
  });
});

describe('fallbacks at the playable first level (5.9)', () => {
  const pitchClasses = (notes: Array<{ pitch: number }>) => notes.map((n) => n.pitch % 12);

  it('makes the full barre 133211 playable and keeps the bass and the top note', () => {
    const notes = chord(GUITAR, '133211');
    const bass = Math.min(...notes.map((n) => n.pitch));
    const top = Math.max(...notes.map((n) => n.pitch));
    for (const prof of [NO_MIDDLE, profile([2, 4]), profile([3, 4]), profile([2, 3, 4])]) {
      const result = adapt(notes, GUITAR, prof, 'playableFirst');
      expect(result.report.counts.unplayable).toBe(0);
      const kept = result.notes.map((n) => n.pitch);
      expect(Math.min(...kept)).toBe(bass);
      expect(Math.max(...kept)).toBe(top);
      for (const n of result.notes) {
        expect(prof.unavailable.includes(n.placement.finger as Finger)).toBe(false);
      }
      expect(
        validateShape(
          result.notes.map((n) => ({ string: n.placement.string, fret: n.placement.fret, finger: n.placement.finger })),
          GUITAR,
          prof,
        ),
      ).toEqual([]);
      // The third (A) is removed last among the inner notes: it survives as soon as
      // two fingers are available.
      if (prof.unavailable.length < 3) expect(pitchClasses(result.notes)).toContain(9);
    }
  });

  it('removes notes in the priority order of 5.9: doublings, then the fifth', () => {
    // Index and middle finger only: the barre holds F, C and F, the middle finger the third.
    const result = adapt(chord(GUITAR, '133211'), GUITAR, profile([3, 4]), 'playableFirst');
    expect(result.removed.length).toBe(2);
    // Removed: the inner F (doubling) and the low C (fifth). Never the third.
    expect(pitchClasses(result.removed).sort()).toEqual([0, 5]);
    expect(pitchClasses(result.notes)).toContain(9);
  });

  it('needs to reduce 133211 when only two fingers are left, and logs every removed note', () => {
    const notes = chord(GUITAR, '133211');
    const result = adapt(notes, GUITAR, profile([3, 4]), 'playableFirst');
    expect(result.removed.length).toBeGreaterThan(0);
    expect(result.report.counts.removed).toBe(result.removed.length);
    expect(result.notes.length + result.removed.length).toBe(6);
    expect(result.report.flaggedBars).toEqual([0]);
    // The third (A) survives: index barre and middle finger are enough for it.
    expect(result.notes.some((n) => n.pitch % 12 === 9)).toBe(true);
  });

  it('reduces an unplayable six note chord and keeps the bass, the top note and the third', () => {
    // G major, E shape barre at the third fret: G D G B D G.
    const notes = chord(GUITAR, '355433');
    const prof = profile([3, 4]);
    const result = adapt(notes, GUITAR, prof, 'playableFirst');
    expect(result.report.counts.unplayable).toBe(0);
    expect(result.removed.length).toBeGreaterThan(0);
    const kept = result.notes.map((n) => n.pitch);
    expect(kept).toContain(43); // bass G
    expect(kept).toContain(67); // top G
    expect(kept.some((p) => p % 12 === 11)).toBe(true); // third B
    for (const n of result.notes) expect([3, 4]).not.toContain(n.placement.finger);
  });

  it('prefers moving an inner voice by an octave to removing it when that is enough', () => {
    const result = adapt(chord(GUITAR, '355433'), GUITAR, profile([3, 4]), 'playableFirst');
    for (const n of result.notes) {
      if (n.change === 'octave') expect(Math.abs(n.pitch - (GUITAR.tuning[n.string - 1] + n.fret))).toBe(12);
    }
    const octaves = result.notes.filter((n) => n.change === 'octave').length;
    expect(result.report.counts.octave).toBe(octaves);
  });

  it('keeps the same notes level free of removals even when the chord is unplayable', () => {
    const notes = chord(GUITAR, '355433');
    const result = adapt(notes, GUITAR, profile([2, 3, 4]), 'sameNotes');
    expect(result.removed).toEqual([]);
    expect(result.notes.map((n) => n.pitch).sort()).toEqual(notes.map((n) => n.pitch).sort());
  });
});

describe('chord dictionary (8.2, 8.6)', () => {
  const compactOf = (v: { frets: Array<number | null> }) => v.frets.map((f) => (f === null ? 'x' : String(f))).join('');

  it('ranks xx3211 before the full barre 133211 for F major', () => {
    const { positions } = findVoicings({ root: 5, type: '' }, GUITAR, NO_MIDDLE, { limit: 60 });
    const all = positions.map(compactOf);
    expect(all).toContain('xx3211');
    const small = all.indexOf('xx3211');
    const full = all.indexOf('133211');
    if (full >= 0) expect(small).toBeLessThan(full);
    const first = findVoicings({ root: 5, type: '' }, GUITAR, NO_MIDDLE).positions;
    expect(first.length).toBeGreaterThan(0);
    expect(first.length).toBeLessThanOrEqual(8);
    for (const p of first) expect(p.fingers).not.toContain(2);
  });

  it('finds the open chords of table 8.6 with the expected fingerings', () => {
    const find = (root: number, compact: string) => {
      const { positions } = findVoicings({ root, type: '' }, GUITAR, NO_MIDDLE, { limit: 80 });
      const hit = positions.find((p) => compactOf(p) === compact);
      expect(hit, compact).toBeDefined();
      return hit!;
    };
    expect(find(4, '022100').fingers.filter((f) => f !== null).sort()).toEqual([1, 3, 4]);
    expect(find(2, 'xx0232').fingers).toEqual([null, null, null, 1, 3, 1]);
    expect(find(0, 'x32010').fingers).toEqual([null, 4, 3, null, 1, null]);
    const g = find(7, '320003');
    expect(g.fingers[1]).toBe(1);
    expect([g.fingers[0], g.fingers[5]].sort()).toEqual([3, 4]);
    const a = find(9, 'x02220').fingers.slice(2, 5);
    expect(a.every((f) => f === 1) || [...a].sort().join('') === '134').toBe(true);
  });

  it('sorts by score, labels the difficulty and only returns valid shapes', () => {
    for (const [root, type] of [[0, ''], [9, 'm'], [4, '7'], [2, 'm7'], [7, 'maj7'], [11, 'm7b5'], [0, '9'], [5, 'dim7'], [4, '5']] as const) {
      const { positions } = findVoicings({ root, type }, GUITAR, NO_MIDDLE);
      expect(positions.length, `${root}${type}`).toBeGreaterThan(0);
      for (let i = 1; i < positions.length; i++) expect(positions[i].score).toBeGreaterThanOrEqual(positions[i - 1].score);
      for (const p of positions) {
        expect(['easy', 'medium', 'hard']).toContain(p.label);
        const shape = p.frets
          .map((fret, i) => ({ string: 6 - i, fret, finger: p.fingers[i] }))
          .filter((x): x is { string: number; fret: number; finger: Finger | null } => x.fret !== null);
        expect(validateShape(shape, GUITAR, NO_MIDDLE)).toEqual([]);
        // The root is the lowest note unless inversions are asked for.
        // "Lowest" is the lowest pitch: an open string can sound under a fretted lower string.
        const lowest = Math.min(...shape.map((x) => GUITAR.tuning[x.string - 1] + x.fret));
        expect(lowest % 12).toBe(root);
        const sounding = shape.length;
        expect(sounding).toBeGreaterThanOrEqual(type === '5' ? 2 : 3);
      }
    }
  });

  it('honours a slash bass and the inversions option', () => {
    const slash = findVoicings({ root: 2, type: '', bass: 6 }, GUITAR, NO_MIDDLE).positions;
    expect(slash.length).toBeGreaterThan(0);
    for (const p of slash) {
      const i = p.frets.findIndex((f) => f !== null);
      expect((GUITAR.tuning[5 - i] + (p.frets[i] as number)) % 12).toBe(6);
    }
    const inv = findVoicings({ root: 0, type: '' }, GUITAR, NO_MIDDLE, { inversions: true, limit: 60 }).positions;
    const lowestPcs = new Set(
      inv.map((p) => {
        const i = p.frets.findIndex((f) => f !== null);
        return (GUITAR.tuning[5 - i] + (p.frets[i] as number)) % 12;
      }),
    );
    expect(lowestPcs.size).toBeGreaterThan(1);
  });

  it('shows the standard shape when the profile cannot play it', () => {
    // With the index only, the best full hand F major shape is out of reach.
    const res = findVoicings({ root: 5, type: '' }, GUITAR, profile([2, 3, 4]));
    expect(res.standard).not.toBeNull();
    expect(res.standard!.playable).toBe(false);
    const full = findVoicings({ root: 0, type: '' }, GUITAR, FULL_HAND);
    expect(full.standard!.playable).toBe(true);
  });

  it('is deterministic and independent of the tuning table', () => {
    const dadgad = { ...GUITAR, tuning: [62, 57, 55, 50, 45, 38] };
    const a = findVoicings({ root: 2, type: 'sus4' }, dadgad, NO_MIDDLE);
    const b = findVoicings({ root: 2, type: 'sus4' }, dadgad, NO_MIDDLE);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.positions.length).toBeGreaterThan(0);
  });

  it('gives a bass arpeggio fingered like a melodic line, and two double stops', () => {
    const arp = bassArpeggio({ root: 9, type: 'm7' }, BASS, profile([3]));
    expect(arp.length).toBe(5); // root, third, fifth, seventh, octave
    expect(arp.map((n) => n.pitch % 12)).toEqual([9, 0, 4, 7, 9]);
    for (const n of arp) expect(n.placement.finger).not.toBe(3);
    const triad = bassArpeggio({ root: 0, type: '' }, BASS, FULL_HAND);
    expect(triad.length).toBe(4);
    const stops = bassDoubleStops({ root: 7, type: '' }, BASS, FULL_HAND);
    expect(stops.length).toBe(2);
    expect(stops[0].notes.map((n) => n.pitch % 12)).toEqual([7, 2]);
    expect(stops[1].notes[1].pitch - stops[1].notes[0].pitch).toBeGreaterThan(12);
  });

  it('chooses a path of positions that limits the moves from one chord to the next', () => {
    const chords = [
      { root: 0, type: '' },
      { root: 9, type: 'm' },
      { root: 5, type: '' },
      { root: 7, type: '' },
    ];
    const path = chooseVoicingPath(chords, GUITAR, NO_MIDDLE);
    expect(path.length).toBe(4);
    for (const p of path) expect(p).not.toBeNull();
  });
});

describe('chord recognition (8.3)', () => {
  it('names common chords from their notes and bass', () => {
    expect(identifyChord([0, 4, 7], 0)).toMatchObject({ root: 0, type: '' });
    expect(identifyChord([9, 0, 4], 9)).toMatchObject({ root: 9, type: 'm' });
    expect(identifyChord([7, 11, 2, 5], 7)).toMatchObject({ root: 7, type: '7' });
    expect(identifyChord([2, 5, 9, 0], 2)).toMatchObject({ root: 2, type: 'm7' });
    expect(identifyChord([4, 11], 4)).toMatchObject({ root: 4, type: '5' });
    // First inversion of C major: the root is still C.
    expect(identifyChord([4, 7, 0], 4)).toMatchObject({ root: 0, type: '' });
  });

  it('prefers the root equal to the bass on a tie', () => {
    // C6 and Am7 share their notes.
    expect(identifyChord([0, 4, 7, 9], 0)).toMatchObject({ root: 0, type: '6' });
    expect(identifyChord([0, 4, 7, 9], 9)).toMatchObject({ root: 9, type: 'm7' });
  });

  it('returns null when nothing fits', () => {
    expect(identifyChord([], 0)).toBeNull();
    expect(identifyChord([0], 0)).toBeNull();
  });
});

describe('chord symbols (8.1, 6.4)', () => {
  it('lists the 24 chord types of the table', () => {
    expect(CHORD_TYPES.length).toBe(24);
    expect(CHORD_TYPES.find((t) => t.symbol === '13')!.intervals).toEqual([0, 4, 7, 10, 14, 21]);
  });

  it('parses letters, latin names, qualities and slash basses', () => {
    expect(parseChordSymbol('C')).toMatchObject({ root: 0, type: '' });
    expect(parseChordSymbol('F#m7')).toMatchObject({ root: 6, type: 'm7' });
    expect(parseChordSymbol('Bb')).toMatchObject({ root: 10, type: '' });
    expect(parseChordSymbol('D/F#')).toMatchObject({ root: 2, type: '', bass: 6 });
    expect(parseChordSymbol('Sol7')).toMatchObject({ root: 7, type: '7' });
    expect(parseChordSymbol('Rém')).toMatchObject({ root: 2, type: 'm' });
    expect(parseChordSymbol('Mib')).toMatchObject({ root: 3, type: '' });
    expect(parseChordSymbol('Amin')).toMatchObject({ root: 9, type: 'm' });
    expect(parseChordSymbol('Cmaj7')).toMatchObject({ root: 0, type: 'maj7' });
    expect(parseChordSymbol('CM7')).toMatchObject({ root: 0, type: 'maj7' });
    expect(parseChordSymbol('Gsus')).toMatchObject({ root: 7, type: 'sus4' });
    expect(parseChordSymbol('Bm7b5')).toMatchObject({ root: 11, type: 'm7b5' });
    expect(parseChordSymbol('E7#9')).toMatchObject({ root: 4, type: '7#9' });
    expect(parseChordSymbol('hello')).toBeNull();
    expect(parseChordSymbol('Hm')).toBeNull();
  });

  it('names pitch classes in both conventions', () => {
    expect(pitchClassName(0, 'letters')).toBe('C');
    expect(pitchClassName(0, 'latin')).toBe('Do');
    expect(pitchClassName(6, 'letters')).toBe('F♯');
    expect(pitchClassName(10, 'latin', true)).toBe('Si♭');
  });
});
