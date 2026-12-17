// Tests of the tuner (docs/SPEC.md section 11.3), on synthetic signals and under Node.
// Every signal comes from a seeded generator: the tests are deterministic.

import { describe, expect, it } from 'vitest';
import { customStringRange } from '../../src/audio/custom-tuning';
import { defaultPreset, INSTRUMENT_IDS, instrumentKind, TUNING_PRESETS } from '../../src/engine/instruments';
import {
  acceptMeasure,
  centsBetween,
  closestString,
  correctOctave,
  describePitch,
  frequencyToMidi,
  HOLD_MS,
  inputState,
  instrumentRange,
  median,
  midiToFrequency,
  peakDbfs,
  rmsDbfs,
  selectTarget,
  TunerEngine,
  tuningState,
  windowSize,
  type TunerConfig,
  type TunerKind,
  type TunerMode,
} from '../../src/audio/tuner-core';

const SAMPLE_RATE = 48000;
const FRAME_MS = 1000 / 30;
const HOP = SAMPLE_RATE / 30;
const DETUNINGS = [-30, -5, 0, 5, 30];
/** Amplitude of the fundamental and of its five harmonics, decreasing. */
const HARMONICS = [1, 1 / 2, 1 / 3, 1 / 4, 1 / 5, 1 / 6];
const SIGNAL_RMS = 0.2;

// ---------- Deterministic signals ----------

/** Seeded pseudo random generator (mulberry32), uniform in [0, 1). */
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal value (Box-Muller). */
function gaussian(next: () => number): number {
  let u = 0;
  while (u === 0) u = next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next());
}

interface SignalOptions {
  /** Amplitudes of the fundamental and of its harmonics. */
  harmonics?: number[];
  /** Level of the white noise relative to the signal, in decibels; null for none. */
  noiseDb?: number | null;
}

/** A sustained note: harmonics with seeded phases, at a fixed RMS level, plus white noise. */
function note(frequency: number, length: number, seed: number, options: SignalOptions = {}): Float32Array {
  const { harmonics = HARMONICS, noiseDb = -20 } = options;
  const next = random(seed);
  const phases = harmonics.map(() => next() * 2 * Math.PI);
  const out = new Float32Array(length);
  let squares = 0;
  for (let i = 0; i < length; i++) {
    let value = 0;
    for (let k = 0; k < harmonics.length; k++) {
      value += harmonics[k] * Math.sin((2 * Math.PI * (k + 1) * frequency * i) / SAMPLE_RATE + phases[k]);
    }
    out[i] = value;
    squares += value * value;
  }
  const gain = SIGNAL_RMS / Math.sqrt(squares / length);
  const noise = noiseDb === null ? 0 : SIGNAL_RMS * Math.pow(10, noiseDb / 20);
  for (let i = 0; i < length; i++) out[i] = out[i] * gain + noise * gaussian(next);
  return out;
}

/** White noise alone at a given RMS level in dBFS, clipped at full scale. */
function whiteNoise(length: number, levelDb: number, seed: number): Float32Array {
  const next = random(seed);
  const amplitude = Math.pow(10, levelDb / 20);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = Math.max(-1, Math.min(1, amplitude * gaussian(next)));
  return out;
}

// ---------- Instruments of section 11.3 ----------

interface Case {
  name: string;
  kind: TunerKind;
  tuning: number[];
}

function preset(id: string): number[] {
  const found = TUNING_PRESETS.find((p) => p.id === id);
  if (!found) throw new Error(`unknown preset ${id}`);
  return found.tuning.slice();
}

const CASES: Case[] = [
  { name: 'guitar, standard', kind: 'guitar', tuning: preset('guitar-standard') },
  { name: 'bass 4 strings, standard', kind: 'bass', tuning: preset('bass4-standard') },
  { name: 'bass 5 strings, standard', kind: 'bass', tuning: preset('bass5-standard') },
];

function config(c: Case, mode: TunerMode, stringIndex = 0): TunerConfig {
  return { kind: c.kind, tuning: c.tuning, mode, stringIndex, a4: 440 };
}

/** Feeds a signal to an engine frame by frame, 30 times per second, and returns every reading. */
function run(engine: TunerEngine, signal: Float32Array, kind: TunerKind, startMs = 0) {
  const size = windowSize(kind, SAMPLE_RATE);
  const readings = [];
  for (let k = 0; k * HOP + size <= signal.length; k++) {
    readings.push(engine.process(signal.subarray(k * HOP, k * HOP + size), SAMPLE_RATE, startMs + k * FRAME_MS));
  }
  return readings;
}

