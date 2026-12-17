import { describe, expect, it } from 'vitest';
import { adapt, alternativePlacements, validateShape } from '../../src/engine';
import type { AdaptedNote, Finger, HandProfile, Instrument, NoteEvent, Placement } from '../../src/engine/types';
import {
  BASS,
  DOUBLE_PROFILES,
  EIGHTH,
  FULL_HAND,
  GUITAR,
  NO_MIDDLE,
  SINGLE_PROFILES,
  TPQ,
  chord,
  line,
  note,
  profile,
  randomSequence,
  soundingAtOnsets,
} from './helpers';

const LEVELS = ['fingeringOnly', 'sameNotes', 'playableFirst'] as const;

/** Checks every slice of a result with the independent validator of 5.4. */
function expectValidShapes(
  result: AdaptedNote[],
  inst: Instrument,
  prof: HandProfile,
  label: string,
  removed: NoteEvent[] = [],
): void {
  for (const sounding of soundingAtOnsets(result, removed)) {
    const playable = sounding.filter((n) => n.change !== 'unplayable' && !n.fx.tapped);
    const violations = validateShape(
      playable.map((n) => ({ string: n.placement.string, fret: n.placement.fret, finger: n.placement.finger })),
      inst,
      prof,
    );
    expect(violations, `${label} at tick ${sounding[0]?.tick}`).toEqual([]);
  }
}

describe('forbidden finger and validity on random sequences (11.1)', () => {
  const profiles = [...SINGLE_PROFILES, ...DOUBLE_PROFILES];

  it('never uses an unavailable finger and only produces valid shapes, on 500 sequences per profile', () => {
    let unplayableAtPlayableFirst = 0;
    for (let seed = 1; seed <= 500; seed++) {
      const inst = seed % 5 === 0 ? BASS : GUITAR;
      const notes = randomSequence(inst, seed);
      const level = LEVELS[seed % 3];
      for (const prof of profiles) {
        const result = adapt(notes, inst, prof, level);
        for (const n of result.notes) {
          const f = n.placement.finger;
          if (f !== null) {
            expect(prof.unavailable.includes(f), `seed ${seed} finger ${f}`).toBe(false);
            // The thumb is disabled in these profiles.
            expect(f).not.toBe(0);
          }
          if (level === 'playableFirst' && n.change === 'unplayable') unplayableAtPlayableFirst++;
        }
        expectValidShapes(
          result.notes,
          inst,
          prof,
          `seed ${seed} profile ${prof.unavailable.join('')} ${level}`,
          result.removed,
        );
        // Nothing is lost silently: every input note is either kept or logged as removed.
        expect(result.notes.length + result.removed.length).toBe(notes.length);
      }
    }
    expect(unplayableAtPlayableFirst).toBe(0);
  });
});

describe('fidelity (11.1)', () => {
  it('keeps strings and frets at the fingering only level', () => {
    for (let seed = 600; seed < 660; seed++) {
      const notes = randomSequence(GUITAR, seed);
      const result = adapt(notes, GUITAR, NO_MIDDLE, 'fingeringOnly');
      expect(result.removed).toEqual([]);
      const byId = new Map(result.notes.map((n) => [n.id, n]));
      for (const n of notes) {
        const out = byId.get(n.id);
        expect(out).toBeDefined();
        expect(out!.placement.string).toBe(n.string);
        expect(out!.placement.fret).toBe(n.fret);
        expect(out!.pitch).toBe(n.pitch);
      }
    }
  });

  it('keeps the set of (tick, pitch) pairs at the same notes level', () => {
    for (let seed = 700; seed < 760; seed++) {
      const inst = seed % 4 === 0 ? BASS : GUITAR;
      const notes = randomSequence(inst, seed);
      for (const prof of [NO_MIDDLE, profile([3]), profile([1, 2])]) {
        const result = adapt(notes, inst, prof, 'sameNotes');
        const before = notes.map((n) => `${n.tick}:${n.pitch}`).sort();
        const after = result.notes.map((n) => `${n.tick}:${n.pitch}`).sort();
        expect(after).toEqual(before);
        expect(result.removed).toEqual([]);
        // A placement always sounds the pitch of its note.
        for (const n of result.notes) {
          expect(inst.tuning[n.placement.string - 1] + inst.capo + n.placement.fret).toBe(n.pitch);
        }
      }
    }
  });
});

