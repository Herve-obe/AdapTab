import { describe, expect, it } from 'vitest';
import { WEIGHTS, bestChordChange, pressPoint, voicingChange } from '../../src/engine';
import type { ChordChange, FingerMoveKind } from '../../src/engine';
import { parseChordSymbol, type ChordSpec } from '../../src/engine/chords';
import { chooseVoicingPath, type Voicing } from '../../src/engine/voicings';
import type { Finger, Instrument } from '../../src/engine/types';
import { FULL_HAND, GUITAR, NO_MIDDLE, profile } from './helpers';

/**
 * A position written by hand: frets and fingers from the lowest string to the
 * highest, `x` for a muted string, `-` for no finger.
 */
function shape(frets: string, fingers: string, position: number | null, inst: Instrument = GUITAR): Voicing {
  const strings = inst.tuning.length;
  const fretList = [...frets].map((c) => (c === 'x' ? null : Number(c)));
  const fingerList = [...fingers].map((c) => (c === '-' ? null : (Number(c) as Finger)));
  const fretted = fretList.filter((f): f is number => f !== null && f > 0);
  return {
    frets: fretList,
    fingers: fingerList,
    barre: fingerList.map((f) => f !== null && fingerList.filter((g) => g === f).length > 1),
    pitches: fretList.map((f, i) => (f === null ? null : inst.tuning[strings - 1 - i] + inst.capo + f)),
    cost: 0,
    score: 0,
    label: 'easy',
    position,
    baseFret: fretted.length > 0 ? Math.min(...fretted) : 1,
    omitted: [],
    inverted: false,
  };
}

function spec(symbol: string): ChordSpec {
  const parsed = parseChordSymbol(symbol);
  if (!parsed) throw new Error(`unknown chord ${symbol}`);
  return parsed;
}

function kinds(change: ChordChange): Record<number, FingerMoveKind> {
  return Object.fromEntries(change.fingers.map((m) => [m.finger, m.kind]));
}

const FINGER_COST: Record<FingerMoveKind, number> = {
  kept: 0,
  slide: WEIGHTS.sameFingerSameString,
  roll: WEIGHTS.sameFingerRoll,
  jump: WEIGHTS.sameFingerJump,
  placed: 0,
  lifted: 0,
};

const C = shape('x32010', '-32-1-', 1);
const A_MINOR = shape('x02210', '--231-', 1);
const E = shape('022100', '-231--', 1);