/** Allowed error: 2 cents from 80 Hz up, 5 cents below. */
function tolerance(frequency: number): number {
  return frequency >= 80 ? 2 : 5;
}

const FRAMES = 12;

function signalLength(kind: TunerKind): number {
  return windowSize(kind, SAMPLE_RATE) + HOP * (FRAMES - 1);
}

// ---------- Section 11.3 ----------

describe('tuner, section 11.3: synthetic strings', () => {
  for (const c of CASES) {
    it(`${c.name}: every open string at -30, -5, 0, +5 and +30 cents, noise 20 dB below`, () => {
      c.tuning.forEach((midi, stringIndex) => {
        for (const detuning of DETUNINGS) {
          const frequency = midiToFrequency(midi) * Math.pow(2, detuning / 1200);
          const signal = note(frequency, signalLength(c.kind), 1000 * midi + detuning);
          const readings = run(new TunerEngine(config(c, 'auto')), signal, c.kind);
          expect(readings).toHaveLength(FRAMES);
          for (const reading of readings) {
            const label = `${c.name}, string ${stringIndex + 1}, ${detuning} cents`;
            expect(reading.accepted, label).toBe(true);
            expect(reading.pitch, label).not.toBeNull();
            const pitch = reading.pitch!;
            // The right string is found, and the measure is within the allowed error.
            expect(pitch.stringIndex, label).toBe(stringIndex);
            expect(pitch.midi, label).toBe(midi);
            expect(Math.abs(centsBetween(pitch.measured, frequency)), label).toBeLessThanOrEqual(tolerance(frequency));
            expect(Math.abs(pitch.cents - detuning), label).toBeLessThanOrEqual(tolerance(frequency));
            expect(pitch.state, label).toBe(detuning < -3 ? 'low' : detuning > 3 ? 'high' : pitch.state);
          }
          // The far detunings are announced as too low and too high.
          const last = readings[readings.length - 1].pitch!;
          if (detuning === -30) expect(last.state).toBe('low');
          if (detuning === 30) expect(last.state).toBe('high');
          if (detuning === 0) expect(last.state).toBe('in-tune');
        }
      });
    });

    it(`${c.name}: same accuracy in chromatic mode`, () => {
      c.tuning.forEach((midi) => {
        for (const detuning of DETUNINGS) {
          const frequency = midiToFrequency(midi) * Math.pow(2, detuning / 1200);
          const signal = note(frequency, signalLength(c.kind), 2000 * midi + detuning);
          for (const reading of run(new TunerEngine(config(c, 'chromatic')), signal, c.kind)) {
            expect(reading.pitch).not.toBeNull();
            expect(reading.pitch!.midi).toBe(midi);
            expect(Math.abs(reading.pitch!.cents - detuning)).toBeLessThanOrEqual(tolerance(frequency));
          }
        }
      });
    });
  }
});

describe('tuner, section 11.3: fundamental attenuated by 20 dB', () => {
  const weakFundamental = [HARMONICS[0] * 0.1, ...HARMONICS.slice(1)];

  for (const c of CASES) {
    it(`${c.name}: string mode always recognises the right note`, () => {
      c.tuning.forEach((midi, stringIndex) => {
        for (const detuning of DETUNINGS) {
          const frequency = midiToFrequency(midi) * Math.pow(2, detuning / 1200);
          const signal = note(frequency, signalLength(c.kind), 3000 * midi + detuning, { harmonics: weakFundamental });
          const readings = run(new TunerEngine(config(c, 'string', stringIndex)), signal, c.kind);
          for (const reading of readings) {
            const label = `${c.name}, string ${stringIndex + 1}, ${detuning} cents`;
            expect(reading.pitch, label).not.toBeNull();
            const pitch = reading.pitch!;
            expect(pitch.stringIndex, label).toBe(stringIndex);
            expect(pitch.midi, label).toBe(midi);
            // Not an octave away: the distance to the target is the detuning itself.
            expect(Math.abs(pitch.cents - detuning), label).toBeLessThanOrEqual(tolerance(frequency));
          }
        }
      });
    });

    it(`${c.name}: string mode repairs a measure taken one octave too high`, () => {
      // Even harmonics dominate, as through a microphone that cuts the low end:
      // the McLeod measure then answers the octave above.
      const octaveTrap = [0.1, 1, 0.1, 0.5, 0.05, 0.25];
      c.tuning.forEach((midi, stringIndex) => {
        const frequency = midiToFrequency(midi);
        const signal = note(frequency, signalLength(c.kind), 4000 * midi, { harmonics: octaveTrap });
        const chromatic = run(new TunerEngine(config(c, 'chromatic')), signal, c.kind);
        expect(chromatic[chromatic.length - 1].pitch!.midi).toBe(midi + 12);
        for (const reading of run(new TunerEngine(config(c, 'string', stringIndex)), signal, c.kind)) {
          expect(reading.pitch).not.toBeNull();
          expect(reading.pitch!.midi).toBe(midi);
          expect(reading.pitch!.stringIndex).toBe(stringIndex);
          // The right octave: the measure sits on the target, not 1 200 cents above.
          expect(Math.abs(reading.pitch!.cents)).toBeLessThan(10);
        }
      });
    });
  }
});

