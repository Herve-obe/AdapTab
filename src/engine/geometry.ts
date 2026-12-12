// Fretboard geometry in millimetres (docs/SPEC.md section 5.3).

/** Distance from the nut to fret n, for a scale length L in millimetres. */
export function fretDistance(n: number, scaleLengthMm: number): number {
  return scaleLengthMm * (1 - Math.pow(2, -n / 12));
}

/** Point where the finger presses at fret n: the middle of the fret space. Fret 0 is the nut. */
export function pressPoint(n: number, scaleLengthMm: number): number {
  if (n <= 0) return 0;
  return (fretDistance(n - 1, scaleLengthMm) + fretDistance(n, scaleLengthMm)) / 2;
}

/** Span between two fingers placed at frets a and b. */
export function spanMm(a: number, b: number, scaleLengthMm: number): number {
  return Math.abs(pressPoint(a, scaleLengthMm) - pressPoint(b, scaleLengthMm));
}
