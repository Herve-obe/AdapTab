// Tests of the custom tuning of the tuner (docs/SPEC.md section 7.3, priority 2):
// ranges, clamping, steps, names, and what the settings keep.

import { describe, expect, it } from 'vitest';
import {
  canStepCustomString,
  clampCustomNote,
  CUSTOM_STEPS_DOWN,
  CUSTOM_STEPS_UP,
  customStringRange,
  isStandardTuning,
  LOWEST_CUSTOM_MIDI,
  prefersFlats,
  sanitizeCustomTuning,
  semitonesFromStandard,
  stepCustomString,
} from '../../src/audio/custom-tuning';
import { MIN_FREQUENCY, midiToFrequency } from '../../src/audio/tuner-core';
import { midiNoteName } from '../../src/engine/chords';
import { defaultPreset, INSTRUMENT_IDS, TUNING_PRESETS } from '../../src/engine/instruments';
import { DEFAULT_SETTINGS, useSettings } from '../../src/state/settings';

const GUITAR = defaultPreset('guitar6').tuning;
const BASS5 = defaultPreset('bass5').tuning;

describe('custom tuning: range of a string', () => {
  it('goes a fourth below and a fourth above the standard note', () => {
    expect(CUSTOM_STEPS_DOWN).toBe(5);
    expect(CUSTOM_STEPS_UP).toBe(5);
    // Low E of the guitar (40): from B1 to A2.
    expect(customStringRange(40)).toEqual({ min: 35, max: 45 });
    // High E (64): from B3 to A4.
    expect(customStringRange(64)).toEqual({ min: 59, max: 69 });
  });

  it('never goes below the lowest note the tuner can still follow', () => {
    // Low B of a five string bass (23): one semitone down only.
    expect(customStringRange(23)).toEqual({ min: LOWEST_CUSTOM_MIDI, max: 28 });
    // Low E of a bass (28): the whole fourth, down to the low B.
    expect(customStringRange(28)).toEqual({ min: 23, max: 33 });
    // The floor stays inside the measured range with more than a semitone to spare.
    expect(midiToFrequency(LOWEST_CUSTOM_MIDI - 1)).toBeGreaterThan(MIN_FREQUENCY);
    expect(midiToFrequency(LOWEST_CUSTOM_MIDI - 2)).toBeLessThan(MIN_FREQUENCY);
  });

  it('keeps every provided tuning reachable from the standard one', () => {
    for (const preset of TUNING_PRESETS) {
      const standard = defaultPreset(preset.instrument).tuning;
      expect(sanitizeCustomTuning(preset.tuning, standard), preset.id).toEqual(preset.tuning);
    }
  });
});

describe('custom tuning: clamping', () => {
  it('keeps a note inside the range and brings the others back to its ends', () => {
    expect(clampCustomNote(38, 40)).toBe(38);
    expect(clampCustomNote(20, 40)).toBe(35);
    expect(clampCustomNote(60, 40)).toBe(45);
    expect(clampCustomNote(10, 23)).toBe(LOWEST_CUSTOM_MIDI);
  });

  it('rounds to a whole semitone and replaces a value that is not a number', () => {
    expect(clampCustomNote(38.4, 40)).toBe(38);
    expect(clampCustomNote(38.6, 40)).toBe(39);
    expect(clampCustomNote(Number.NaN, 40)).toBe(40);
    expect(clampCustomNote(Number.POSITIVE_INFINITY, 40)).toBe(40);
  });

  it('accepts a stored tuning with one note per string and clamps it', () => {
    expect(sanitizeCustomTuning([64, 59, 55, 50, 45, 38], GUITAR)).toEqual([64, 59, 55, 50, 45, 38]);
    expect(sanitizeCustomTuning([99, 59, 55, 50, 45, 0], GUITAR)).toEqual([69, 59, 55, 50, 45, 35]);
    expect(sanitizeCustomTuning([64.2, 59, 55, 50, 45, 37.7], GUITAR)).toEqual([64, 59, 55, 50, 45, 38]);
  });

  it('refuses anything else', () => {
    expect(sanitizeCustomTuning(null, GUITAR)).toBeNull();
    expect(sanitizeCustomTuning(undefined, GUITAR)).toBeNull();
    expect(sanitizeCustomTuning('64,59,55,50,45,40', GUITAR)).toBeNull();
    expect(sanitizeCustomTuning({ 0: 64 }, GUITAR)).toBeNull();
    // Wrong number of strings.
    expect(sanitizeCustomTuning([64, 59, 55, 50, 45], GUITAR)).toBeNull();
    expect(sanitizeCustomTuning([64, 59, 55, 50, 45, 40, 35], GUITAR)).toBeNull();
    // A note that is not a finite number.
    expect(sanitizeCustomTuning([64, 59, '55', 50, 45, 40], GUITAR)).toBeNull();
    expect(sanitizeCustomTuning([64, 59, null, 50, 45, 40], GUITAR)).toBeNull();
    expect(sanitizeCustomTuning([64, 59, Number.NaN, 50, 45, 40], GUITAR)).toBeNull();
    expect(sanitizeCustomTuning([], [])).toBeNull();
  });
});