describe('tuner, section 11.3: silence and noise alone', () => {
  const modes: TunerMode[] = ['auto', 'string', 'chromatic'];

  for (const c of CASES) {
    it(`${c.name}: silence displays no measure`, () => {
      const silence = new Float32Array(windowSize(c.kind, SAMPLE_RATE) + HOP * 30);
      for (const mode of modes) {
        for (const reading of run(new TunerEngine(config(c, mode)), silence, c.kind)) {
          expect(reading.pitch).toBeNull();
          expect(reading.accepted).toBe(false);
          expect(reading.input).toBe('none');
        }
      }
    });

    it(`${c.name}: white noise alone displays no measure`, () => {
      const length = windowSize(c.kind, SAMPLE_RATE) + HOP * 60;
      for (const mode of modes) {
        for (const levelDb of [-60, -45, -30, -20, -10, -3]) {
          const noise = whiteNoise(length, levelDb, 5000 + levelDb);
          for (const reading of run(new TunerEngine(config(c, mode)), noise, c.kind)) {
            expect(reading.pitch, `${mode}, ${levelDb} dBFS`).toBeNull();
            expect(reading.accepted).toBe(false);
          }
        }
      }
    });
  }
});

// ---------- Calculations and rules of sections 7.1, 7.2 and 7.4 ----------

describe('tuner calculations (7.2)', () => {
  it('gives the frequencies of the open strings', () => {
    expect(midiToFrequency(69)).toBe(440);
    expect(midiToFrequency(40)).toBeCloseTo(82.41, 2);
    expect(midiToFrequency(45)).toBeCloseTo(110, 6);
    expect(midiToFrequency(64)).toBeCloseTo(329.63, 2);
    expect(midiToFrequency(28)).toBeCloseTo(41.2, 2);
    expect(midiToFrequency(23)).toBeCloseTo(30.87, 2);
    expect(midiToFrequency(69, 415)).toBe(415);
  });

  it('converts a frequency to a MIDI note and back', () => {
    expect(frequencyToMidi(440)).toBe(69);
    expect(frequencyToMidi(82.41)).toBeCloseTo(40, 2);
    expect(frequencyToMidi(466, 466)).toBe(69);
    for (let midi = 21; midi <= 88; midi++) expect(frequencyToMidi(midiToFrequency(midi, 432), 432)).toBeCloseTo(midi, 9);
  });

  it('computes the example of the specification: 81.5 Hz on the low E is -19.2 cents, too low', () => {
    const cents = centsBetween(81.5, 82.41);
    expect(cents).toBeCloseTo(-19.2, 1);
    expect(tuningState(cents)).toBe('low');
  });

  it('declares a string in tune within 3 cents', () => {
    expect(tuningState(0)).toBe('in-tune');
    expect(tuningState(3)).toBe('in-tune');
    expect(tuningState(-3)).toBe('in-tune');
    expect(tuningState(3.01)).toBe('high');
    expect(tuningState(-3.01)).toBe('low');
  });

  it('follows the concert pitch', () => {
    const c: TunerConfig = { kind: 'guitar', tuning: preset('guitar-standard'), mode: 'auto', stringIndex: 0, a4: 432 };
    const pitch = describePitch(108, c);
    expect(pitch.midi).toBe(45);
    expect(pitch.frequency).toBeCloseTo(108, 6);
    expect(pitch.cents).toBeCloseTo(0, 6);
  });
});