describe('cost of a change between two positions (5.6 applied to 8.4)', () => {
  it('costs nothing when the shape does not change', () => {
    const change = voicingChange(C, C, GUITAR, FULL_HAND);
    expect(change.cost).toBe(0);
    expect(change.label).toBe('easy');
    expect(change.shiftFrets).toBe(0);
    expect(kinds(change)).toEqual({ 1: 'kept', 2: 'kept', 3: 'kept' });
  });

  it('C to A minor: index and middle finger stay, the ring finger jumps', () => {
    const change = voicingChange(C, A_MINOR, GUITAR, FULL_HAND);
    expect(kinds(change)).toEqual({ 1: 'kept', 2: 'kept', 3: 'jump' });
    expect(change.cost).toBe(WEIGHTS.sameFingerJump);
    expect(change.shiftFrets).toBe(0);
  });

  it('E to A minor: the three fingers roll to the neighbouring string', () => {
    const change = voicingChange(E, A_MINOR, GUITAR, FULL_HAND);
    expect(kinds(change)).toEqual({ 1: 'roll', 2: 'roll', 3: 'roll' });
    expect(change.cost).toBe(3 * WEIGHTS.sameFingerRoll);
  });

  it('a finger of a barre is kept when one of its strings does not move', () => {
    const f = shape('xx3211', '--3211', 1);
    const change = voicingChange(f, C, GUITAR, FULL_HAND);
    expect(kinds(change)).toEqual({ 1: 'kept', 2: 'roll', 3: 'roll' });
    expect(change.cost).toBe(2 * WEIGHTS.sameFingerRoll);
  });

  it('tells the fingers to put down and the fingers to lift', () => {
    const eMinor = shape('022000', '-23---', 2);
    expect(kinds(voicingChange(E, eMinor, GUITAR, FULL_HAND))).toEqual({ 1: 'lifted', 2: 'kept', 3: 'kept' });
    expect(kinds(voicingChange(eMinor, E, GUITAR, FULL_HAND))).toEqual({ 1: 'placed', 2: 'kept', 3: 'kept' });
    // Neither costs anything in table 5.6; only the hand position differs here.
    expect(voicingChange(E, eMinor, GUITAR, FULL_HAND).shiftFrets).toBe(1);
  });

  it('a power chord moved two frets up: every finger slides, the shift is eased by the slide', () => {
    const low = shape('577xxx', '134---', 5);
    const high = shape('799xxx', '134---', 7);
    const change = voicingChange(low, high, GUITAR, FULL_HAND);
    expect(kinds(change)).toEqual({ 1: 'slide', 3: 'slide', 4: 'slide' });
    expect(change.shiftFrets).toBe(2);
    const distance = pressPoint(7, GUITAR.scaleLengthMm) - pressPoint(5, GUITAR.scaleLengthMm);
    const shift = (WEIGHTS.shiftBase + distance / WEIGHTS.shiftMmPerUnit) * WEIGHTS.shiftSlideFactor;
    expect(change.cost).toBeCloseTo(3 * WEIGHTS.sameFingerSameString + shift, 3);
    // Back towards the nut: same cost, opposite direction.
    const back = voicingChange(high, low, GUITAR, FULL_HAND);
    expect(back.shiftFrets).toBe(-2);
    expect(back.cost).toBe(change.cost);
  });

  it('an open string halves the cost of the shift (5.6)', () => {
    const fretted = voicingChange(shape('x355xx', '-134--', 3), shape('xx7989', '--1324', 7), GUITAR, FULL_HAND);
    const open = voicingChange(shape('x355xx', '-134--', 3), shape('xx0989', '---213', 8), GUITAR, FULL_HAND);
    const mm = (to: number) => pressPoint(to, GUITAR.scaleLengthMm) - pressPoint(3, GUITAR.scaleLengthMm);
    const fingers = (c: ChordChange) => c.fingers.reduce((sum, m) => sum + FINGER_COST[m.kind], 0);
    expect(fretted.cost - fingers(fretted)).toBeCloseTo(WEIGHTS.shiftBase + mm(7) / WEIGHTS.shiftMmPerUnit, 3);
    expect(open.cost - fingers(open)).toBeCloseTo(
      (WEIGHTS.shiftBase + mm(8) / WEIGHTS.shiftMmPerUnit) * WEIGHTS.shiftEasedFactor,
      3,
    );
  });

  it('counts the shift from the capo', () => {
    const capo: Instrument = { ...GUITAR, capo: 3 };
    const low = shape('133xxx', '134---', 1, capo);
    const high = shape('355xxx', '134---', 3, capo);
    const withCapo = voicingChange(low, high, capo, FULL_HAND);
    const without = voicingChange(low, high, GUITAR, FULL_HAND);
    expect(withCapo.shiftFrets).toBe(2);
    // Frets are narrower above the capo: the same two frets are a shorter way.
    expect(withCapo.cost).toBeLessThan(without.cost);
  });

  it('labels the cost with the thresholds of the weights', () => {
    expect(WEIGHTS.chordChangeEasyBelow).toBe(WEIGHTS.sameFingerJump);
    expect(WEIGHTS.chordChangeHardAbove).toBe(2 * WEIGHTS.sameFingerJump);
    // One roll: below the first threshold.
    const roll = voicingChange(shape('xx2xxx', '--2---', 2), shape('xxx2xx', '---2--', 2), GUITAR, FULL_HAND);
    expect(roll.cost).toBe(WEIGHTS.sameFingerRoll);
    expect(roll.label).toBe('easy');
    // One jump is exactly the first threshold: medium.
    expect(voicingChange(C, A_MINOR, GUITAR, FULL_HAND).label).toBe('medium');
    // Two jumps are exactly the second threshold: still medium.
    const two = voicingChange(shape('x32xxx', '-32---', 2), shape('xxxx23', '----23', 2), GUITAR, FULL_HAND);
    expect(two.cost).toBe(2 * WEIGHTS.sameFingerJump);
    expect(two.label).toBe('medium');
    // G to D with three fingers, two jumps and a roll: hard.
    const three = voicingChange(shape('320003', '21---3', 2), shape('xx0232', '---132', 2), GUITAR, FULL_HAND);
    expect(kinds(three)).toEqual({ 1: 'jump', 2: 'jump', 3: 'roll' });
    expect(three.cost).toBe(2 * WEIGHTS.sameFingerJump + WEIGHTS.sameFingerRoll);
    expect(three.label).toBe('hard');
  });

  it('leaves its arguments untouched', () => {
    const a = shape('x32010', '-32-1-', 1);
    const b = shape('320003', '21---3', 2);
    const before = JSON.stringify([a, b]);
    voicingChange(a, b, GUITAR, FULL_HAND);
    expect(JSON.stringify([a, b])).toBe(before);
  });
});