describe('custom tuning: steps', () => {
  it('moves one string by a semitone and leaves the given tuning untouched', () => {
    const before = GUITAR.slice();
    const lowered = stepCustomString(GUITAR, GUITAR, 5, -1);
    expect(lowered).toEqual([64, 59, 55, 50, 45, 39]);
    expect(stepCustomString(lowered, GUITAR, 5, -1)).toEqual([64, 59, 55, 50, 45, 38]);
    expect(stepCustomString(GUITAR, GUITAR, 0, 1)).toEqual([65, 59, 55, 50, 45, 40]);
    expect(GUITAR).toEqual(before);
    expect(lowered).not.toBe(GUITAR);
  });

  it('stops at both ends of the range', () => {
    let tuning = GUITAR.slice();
    for (let i = 0; i < 12; i++) tuning = stepCustomString(tuning, GUITAR, 5, -1);
    expect(tuning[5]).toBe(40 - CUSTOM_STEPS_DOWN);
    expect(canStepCustomString(tuning, GUITAR, 5, -1)).toBe(false);
    expect(canStepCustomString(tuning, GUITAR, 5, 1)).toBe(true);
    for (let i = 0; i < 24; i++) tuning = stepCustomString(tuning, GUITAR, 5, 1);
    expect(tuning[5]).toBe(40 + CUSTOM_STEPS_UP);
    expect(canStepCustomString(tuning, GUITAR, 5, 1)).toBe(false);
    expect(canStepCustomString(tuning, GUITAR, 5, -1)).toBe(true);
    // The other strings did not move.
    expect(tuning.slice(0, 5)).toEqual(GUITAR.slice(0, 5));
  });

  it('lets the low B of a five string bass go down one semitone only', () => {
    expect(canStepCustomString(BASS5, BASS5, 4, -1)).toBe(true);
    const lowered = stepCustomString(BASS5, BASS5, 4, -1);
    expect(lowered[4]).toBe(22);
    expect(canStepCustomString(lowered, BASS5, 4, -1)).toBe(false);
    expect(stepCustomString(lowered, BASS5, 4, -1)).toEqual(lowered);
  });

  it('ignores a string that does not exist', () => {
    expect(canStepCustomString(GUITAR, GUITAR, 6, 1)).toBe(false);
    expect(canStepCustomString(GUITAR, GUITAR, -1, 1)).toBe(false);
    expect(stepCustomString(GUITAR, GUITAR, 6, 1)).toEqual(GUITAR);
    expect(stepCustomString(GUITAR, GUITAR, 1.5, 1)).toEqual(GUITAR);
  });

  it('starts from the standard tuning when the given one does not fit the instrument', () => {
    expect(stepCustomString([43, 38, 33, 28], GUITAR, 0, -1)).toEqual([63, 59, 55, 50, 45, 40]);
    expect(canStepCustomString([], GUITAR, 0, -1)).toBe(true);
  });

  it('tells the distance from standard and when the tuning is standard again', () => {
    const dropD = stepCustomString(stepCustomString(GUITAR, GUITAR, 5, -1), GUITAR, 5, -1);
    expect(semitonesFromStandard(dropD, GUITAR, 5)).toBe(-2);
    expect(semitonesFromStandard(dropD, GUITAR, 0)).toBe(0);
    expect(semitonesFromStandard(dropD, GUITAR, 9)).toBe(0);
    expect(isStandardTuning(dropD, GUITAR)).toBe(false);
    const back = stepCustomString(stepCustomString(dropD, GUITAR, 5, 1), GUITAR, 5, 1);
    expect(isStandardTuning(back, GUITAR)).toBe(true);
    expect(isStandardTuning([64, 59, 55, 50, 45], GUITAR)).toBe(false);
  });
});