describe('determinism (11.1)', () => {
  it('gives exactly the same result twice', () => {
    for (let seed = 800; seed < 830; seed++) {
      const notes = randomSequence(GUITAR, seed, 30);
      const a = adapt(notes, GUITAR, NO_MIDDLE, 'playableFirst');
      const b = adapt(notes, GUITAR, NO_MIDDLE, 'playableFirst');
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    }
  });

  it('does not mutate its input', () => {
    const notes = randomSequence(GUITAR, 42, 30);
    const snapshot = JSON.stringify(notes);
    adapt(notes, GUITAR, NO_MIDDLE, 'playableFirst');
    expect(JSON.stringify(notes)).toBe(snapshot);
  });
});

describe('held notes (5.2)', () => {
  it('keeps a held bass note in place while the melody moves above it', () => {
    // Low G held for a whole bar under a melody on the upper strings.
    const held = note(GUITAR, 0, 6, 3, { duration: 4 * TPQ, id: 'bass' });
    const melody = line(GUITAR, [[2, 3], [1, 3], [1, 5], [2, 5], [1, 3], [2, 3], [1, 5], [2, 5]]);
    for (const prof of [FULL_HAND, NO_MIDDLE, profile([4])]) {
      for (const level of LEVELS) {
        const result = adapt([held, ...melody], GUITAR, prof, level);
        const bass = result.notes.find((n) => n.id === 'bass')!;
        expect(bass.change).not.toBe('unplayable');
        expect(bass.placement.finger).not.toBeNull();
        // Every slice that contains the held note is a valid hand shape around it.
        expectValidShapes(result.notes, GUITAR, prof, `held ${level}`);
        for (const n of result.notes) {
          if (n.id === 'bass' || n.placement.finger === null) continue;
          if (n.placement.finger === bass.placement.finger) {
            // The finger that holds the bass can only play elsewhere as a barre at the same fret.
            expect(n.placement.fret).toBe(bass.placement.fret);
          }
        }
      }
    }
  });

  it('gives a tied note the placement of the note it prolongs', () => {
    const first = note(GUITAR, 0, 3, 7, { duration: TPQ, id: 'a' });
    const tied = note(GUITAR, TPQ, 3, 7, { duration: TPQ, id: 'b', fx: { tied: true } });
    const next = note(GUITAR, 2 * TPQ, 2, 8, { duration: TPQ, id: 'c' });
    const result = adapt([first, tied, next], GUITAR, NO_MIDDLE, 'sameNotes');
    const a = result.notes.find((n) => n.id === 'a')!;
    const b = result.notes.find((n) => n.id === 'b')!;
    expect(b.placement).toEqual(a.placement);
  });

  it('holds a let ring note until its string is used again or the bar ends', () => {
    const ring = note(GUITAR, 0, 5, 3, { duration: EIGHTH, id: 'ring', fx: { letRing: true } });
    const others = line(GUITAR, [[4, 2], [3, 0], [2, 1], [3, 0], [4, 2]], EIGHTH);
    const result = adapt([ring, ...others], GUITAR, NO_MIDDLE, 'fingeringOnly');
    const r = result.notes.find((n) => n.id === 'ring')!;
    // C major arpeggio: the ringing C keeps its finger, so the notes above avoid it.
    for (const n of result.notes) {
      if (n.id !== 'ring' && n.placement.finger !== null) expect(n.placement.finger).not.toBe(r.placement.finger);
    }
  });
});

describe('chromatic line, frets 1 to 4 on one string (11.1)', () => {
  const chromatic = () => line(GUITAR, [[3, 1], [3, 2], [3, 3], [3, 4]]);

  it('gets fingers 1, 2, 3, 4 with a full hand', () => {
    for (const level of LEVELS) {
      const result = adapt(chromatic(), GUITAR, FULL_HAND, level);
      expect(result.notes.map((n) => n.placement.finger)).toEqual([1, 2, 3, 4]);
      expect(result.notes.every((n) => n.change === null)).toBe(true);
    }
  });

  it('stays playable without the middle finger', () => {
    for (const level of LEVELS) {
      const result = adapt(chromatic(), GUITAR, NO_MIDDLE, level);
      expect(result.removed).toEqual([]);
      for (const n of result.notes) {
        expect(n.change).not.toBe('unplayable');
        expect(n.placement.finger).not.toBe(2);
        expect(n.placement.finger).not.toBeNull();
      }
      expect(result.report.counts.unplayable).toBe(0);
      expect(result.report.playableBarsAfter).toBe(1);
    }
  });

  it('reports the refingered notes against the full hand fingering', () => {
    const result = adapt(chromatic(), GUITAR, NO_MIDDLE, 'fingeringOnly');
    expect(result.report.counts.refingered).toBeGreaterThan(0);
    expect(result.notes.some((n) => n.change === 'refingered')).toBe(true);
  });
});

