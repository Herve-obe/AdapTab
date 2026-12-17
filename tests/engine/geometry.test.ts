import { describe, expect, it } from 'vitest';
import { fretDistance, pressPoint, spanMm } from '../../src/engine/geometry';

describe('geometry (5.3)', () => {
  it('gives the press points of frets 1 to 4 on a 648 mm scale', () => {
    const expected = [18.2, 53.5, 86.9, 118.4];
    expected.forEach((mm, i) => {
      expect(Math.abs(pressPoint(i + 1, 648) - mm)).toBeLessThanOrEqual(0.1);
    });
  });

  it('places the twelfth fret at half the scale length', () => {
    expect(fretDistance(12, 648)).toBeCloseTo(324, 6);
    expect(fretDistance(0, 648)).toBe(0);
  });

  it('measures spans symmetrically and shrinks them up the neck', () => {
    expect(spanMm(1, 4, 648)).toBeCloseTo(spanMm(4, 1, 648), 9);
    expect(spanMm(1, 4, 648)).toBeGreaterThan(spanMm(9, 12, 648));
    // One finger per fret in first position sits exactly at the comfort span of 1 and 4.
    expect(spanMm(1, 4, 648)).toBeLessThanOrEqual(105);
    // The 1, 2, 4 technique of the bass in the low positions is within the maximal span.
    expect(spanMm(1, 3, 864)).toBeLessThanOrEqual(135);
  });
});