describe('custom tuning: note names', () => {
  it('names each string with its octave, in letters and in Latin names', () => {
    const dropD = [64, 59, 55, 50, 45, 38];
    expect(dropD.map((midi) => midiNoteName(midi, 'letters'))).toEqual(['E4', 'B3', 'G3', 'D3', 'A2', 'D2']);
    expect(dropD.map((midi) => midiNoteName(midi, 'latin'))).toEqual(['Mi4', 'Si3', 'Sol3', 'Ré3', 'La2', 'Ré2']);
    // The octave changes at C: B1 is one semitone below C2.
    expect(midiNoteName(35, 'letters')).toBe('B1');
    expect(midiNoteName(36, 'letters')).toBe('C2');
    expect(midiNoteName(LOWEST_CUSTOM_MIDI, 'letters')).toBe('A♯0');
  });

  it('uses flats when every string is one semitone below standard, sharps otherwise', () => {
    for (const id of INSTRUMENT_IDS) {
      const standard = defaultPreset(id).tuning;
      expect(prefersFlats(standard.map((midi) => midi - 1), standard), id).toBe(true);
      expect(prefersFlats(standard, standard), id).toBe(false);
      expect(prefersFlats(standard.map((midi) => midi - 2), standard), id).toBe(false);
    }
    const halfDown = GUITAR.map((midi) => midi - 1);
    expect(halfDown.map((midi) => midiNoteName(midi, 'letters', prefersFlats(halfDown, GUITAR)))).toEqual([
      'E♭4',
      'B♭3',
      'G♭3',
      'D♭3',
      'A♭2',
      'E♭2',
    ]);
    // Open E raises three strings: sharps.
    const openE = [64, 59, 56, 52, 47, 40];
    expect(prefersFlats(openE, GUITAR)).toBe(false);
    expect(midiNoteName(openE[2], 'latin', prefersFlats(openE, GUITAR))).toBe('Sol♯3');
    expect(prefersFlats([], [])).toBe(false);
    expect(prefersFlats([63, 58], GUITAR)).toBe(false);
  });
});

describe('custom tuning: kept with the settings', () => {
  it('has no custom tuning and no chosen channel by default', () => {
    expect(DEFAULT_SETTINGS.customTunings).toEqual({});
    expect(DEFAULT_SETTINGS.audioInputChannel).toBeNull();
    // Under Node there is no storage: the store starts on the default values.
    expect(useSettings.getState().customTunings).toEqual({});
    expect(useSettings.getState().audioInputChannel).toBeNull();
  });

  it('keeps one custom tuning per instrument and drops what does not fit', () => {
    const { update, reset } = useSettings.getState();
    update({ customTunings: { guitar6: [64, 59, 55, 50, 45, 38], bass4: [43, 38, 33, 26] } });
    expect(useSettings.getState().customTunings).toEqual({ guitar6: [64, 59, 55, 50, 45, 38], bass4: [43, 38, 33, 26] });

    // A damaged entry is dropped, an out of range note is clamped, the rest is kept.
    update({
      customTunings: {
        guitar6: [64, 59, 55, 50, 45, 10],
        guitar7: [64, 59, 55],
        bass5: [43, 38, 33, 28, 0],
      },
    });
    expect(useSettings.getState().customTunings).toEqual({
      guitar6: [64, 59, 55, 50, 45, 35],
      bass5: [43, 38, 33, 28, LOWEST_CUSTOM_MIDI],
    });

    // Another setting leaves the tunings alone, as the very same object.
    const kept = useSettings.getState().customTunings;
    update({ a4: 442 });
    expect(useSettings.getState().customTunings).toBe(kept);
    expect(useSettings.getState().a4).toBe(442);

    reset();
    expect(useSettings.getState().customTunings).toEqual({});
    expect(useSettings.getState().a4).toBe(440);
  });

  it('keeps a valid channel and replaces anything else by the default behaviour', () => {
    const { update, reset } = useSettings.getState();
    update({ audioInputChannel: 1 });
    expect(useSettings.getState().audioInputChannel).toBe(1);
    update({ audioInputChannel: -1 });
    expect(useSettings.getState().audioInputChannel).toBeNull();
    update({ audioInputChannel: 1.5 });
    expect(useSettings.getState().audioInputChannel).toBeNull();
    update({ audioInputChannel: 0 });
    expect(useSettings.getState().audioInputChannel).toBe(0);
    reset();
    expect(useSettings.getState().audioInputChannel).toBeNull();
  });
});