describe('levels (7.5)', () => {
  it('measures RMS and peak in dBFS', () => {
    const sine = new Float32Array(4800);
    for (let i = 0; i < sine.length; i++) sine[i] = 0.5 * Math.sin((2 * Math.PI * 100 * i) / SAMPLE_RATE);
    expect(peakDbfs(sine)).toBeCloseTo(-6.02, 2);
    expect(rmsDbfs(sine)).toBeCloseTo(-9.03, 2);
    expect(rmsDbfs(new Float32Array(16))).toBe(-Infinity);
    expect(peakDbfs(new Float32Array(16))).toBe(-Infinity);
    expect(peakDbfs(Float32Array.from([0, -1, 0.2]))).toBe(0);
  });

  it('names the state of the input', () => {
    expect(inputState(-Infinity, -Infinity, false)).toBe('none');
    expect(inputState(-70, -60, false)).toBe('none');
    expect(inputState(-70, -60, true)).toBe('weak');
    expect(inputState(-55, -45, false)).toBe('weak');
    expect(inputState(-50, -40, false)).toBe('weak');
    expect(inputState(-30, -12, false)).toBe('ok');
    expect(inputState(-10, -1, true)).toBe('clipping');
    expect(inputState(-10, -1.1, true)).toBe('ok');
  });
});

describe('analysis window (7.1)', () => {
  it('uses 4 096 samples for a guitar and 8 192 for a bass at 48 kHz', () => {
    expect(windowSize('guitar', 48000)).toBe(4096);
    expect(windowSize('bass', 48000)).toBe(8192);
  });

  it('keeps at least the same duration at other sample rates, as a power of two', () => {
    for (const rate of [16000, 22050, 32000, 44100, 88200, 96000, 192000]) {
      for (const kind of ['guitar', 'bass'] as const) {
        const size = windowSize(kind, rate);
        expect(Math.log2(size) % 1).toBe(0);
        expect(size).toBeLessThanOrEqual(32768);
        if (size < 32768) expect(size / rate).toBeGreaterThanOrEqual(windowSize(kind, 48000) / 48000);
        expect(size / rate).toBeLessThan((2 * windowSize(kind, 48000)) / 48000);
      }
    }
    expect(windowSize('guitar', 44100)).toBe(4096);
    expect(windowSize('bass', 44100)).toBe(8192);
    expect(windowSize('guitar', 96000)).toBe(8192);
  });
});

describe('acceptance gate (7.1 point 5)', () => {
  const guitar = instrumentRange(preset('guitar-standard'));
  const bass = instrumentRange(preset('bass5-standard'));

  it('keeps the instrument range inside 27 Hz to 1 400 Hz', () => {
    expect(guitar.min).toBeGreaterThanOrEqual(27);
    expect(guitar.min).toBeLessThan(82.41);
    expect(guitar.max).toBeLessThanOrEqual(1400);
    expect(guitar.max).toBeGreaterThan(329.63);
    expect(bass.min).toBe(27);
    expect(bass.max).toBeGreaterThan(98);
    expect(bass.max).toBeLessThanOrEqual(1400);
    for (const p of TUNING_PRESETS) {
      const range = instrumentRange(p.tuning);
      for (const midi of p.tuning) {
        expect(midiToFrequency(midi) * Math.pow(2, -50 / 1200)).toBeGreaterThan(range.min);
        expect(midiToFrequency(midi) * Math.pow(2, 50 / 1200)).toBeLessThan(range.max);
      }
    }
  });

  it('requires a clarity of 0.9, a level above -50 dBFS and a frequency in the range', () => {
    expect(acceptMeasure({ frequency: 110, clarity: 0.9, rmsDb: -49.9 }, guitar)).toBe(true);
    expect(acceptMeasure({ frequency: 110, clarity: 0.899, rmsDb: -20 }, guitar)).toBe(false);
    expect(acceptMeasure({ frequency: 110, clarity: 0.99, rmsDb: -50 }, guitar)).toBe(false);
    expect(acceptMeasure({ frequency: 110, clarity: 0.99, rmsDb: -Infinity }, guitar)).toBe(false);
    expect(acceptMeasure({ frequency: 40, clarity: 0.99, rmsDb: -20 }, guitar)).toBe(false);
    expect(acceptMeasure({ frequency: 40, clarity: 0.99, rmsDb: -20 }, bass)).toBe(true);
    expect(acceptMeasure({ frequency: 26.9, clarity: 0.99, rmsDb: -20 }, bass)).toBe(false);
    expect(acceptMeasure({ frequency: 1401, clarity: 0.99, rmsDb: -20 }, { min: 27, max: 2000 })).toBe(false);
    expect(acceptMeasure({ frequency: 1000, clarity: 0.99, rmsDb: -20 }, bass)).toBe(false);
    expect(acceptMeasure({ frequency: NaN, clarity: 0.99, rmsDb: -20 }, guitar)).toBe(false);
  });

  it('rejects a note that is too quiet and reports a weak signal', () => {
    const c = CASES[0];
    const signal = note(110, signalLength(c.kind), 7, { noiseDb: null });
    for (let i = 0; i < signal.length; i++) signal[i] *= 0.01; // about -54 dBFS RMS
    for (const reading of run(new TunerEngine(config(c, 'auto')), signal, c.kind)) {
      expect(reading.pitch).toBeNull();
      expect(reading.input).toBe('weak');
    }
  });

  it('reports clipping from -1 dBFS', () => {
    const c = CASES[0];
    const signal = note(110, signalLength(c.kind), 8, { noiseDb: null });
    for (let i = 0; i < signal.length; i++) signal[i] = Math.max(-1, Math.min(1, signal[i] * 8));
    const readings = run(new TunerEngine(config(c, 'auto')), signal, c.kind);
    expect(readings[readings.length - 1].input).toBe('clipping');
    expect(readings[readings.length - 1].peakDb).toBeGreaterThanOrEqual(-1);
  });
});