describe('legato (5.6)', () => {
  it('turns an impossible hammer-on into a plain attack, never into a wrong note', () => {
    // Only the index is available: fret 5 to fret 7 on one string cannot be hammered.
    const onlyIndex = profile([2, 3, 4]);
    const a = note(GUITAR, 0, 3, 5, { id: 'a' });
    const b = note(GUITAR, EIGHTH, 3, 7, { id: 'b', fx: { hammerOrPull: true } });
    for (const level of LEVELS) {
      const result = adapt([a, b], GUITAR, onlyIndex, level);
      const out = result.notes.find((n) => n.id === 'b')!;
      expect(out.change).toBe('legatoRemoved');
      expect(out.pitch).toBe(b.pitch);
      expect(result.notes.find((n) => n.id === 'a')!.pitch).toBe(a.pitch);
      expect(result.report.counts.legatoRemoved).toBe(1);
      expect(result.removed).toEqual([]);
    }
  });

  it('keeps a hammer-on that the profile can play, on one string with two fingers in order', () => {
    const a = note(GUITAR, 0, 3, 5, { id: 'a' });
    const b = note(GUITAR, EIGHTH, 3, 7, { id: 'b', fx: { hammerOrPull: true } });
    const result = adapt([a, b], GUITAR, NO_MIDDLE, 'sameNotes');
    const oa = result.notes.find((n) => n.id === 'a')!;
    const ob = result.notes.find((n) => n.id === 'b')!;
    expect(ob.change).not.toBe('legatoRemoved');
    expect(ob.placement.string).toBe(oa.placement.string);
    expect(ob.placement.finger).not.toBe(2);
    expect(ob.placement.finger!).toBeGreaterThan(oa.placement.finger!);
  });

  it('accepts a hammer-on from an open string and a pull-off to an open string', () => {
    const notes = [
      note(GUITAR, 0, 3, 0, { id: 'a' }),
      note(GUITAR, EIGHTH, 3, 2, { id: 'b', fx: { hammerOrPull: true } }),
      note(GUITAR, 2 * EIGHTH, 3, 0, { id: 'c', fx: { hammerOrPull: true } }),
    ];
    const result = adapt(notes, GUITAR, profile([2, 3, 4]), 'fingeringOnly');
    expect(result.report.counts.legatoRemoved).toBe(0);
  });

  it('keeps both notes of a slide on one string with one finger', () => {
    const a = note(GUITAR, 0, 2, 5, { id: 'a' });
    const b = note(GUITAR, EIGHTH, 2, 7, { id: 'b', fx: { slide: true } });
    const result = adapt([a, b], GUITAR, NO_MIDDLE, 'sameNotes');
    const oa = result.notes.find((n) => n.id === 'a')!;
    const ob = result.notes.find((n) => n.id === 'b')!;
    expect(ob.placement.string).toBe(oa.placement.string);
    expect(ob.placement.finger).toBe(oa.placement.finger);
  });
});

describe('locks (5.1)', () => {
  it('respects a locked placement and reorganises the neighbours around it', () => {
    // C D E F G in first position, fast.
    const notes = line(GUITAR, [[2, 1], [2, 3], [1, 0], [1, 1], [1, 3]], 0, { ms: 125 });
    const free = adapt(notes, GUITAR, NO_MIDDLE, 'sameNotes');
    const lockedId = notes[2].id;
    // Lock the E on the third string, ninth fret.
    const lock: Placement = { string: 3, fret: 9, finger: null, barre: false };
    const locked = adapt(notes, GUITAR, NO_MIDDLE, 'sameNotes', { [lockedId]: lock });

    const target = locked.notes.find((n) => n.id === lockedId)!;
    expect(target.placement.string).toBe(3);
    expect(target.placement.fret).toBe(9);
    expect(target.placement.finger).not.toBeNull();
    expect(target.placement.finger).not.toBe(2);
    expect(target.change).toBe('moved');

    // The pitches are untouched.
    expect(locked.notes.map((n) => n.pitch)).toEqual(notes.map((n) => n.pitch));
    // At least one neighbour followed the locked note up the neck.
    const neighbours = [1, 3].map((i) => ({
      free: free.notes.find((n) => n.id === notes[i].id)!.placement,
      locked: locked.notes.find((n) => n.id === notes[i].id)!.placement,
    }));
    expect(neighbours.some((p) => p.free.string !== p.locked.string || p.free.fret !== p.locked.fret)).toBe(true);
    expect(neighbours.some((p) => p.locked.fret >= 5)).toBe(true);
  });

  it('respects a locked finger', () => {
    const notes = line(GUITAR, [[3, 5], [3, 7]]);
    const lock: Placement = { string: 3, fret: 7, finger: 4, barre: false };
    const result = adapt(notes, GUITAR, NO_MIDDLE, 'sameNotes', { [notes[1].id]: lock });
    expect(result.notes[1].placement.finger).toBe(4);
  });
});