describe('best pair of positions for two chords (8.4, priority 2)', () => {
  const PROFILES = [FULL_HAND, NO_MIDDLE, profile([3, 4]), profile([1]), profile([2], { handSize: 'S' })];
  const PAIRS: Array<[string, string]> = [
    ['C', 'G'],
    ['G', 'D'],
    ['E', 'Am'],
    ['Am', 'F'],
    ['D', 'A'],
    ['F', 'Bb'],
    ['Bm', 'F#m'],
    ['Dm', 'G7'],
    ['Cmaj7', 'Dm7'],
    ['E', 'B7'],
    ['A5', 'D5'],
    ['D/F#', 'G'],
  ];

  it('shows the pair of the chord sheets and its cost', () => {
    for (const p of PROFILES) {
      for (const [a, b] of PAIRS) {
        const result = bestChordChange(spec(a), spec(b), GUITAR, p);
        const [from, to] = chooseVoicingPath([spec(a), spec(b)], GUITAR, p);
        expect(result.from, `${a} ${b}`).toBe(from);
        expect(result.to, `${a} ${b}`).toBe(to);
        expect(result.from, `${a} ${b}`).not.toBeNull();
        expect(result.to, `${a} ${b}`).not.toBeNull();
        expect(result.change).toEqual(voicingChange(from!, to!, GUITAR, p));
      }
    }
  });

  it('never asks for a finger the profile cannot use', () => {
    for (const p of PROFILES) {
      for (const [a, b] of PAIRS) {
        const { from, to, change } = bestChordChange(spec(a), spec(b), GUITAR, p);
        const used = [...from!.fingers, ...to!.fingers].filter((f): f is Finger => f !== null);
        for (const f of used) expect(p.unavailable, `${a} ${b}`).not.toContain(f);
        for (const m of change!.fingers) expect(p.unavailable, `${a} ${b}`).not.toContain(m.finger);
        // Every finger of both shapes is accounted for, once.
        expect(change!.fingers.map((m) => m.finger)).toEqual([...new Set(used)].sort((x, y) => x - y));
      }
    }
  });

  it('the cost is the sum of the finger moves, plus the shift when the hand moves', () => {
    let shifted = 0;
    let still = 0;
    for (const p of PROFILES) {
      for (const [a, b] of PAIRS) {
        const { from, to, change } = bestChordChange(spec(a), spec(b), GUITAR, p);
        const fingers = change!.fingers.reduce((sum, m) => sum + FINGER_COST[m.kind], 0);
        const both = from!.position !== null && to!.position !== null;
        expect(change!.shiftFrets).toBe(both ? to!.position! - from!.position! : 0);
        if (change!.shiftFrets === 0) {
          still++;
          expect(change!.cost, `${a} ${b}`).toBeCloseTo(fingers, 3);
        } else {
          shifted++;
          expect(change!.cost, `${a} ${b}`).toBeGreaterThan(fingers);
        }
        const expected =
          change!.cost < WEIGHTS.chordChangeEasyBelow ? 'easy' : change!.cost <= WEIGHTS.chordChangeHardAbove ? 'medium' : 'hard';
        expect(change!.label).toBe(expected);
      }
    }
    // Both cases are met by the list above.
    expect(still).toBeGreaterThan(0);
    expect(shifted).toBeGreaterThan(0);
  });

  it('the same chord twice keeps the hand where it is', () => {
    for (const p of PROFILES) {
      const { from, to, change } = bestChordChange(spec('F'), spec('F'), GUITAR, p);
      expect(to).toBe(from);
      expect(change).toMatchObject({ cost: 0, label: 'easy', shiftFrets: 0 });
      expect(change!.fingers.every((m) => m.kind === 'kept')).toBe(true);
    }
  });

  it('is deterministic', () => {
    const first = bestChordChange(spec('G'), spec('D'), GUITAR, NO_MIDDLE);
    const second = bestChordChange(spec('G'), spec('D'), GUITAR, NO_MIDDLE);
    expect(second).toEqual(first);
  });

  it('gives no cost when one of the chords has no playable position', () => {
    // Index and middle finger only: no position of C dim7 on a guitar in standard tuning.
    const twoFingers = profile([3, 4]);
    const result = bestChordChange(spec('G'), spec('Cdim7'), GUITAR, twoFingers);
    expect(result.from).not.toBeNull();
    expect(result.to).toBeNull();
    expect(result.change).toBeNull();
    const reversed = bestChordChange(spec('Cdim7'), spec('G'), GUITAR, twoFingers);
    expect(reversed.from).toBeNull();
    expect(reversed.change).toBeNull();
  });
});