describe('median and hold (7.1 point 5)', () => {
  it('computes a median', () => {
    expect(median([3])).toBe(3);
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([110, 110.1, 220, 109.9, 110])).toBe(110);
    expect(median([])).toBeNaN();
  });

  it('follows the median of the last five accepted measures', () => {
    const c = CASES[0];
    const size = windowSize(c.kind, SAMPLE_RATE);
    const engine = new TunerEngine(config(c, 'chromatic'));
    const a = note(110, size, 11, { noiseDb: null });
    const e = note(164.81, size, 12, { noiseDb: null });
    for (let k = 0; k < 5; k++) engine.process(a, SAMPLE_RATE, k * FRAME_MS);
    // Two measures of another note do not move the median of five.
    expect(engine.process(e, SAMPLE_RATE, 5 * FRAME_MS).pitch!.midi).toBe(45);
    expect(engine.process(e, SAMPLE_RATE, 6 * FRAME_MS).pitch!.midi).toBe(45);
    // The third one does.
    expect(engine.process(e, SAMPLE_RATE, 7 * FRAME_MS).pitch!.midi).toBe(52);
  });

  it('freezes the display for one second after the signal ends, then clears it', () => {
    const c = CASES[0];
    const size = windowSize(c.kind, SAMPLE_RATE);
    const engine = new TunerEngine(config(c, 'auto'));
    const a = note(110, size, 13);
    const silence = new Float32Array(size);
    let last = engine.process(a, SAMPLE_RATE, 0);
    for (let k = 1; k < 6; k++) last = engine.process(a, SAMPLE_RATE, k * FRAME_MS);
    const end = 5 * FRAME_MS;
    expect(last.held).toBe(false);
    const shown = last.pitch!.measured;

    for (const after of [FRAME_MS, 500, 900, HOLD_MS]) {
      const reading = engine.process(silence, SAMPLE_RATE, end + after);
      expect(reading.pitch, `${after} ms after the end`).not.toBeNull();
      expect(reading.pitch!.measured).toBe(shown);
      expect(reading.held).toBe(true);
      expect(reading.accepted).toBe(false);
    }
    const cleared = engine.process(silence, SAMPLE_RATE, end + HOLD_MS + 1);
    expect(cleared.pitch).toBeNull();
    expect(cleared.held).toBe(false);
    // Nothing comes back from the old measures afterwards.
    expect(engine.process(silence, SAMPLE_RATE, end + HOLD_MS + 500).pitch).toBeNull();
  });

  it('forgets its measures when the configuration changes', () => {
    const c = CASES[0];
    const engine = new TunerEngine(config(c, 'auto'));
    const a = note(110, windowSize(c.kind, SAMPLE_RATE), 14);
    expect(engine.process(a, SAMPLE_RATE, 0).pitch).not.toBeNull();
    engine.setConfig(config(c, 'chromatic'));
    expect(engine.process(new Float32Array(a.length), SAMPLE_RATE, FRAME_MS).pitch).toBeNull();
  });
});