describe('bass (11.1)', () => {
  it('fingers a line in the low positions 1, 2, 4 when the ring finger is unavailable', () => {
    const notes = line(BASS, [[4, 1], [4, 2], [4, 3], [3, 1], [3, 2], [3, 3]]);
    for (const level of LEVELS) {
      const result = adapt(notes, BASS, profile([3]), level);
      expect(result.notes.map((n) => n.placement.finger)).toEqual([1, 2, 4, 1, 2, 4]);
      expect(result.report.counts.unplayable).toBe(0);
    }
  });
});

describe('special notes (5.2, 5.10)', () => {
  it('leaves a tapped note alone, without a fretting hand finger', () => {
    const notes = [
      note(GUITAR, 0, 2, 5, { id: 'a' }),
      note(GUITAR, EIGHTH, 2, 12, { id: 't', fx: { tapped: true } }),
      note(GUITAR, 2 * EIGHTH, 2, 8, { id: 'c' }),
    ];
    const result = adapt(notes, GUITAR, NO_MIDDLE, 'playableFirst');
    const t = result.notes.find((n) => n.id === 't')!;
    expect(t.placement).toEqual({ string: 2, fret: 12, finger: null, barre: false });
    expect(t.change).toBeNull();
  });

  it('keeps dead notes and natural harmonics where they are', () => {
    const notes = [
      note(GUITAR, 0, 4, 5, { id: 'd', fx: { dead: true } }),
      note(GUITAR, EIGHTH, 3, 12, { id: 'h', fx: { harmonic: true } }),
    ];
    const result = adapt(notes, GUITAR, NO_MIDDLE, 'playableFirst');
    expect(result.notes.find((n) => n.id === 'd')!.placement.fret).toBe(5);
    expect(result.notes.find((n) => n.id === 'd')!.placement.string).toBe(4);
    expect(result.notes.find((n) => n.id === 'h')!.placement.fret).toBe(12);
    expect(result.notes.find((n) => n.id === 'h')!.placement.finger).not.toBeNull();
  });

  it('uses open strings without a finger', () => {
    const result = adapt(line(GUITAR, [[1, 0], [2, 0], [3, 0]]), GUITAR, NO_MIDDLE, 'sameNotes');
    for (const n of result.notes) {
      expect(n.placement.finger).toBeNull();
      expect(n.placement.fret).toBe(0);
      expect(n.change).toBeNull();
    }
  });

  it('works with a capo, a seven string guitar and a five string bass', () => {
    const capo: Instrument = { ...GUITAR, capo: 3 };
    const withCapo = adapt(line(capo, [[3, 1], [3, 2], [3, 3], [2, 1]]), capo, NO_MIDDLE, 'sameNotes');
    expect(withCapo.report.counts.unplayable).toBe(0);
    for (const n of withCapo.notes) expect(capo.tuning[n.placement.string - 1] + 3 + n.placement.fret).toBe(n.pitch);

    const seven: Instrument = { ...GUITAR, tuning: [64, 59, 55, 50, 45, 40, 35] };
    const low = adapt(line(seven, [[7, 1], [7, 3], [6, 0], [6, 2]]), seven, NO_MIDDLE, 'playableFirst');
    expect(low.report.counts.unplayable).toBe(0);

    const five: Instrument = { ...BASS, tuning: [43, 38, 33, 28, 23] };
    const b = adapt(line(five, [[5, 1], [5, 3], [4, 1], [4, 3]]), five, profile([3]), 'playableFirst');
    expect(b.report.counts.unplayable).toBe(0);
  });

  it('allows the thumb on the lowest guitar string only when the option is on', () => {
    // F with the thumb on the low string: 1x3211 needs a thumb or a barre.
    const notes = chord(GUITAR, '1x3211');
    const noBarre = profile([2], { thumbOver: true });
    const result = adapt(notes, GUITAR, noBarre, 'fingeringOnly');
    for (const n of result.notes) {
      if (n.placement.finger === 0) expect(n.placement.string).toBe(6);
    }
    const bass = adapt(line(BASS, [[4, 1], [4, 3]]), BASS, profile([], { thumbOver: true }), 'sameNotes');
    expect(bass.notes.every((n) => n.placement.finger !== 0)).toBe(true);
  });

  it('marks a slice unplayable below the playable first level and keeps it as written', () => {
    // Four different frets on four strings, with two fingers only.
    const notes = chord(GUITAR, 'x1234x');
    const result = adapt(notes, GUITAR, profile([2, 3]), 'fingeringOnly');
    expect(result.notes.every((n) => n.change === 'unplayable')).toBe(true);
    expect(result.notes.map((n) => n.placement.fret)).toEqual(notes.map((n) => n.fret));
    expect(result.report.counts.unplayable).toBe(4);
    expect(result.report.flaggedBars).toEqual([0]);
    expect(result.report.playableBarsAfter).toBe(0);
    expect(result.report.playableBarsBefore).toBe(0);
  });

  it('handles an empty track', () => {
    const result = adapt([], GUITAR, NO_MIDDLE, 'playableFirst');
    expect(result.notes).toEqual([]);
    expect(result.report.playableBarsAfter).toBe(1);
  });
});

