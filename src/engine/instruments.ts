// Instruments and tunings provided with the application (docs/SPEC.md section 7.3).
// Tunings are MIDI notes from string 1 (highest) to the lowest, as everywhere in the engine.

import type { Instrument } from './types';

export type InstrumentId = 'guitar6' | 'guitar7' | 'bass4' | 'bass5';

export interface TuningPreset {
  id: string;
  instrument: InstrumentId;
  tuning: number[];
}

export const TUNING_PRESETS: TuningPreset[] = [
  { id: 'guitar-standard', instrument: 'guitar6', tuning: [64, 59, 55, 50, 45, 40] },
  { id: 'guitar-half-down', instrument: 'guitar6', tuning: [63, 58, 54, 49, 44, 39] },
  { id: 'guitar-drop-d', instrument: 'guitar6', tuning: [64, 59, 55, 50, 45, 38] },
  { id: 'guitar-dadgad', instrument: 'guitar6', tuning: [62, 57, 55, 50, 45, 38] },
  { id: 'guitar-open-g', instrument: 'guitar6', tuning: [62, 59, 55, 50, 43, 38] },
  { id: 'guitar-open-d', instrument: 'guitar6', tuning: [62, 57, 54, 50, 45, 38] },
  { id: 'guitar-open-e', instrument: 'guitar6', tuning: [64, 59, 56, 52, 47, 40] },
  { id: 'guitar7-standard', instrument: 'guitar7', tuning: [64, 59, 55, 50, 45, 40, 35] },
  { id: 'bass4-standard', instrument: 'bass4', tuning: [43, 38, 33, 28] },
  { id: 'bass4-drop-d', instrument: 'bass4', tuning: [43, 38, 33, 26] },
  { id: 'bass5-standard', instrument: 'bass5', tuning: [43, 38, 33, 28, 23] },
];

export const INSTRUMENT_IDS: InstrumentId[] = ['guitar6', 'guitar7', 'bass4', 'bass5'];

export function instrumentKind(id: InstrumentId): 'guitar' | 'bass' {
  return id === 'bass4' || id === 'bass5' ? 'bass' : 'guitar';
}

export function presetsFor(id: InstrumentId): TuningPreset[] {
  return TUNING_PRESETS.filter((p) => p.instrument === id);
}

export function defaultPreset(id: InstrumentId): TuningPreset {
  return presetsFor(id)[0];
}

/** Builds an engine instrument from a tuning, with the default scale length and fret count (5.1). */
export function makeInstrument(kind: 'guitar' | 'bass', tuning: number[], capo = 0): Instrument {
  return {
    kind,
    tuning: tuning.slice(),
    scaleLengthMm: kind === 'bass' ? 864 : 648,
    fretCount: kind === 'bass' ? 20 : 22,
    capo,
  };
}

/** A tuning read from a file: bass when its lowest string is below the low B of a seven string guitar. */
export function guessKind(tuning: number[]): 'guitar' | 'bass' {
  if (tuning.length === 0) return 'guitar';
  const lowest = Math.min(...tuning);
  return tuning.length <= 5 && lowest < 35 ? 'bass' : lowest < 33 ? 'bass' : 'guitar';
}

/** Preset that matches a tuning exactly, if any. */
export function matchPreset(tuning: number[]): TuningPreset | undefined {
  return TUNING_PRESETS.find((p) => p.tuning.length === tuning.length && p.tuning.every((v, i) => v === tuning[i]));
}