describe('targets of the three modes (7.1 point 6 and 7.4)', () => {
  const tuning = preset('guitar-standard'); // 64 59 55 50 45 40, string 1 first
  const base: TunerConfig = { kind: 'guitar', tuning, mode: 'auto', stringIndex: 0, a4: 440 };

  it('keeps the closest of the measure, its half and its double in string mode', () => {
    expect(correctOctave(164.8, 82.41)).toBeCloseTo(82.4, 6);
    expect(correctOctave(41.2, 82.41)).toBeCloseTo(82.4, 6);
    expect(correctOctave(81.5, 82.41)).toBe(81.5);
    expect(correctOctave(110, 82.41)).toBe(110);
    expect(correctOctave(61.7, 30.87)).toBeCloseTo(30.85, 6);
  });

  it('automatic mode aims at the closest string of the tuning', () => {
    expect(closestString(84, tuning)).toBe(5);
    expect(closestString(100, tuning)).toBe(4);
    expect(closestString(300, tuning)).toBe(0);
    expect(closestString(100, [])).toBe(-1);
    const target = selectTarget(150, base);
    expect(target.midi).toBe(50);
    expect(target.stringIndex).toBe(3);
    expect(target.frequency).toBeCloseTo(146.83, 2);
  });

  it('string mode aims at the string the user chose', () => {
    const target = selectTarget(150, { ...base, mode: 'string', stringIndex: 5 });
    expect(target.midi).toBe(40);
    expect(target.stringIndex).toBe(5);
    // An index out of the tuning falls back on an existing string.
    expect(selectTarget(150, { ...base, mode: 'string', stringIndex: 9 }).stringIndex).toBe(5);
  });

  it('chromatic mode aims at the closest semitone', () => {
    const sharp = selectTarget(midiToFrequency(46) * Math.pow(2, 20 / 1200), { ...base, mode: 'chromatic' });
    expect(sharp.midi).toBe(46);
    expect(sharp.stringIndex).toBeNull();
    const open = selectTarget(111, { ...base, mode: 'chromatic' });
    expect(open.midi).toBe(45);
    expect(open.stringIndex).toBe(4);
    const pitch = describePitch(midiToFrequency(46) * Math.pow(2, 49 / 1200), { ...base, mode: 'chromatic' });
    expect(pitch.midi).toBe(46);
    expect(pitch.cents).toBeCloseTo(49, 6);
    expect(pitch.state).toBe('high');
  });

  it('string mode shows how far another string is from the chosen one', () => {
    const c = CASES[0];
    const signal = note(110, signalLength(c.kind), 15);
    const readings = run(new TunerEngine(config(c, 'string', 5)), signal, c.kind);
    const pitch = readings[readings.length - 1].pitch!;
    expect(pitch.midi).toBe(40);
    expect(pitch.cents).toBeCloseTo(500, 0);
    expect(pitch.state).toBe('high');
  });
});

// ---------- Time to the first stable measure (9.4) ----------