describe('report (5.11)', () => {
  it('measures difficulty per bar between 0 and 10 and reports progress', () => {
    const notes = randomSequence(GUITAR, 77, 60);
    const ratios: number[] = [];
    const result = adapt(notes, GUITAR, NO_MIDDLE, 'playableFirst', undefined, (r) => ratios.push(r));
    expect(result.report.difficultyByBar.length).toBeGreaterThan(0);
    for (const d of result.report.difficultyByBar) {
      expect(d).toBeGreaterThanOrEqual(0);
      expect(d).toBeLessThanOrEqual(10);
    }
    expect(ratios.length).toBeGreaterThan(0);
    expect(ratios[ratios.length - 1]).toBe(1);
    for (let i = 1; i < ratios.length; i++) expect(ratios[i]).toBeGreaterThanOrEqual(ratios[i - 1]);
    const total = Object.values(result.report.counts).reduce((a, b) => a + b, 0);
    const changed = result.notes.filter((n) => n.change !== null).length + result.removed.length;
    expect(total).toBe(changed);
  });

  it('finds an already playable piece playable before and after', () => {
    const result = adapt(line(GUITAR, [[1, 0], [1, 1], [1, 3], [2, 0], [2, 1], [2, 3]]), GUITAR, NO_MIDDLE, 'playableFirst');
    expect(result.report.playableBarsBefore).toBe(1);
    expect(result.report.playableBarsAfter).toBe(1);
    expect(result.report.flaggedBars).toEqual([]);
  });
});

describe('other placements of a note (4.2, priority 2)', () => {
  it('lists every string and fret that sounds the pitch, inside the neck', () => {
    const [d4] = line(GUITAR, [[2, 3]]);
    expect(alternativePlacements(d4, GUITAR)).toEqual([
      { string: 2, fret: 3 },
      { string: 3, fret: 7 },
      { string: 4, fret: 12 },
      { string: 5, fret: 17 },
      { string: 6, fret: 22 },
    ]);
    // The lowest note of the instrument has one placement only.
    const [e2] = line(GUITAR, [[6, 0]]);
    expect(alternativePlacements(e2, GUITAR)).toEqual([{ string: 6, fret: 0 }]);
  });

  it('counts frets from the capo', () => {
    const capo: Instrument = { ...GUITAR, capo: 2 };
    const [a] = line(capo, [[1, 3]]);
    for (const option of alternativePlacements(a, capo)) {
      expect(capo.tuning[option.string - 1] + capo.capo + option.fret).toBe(a.pitch);
      expect(option.fret).toBeGreaterThanOrEqual(0);
      expect(option.fret + capo.capo).toBeLessThanOrEqual(capo.fretCount);
    }
  });
});

describe('performance (11.1)', () => {
  it('adapts 3 000 notes in less than 5 seconds', () => {
    const notes: NoteEvent[] = [];
    let seed = 9000;
    let offset = 0;
    while (notes.length < 3000) {
      const part = randomSequence(GUITAR, seed++, 24);
      const end = Math.max(...part.map((n) => n.tick + n.durationTicks));
      for (const n of part) notes.push({ ...n, id: `p${notes.length}`, tick: n.tick + offset });
      offset += end;
    }
    const started = performance.now();
    const result = adapt(notes.slice(0, 3000), GUITAR, NO_MIDDLE, 'playableFirst');
    const elapsed = performance.now() - started;
    expect(result.notes.length + result.removed.length).toBe(3000);
    expect(elapsed).toBeLessThan(5000);
  });
});

export type { Finger };