describe('first stable measure (9.4)', () => {
  /** Silence, then a plucked string: decaying harmonics, the high ones fading first, plus noise 20 dB below. */
  function pluck(frequency: number, attack: number, length: number, seed: number): Float32Array {
    const next = random(seed);
    const phases = HARMONICS.map(() => next() * 2 * Math.PI);
    const out = new Float32Array(length);
    const peak = HARMONICS.reduce((sum, h) => sum + h, 0);
    for (let i = attack; i < length; i++) {
      const t = (i - attack) / SAMPLE_RATE;
      let value = 0;
      for (let k = 0; k < HARMONICS.length; k++) {
        value += HARMONICS[k] * Math.exp(-t * (1.2 + 0.8 * k)) * Math.sin(2 * Math.PI * (k + 1) * frequency * t + phases[k]);
      }
      out[i] = (0.5 * value) / peak;
    }
    for (let i = 0; i < length; i++) out[i] += 0.012 * gaussian(next);
    return out;
  }

  const STRINGS: Array<{ name: string; c: Case; midi: number }> = [
    { name: 'guitar, low E', c: CASES[0], midi: 40 },
    { name: 'guitar, A', c: CASES[0], midi: 45 },
    { name: 'guitar, high E', c: CASES[0], midi: 64 },
    { name: 'bass 4 strings, low E', c: CASES[1], midi: 28 },
    { name: 'bass 5 strings, low B', c: CASES[2], midi: 23 },
  ];

  for (const { name, c, midi } of STRINGS) {
    it(`${name}: stable in less than 500 ms after the attack`, () => {
      const frequency = midiToFrequency(midi);
      const size = windowSize(c.kind, SAMPLE_RATE);
      const attack = Math.round(0.4 * SAMPLE_RATE) + 137;
      const signal = pluck(frequency, attack, 3 * SAMPLE_RATE, 700 + midi);
      const engine = new TunerEngine(config(c, 'auto'));
      // The analyser hands over the latest window, 30 times per second.
      const readings: Array<{ afterMs: number; error: number | null }> = [];
      for (let end = size; end <= signal.length; end += HOP) {
        const reading = engine.process(signal.subarray(end - size, end), SAMPLE_RATE, (end / SAMPLE_RATE) * 1000);
        const error = reading.pitch ? Math.abs(centsBetween(reading.pitch.measured, frequency)) : null;
        readings.push({ afterMs: ((end - attack) / SAMPLE_RATE) * 1000, error });
      }
      const good = (r: { error: number | null }) => r.error !== null && r.error <= tolerance(frequency);
      // First reading from which the display stays right for one second.
      const first = readings.findIndex(
        (r, i) => r.afterMs > 0 && readings.slice(i).filter((x) => x.afterMs <= r.afterMs + 1000).every(good),
      );
      expect(first, 'a stable measure is reached').toBeGreaterThanOrEqual(0);
      console.info(`${name}: first stable measure ${readings[first].afterMs.toFixed(0)} ms after the attack`);
      expect(readings[first].afterMs).toBeLessThan(500);
    });
  }
});

describe('custom tuning (7.3, priority 2): behaves like a provided tuning', () => {
  // The two ends of what the editor allows, for every instrument: each string at
  // the bottom of its range, then at the top.
  const CUSTOM: Case[] = INSTRUMENT_IDS.flatMap((id) => {
    const standard = defaultPreset(id).tuning;
    const kind = instrumentKind(id);
    return [
      { name: `${id}, every string at its lowest`, kind, tuning: standard.map((midi) => customStringRange(midi).min) },
      { name: `${id}, every string at its highest`, kind, tuning: standard.map((midi) => customStringRange(midi).max) },
    ];
  });

  for (const c of CUSTOM) {
    it(`${c.name}: automatic mode finds each string within the allowed error`, () => {
      c.tuning.forEach((midi, stringIndex) => {
        for (const detuning of [-30, 0, 30]) {
          const frequency = midiToFrequency(midi) * Math.pow(2, detuning / 1200);
          const signal = note(frequency, signalLength(c.kind), 3000 * midi + detuning);
          const readings = run(new TunerEngine(config(c, 'auto')), signal, c.kind);
          expect(readings).toHaveLength(FRAMES);
          for (const reading of readings) {
            const label = `${c.name}, string ${stringIndex + 1}, ${detuning} cents`;
            expect(reading.accepted, label).toBe(true);
            expect(reading.pitch, label).not.toBeNull();
            const pitch = reading.pitch!;
            expect(pitch.stringIndex, label).toBe(stringIndex);
            expect(pitch.midi, label).toBe(midi);
            expect(Math.abs(pitch.cents - detuning), label).toBeLessThanOrEqual(tolerance(frequency));
          }
          const last = readings[readings.length - 1].pitch!;
          expect(last.state).toBe(detuning < 0 ? 'low' : detuning > 0 ? 'high' : 'in-tune');
        }
      });
    });

    it(`${c.name}: string mode aims at the chosen string`, () => {
      c.tuning.forEach((midi, stringIndex) => {
        const frequency = midiToFrequency(midi) * Math.pow(2, 5 / 1200);
        const signal = note(frequency, signalLength(c.kind), 4000 * midi + stringIndex);
        for (const reading of run(new TunerEngine(config(c, 'string', stringIndex)), signal, c.kind)) {
          const label = `${c.name}, string ${stringIndex + 1}`;
          expect(reading.accepted, label).toBe(true);
          expect(reading.pitch!.stringIndex, label).toBe(stringIndex);
          expect(reading.pitch!.midi, label).toBe(midi);
          expect(Math.abs(reading.pitch!.cents - 5), label).toBeLessThanOrEqual(tolerance(frequency));
        }
      });
    });
  }
});
