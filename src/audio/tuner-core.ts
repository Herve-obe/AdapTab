// Pure logic of the tuner (docs/SPEC.md sections 7.1, 7.2 and 7.4): no DOM and no
// Web Audio here, so that everything below runs as is under Node for the tests of
// section 11.3. The browser part (microphone, audio graph) lives in `tuner.ts`.

import { PitchDetector } from 'pitchy';

export type TunerKind = 'guitar' | 'bass';
export type TunerMode = 'auto' | 'string' | 'chromatic';
export type TuningState = 'low' | 'in-tune' | 'high';
/** Level of the input: nothing, a signal under the gate, a usable signal, a clipped one. */
export type InputState = 'none' | 'weak' | 'ok' | 'clipping';

/** Range of the McLeod measure (section 7). */
export const MIN_FREQUENCY = 27;
export const MAX_FREQUENCY = 1400;
/** Acceptance gate (7.1 point 5). */
export const MIN_CLARITY = 0.9;
export const MIN_RMS_DBFS = -50;
/** Display: median of the last accepted measures, frozen for a while after the signal ends. */
export const MEDIAN_SIZE = 5;
export const HOLD_MS = 1000;
/** A string is in tune within this distance of its target (7.2). */
export const IN_TUNE_CENTS = 3;
/** Level meter (7.5). */
export const CLIP_DBFS = -1;
export const ADVISED_PEAK_MIN_DBFS = -18;
export const ADVISED_PEAK_MAX_DBFS = -6;
/** Under this level the input is treated as silent, unless a clear note is heard. */
export const SILENCE_RMS_DBFS = -65;
/** Analysis rate (7.1 point 4). */
export const ANALYSES_PER_SECOND = 30;

/** How far below its lowest open string and above its highest one an instrument is listened to. */
const RANGE_BELOW_SEMITONES = 5;
const RANGE_ABOVE_SEMITONES = 24;

/**
 * Cut-off of the low-pass applied to a frame before the McLeod measure. A string
 * carries its pitch well below these frequencies; hiss above them only blurs the
 * top of the correlation peak, which costs several cents on the lowest strings.
 */
const ANALYSIS_LOW_PASS_HZ: Record<TunerKind, number> = { guitar: 2000, bass: 1000 };

const REFERENCE_SAMPLE_RATE = 48000;
const WINDOW_AT_REFERENCE: Record<TunerKind, number> = { guitar: 4096, bass: 8192 };
const MIN_WINDOW = 1024;
/** Largest size an AnalyserNode accepts. */
const MAX_WINDOW = 32768;

// ---------- Calculations (7.2) ----------

/** Frequency of a MIDI note: f(n) = a4 * 2^((n - 69) / 12). */
export function midiToFrequency(midi: number, a4 = 440): number {
  return a4 * Math.pow(2, (midi - 69) / 12);
}

/** Fractional MIDI note of a frequency: the inverse of `midiToFrequency`. */
export function frequencyToMidi(frequency: number, a4 = 440): number {
  return 69 + 12 * Math.log2(frequency / a4);
}

/** Distance in cents from a target: c = 1200 * log2(f / target). */
export function centsBetween(frequency: number, target: number): number {
  return 1200 * Math.log2(frequency / target);
}

/** In tune within ±3 cents, too low below, too high above. */
export function tuningState(cents: number): TuningState {
  if (cents < -IN_TUNE_CENTS) return 'low';
  if (cents > IN_TUNE_CENTS) return 'high';
  return 'in-tune';
}

// ---------- Levels (7.5) ----------

function toDecibels(amplitude: number): number {
  return amplitude > 0 ? 20 * Math.log10(amplitude) : -Infinity;
}

/** Root mean square level in dBFS (full scale = 1). Silence gives -Infinity. */
export function rmsDbfs(frame: ArrayLike<number>): number {
  if (frame.length === 0) return -Infinity;
  let sum = 0;
  for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
  return toDecibels(Math.sqrt(sum / frame.length));
}

/** Peak level in dBFS (full scale = 1). Silence gives -Infinity. */
export function peakDbfs(frame: ArrayLike<number>): number {
  let peak = 0;
  for (let i = 0; i < frame.length; i++) {
    const value = Math.abs(frame[i]);
    if (value > peak) peak = value;
  }
  return toDecibels(peak);
}

// ---------- Analysis window (7.1) ----------

/**
 * Size of the analysis window: 4 096 samples for a guitar and 8 192 for a bass at
 * 48 kHz. At another sample rate, the next power of two that keeps at least the
 * same duration (85.3 ms and 170.7 ms), so that the lowest string still fills
 * the window with as many periods.
 */
export function windowSize(kind: TunerKind, sampleRate: number): number {
  const wanted = (WINDOW_AT_REFERENCE[kind] * sampleRate) / REFERENCE_SAMPLE_RATE;
  let size = MIN_WINDOW;
  while (size < wanted && size < MAX_WINDOW) size *= 2;
  return size;
}

/**
 * Second order Butterworth low-pass of a frame, written to `output` (same length).
 * The filter starts settled on the first sample, so the frame begins without a step.
 * Only the pitch measure reads the result: levels are taken on the raw frame.
 */
export function lowPass(input: Float32Array, output: Float32Array, sampleRate: number, cutoff: number): void {
  const length = Math.min(input.length, output.length);
  if (length === 0) return;
  // Above a third of the sample rate the filter would do nothing useful.
  if (cutoff >= sampleRate / 3) {
    output.set(input.subarray(0, length));
    return;
  }
  const omega = (2 * Math.PI * cutoff) / sampleRate;
  const cos = Math.cos(omega);
  const alpha = Math.sin(omega) / (2 * Math.SQRT1_2);
  const a0 = 1 + alpha;
  const b0 = (1 - cos) / 2 / a0;
  const b1 = (1 - cos) / a0;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alpha) / a0;
  let x1 = input[0];
  let x2 = input[0];
  let y1 = input[0];
  let y2 = input[0];
  for (let i = 0; i < length; i++) {
    const x = input[i];
    const y = b0 * x + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    output[i] = y;
  }
}

// ---------- Acceptance gate (7.1 point 5) ----------

export interface FrequencyRange {
  min: number;
  max: number;
}

/**
 * Range listened to for an instrument: from a fourth below its lowest open string
 * to two octaves above its highest one, inside the overall 27 Hz to 1 400 Hz.
 */
export function instrumentRange(tuning: readonly number[], a4 = 440): FrequencyRange {
  if (tuning.length === 0) return { min: MIN_FREQUENCY, max: MAX_FREQUENCY };
  const lowest = Math.min(...tuning);
  const highest = Math.max(...tuning);
  return {
    min: Math.max(MIN_FREQUENCY, midiToFrequency(lowest - RANGE_BELOW_SEMITONES, a4)),
    max: Math.min(MAX_FREQUENCY, midiToFrequency(highest + RANGE_ABOVE_SEMITONES, a4)),
  };
}

export interface Measure {
  frequency: number;
  clarity: number;
  rmsDb: number;
}

/**
 * A measure is kept when its clarity is at least 0.9, its RMS level is above
 * -50 dBFS and its frequency is inside the range of the instrument.
 */
export function acceptMeasure(measure: Measure, range: FrequencyRange): boolean {
  const { frequency, clarity, rmsDb } = measure;
  if (!Number.isFinite(frequency) || !Number.isFinite(clarity)) return false;
  if (clarity < MIN_CLARITY) return false;
  if (!(rmsDb > MIN_RMS_DBFS)) return false;
  if (frequency < MIN_FREQUENCY || frequency > MAX_FREQUENCY) return false;
  return frequency >= range.min && frequency <= range.max;
}

/** Median of a list of numbers (mean of the two middle values for an even count). */
export function median(values: readonly number[]): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

// ---------- Targets (7.1 point 6 and 7.4) ----------

/**
 * String mode: the measure, its half and its double are compared to the target
 * and the closest is kept. It repairs the octave errors of microphones that cut
 * the low end.
 */
export function correctOctave(frequency: number, target: number): number {
  let best = frequency;
  let bestDistance = Math.abs(centsBetween(frequency, target));
  for (const candidate of [frequency / 2, frequency * 2]) {
    const distance = Math.abs(centsBetween(candidate, target));
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

/** Index of the string of the tuning closest to a frequency, -1 for an empty tuning. */
export function closestString(frequency: number, tuning: readonly number[], a4 = 440): number {
  let best = -1;
  let bestDistance = Infinity;
  for (let i = 0; i < tuning.length; i++) {
    const distance = Math.abs(centsBetween(frequency, midiToFrequency(tuning[i], a4)));
    if (distance < bestDistance) {
      best = i;
      bestDistance = distance;
    }
  }
  return best;
}

export interface TunerConfig {
  kind: TunerKind;
  /** MIDI notes of the open strings, string 1 (highest) first, as everywhere in the application. */
  tuning: number[];
  mode: TunerMode;
  /** Index in `tuning` of the string chosen by the user (string mode). */
  stringIndex: number;
  /** Concert pitch in hertz. */
  a4: number;
}

export interface Target {
  /** MIDI note aimed at. */
  midi: number;
  frequency: number;
  /** Index in the tuning of the string aimed at; null when the note is not an open string. */
  stringIndex: number | null;
}

function clampIndex(index: number, length: number): number {
  return Math.min(Math.max(0, Math.trunc(index) || 0), length - 1);
}

/** Target of string mode: the string the user chose. Null for an empty tuning. */
export function stringTarget(config: TunerConfig): Target | null {
  if (config.tuning.length === 0) return null;
  const stringIndex = clampIndex(config.stringIndex, config.tuning.length);
  const midi = config.tuning[stringIndex];
  return { midi, frequency: midiToFrequency(midi, config.a4), stringIndex };
}

/**
 * Target of a frequency: the closest string of the tuning (automatic), the string
 * the user chose (string), or the closest semitone (chromatic).
 */
export function selectTarget(frequency: number, config: TunerConfig): Target {
  const { tuning, a4 } = config;
  if (config.mode === 'string') {
    const target = stringTarget(config);
    if (target) return target;
  }
  if (config.mode === 'auto' && tuning.length > 0) {
    const stringIndex = closestString(frequency, tuning, a4);
    return { midi: tuning[stringIndex], frequency: midiToFrequency(tuning[stringIndex], a4), stringIndex };
  }
  const midi = Math.round(frequencyToMidi(frequency, a4));
  const stringIndex = tuning.indexOf(midi);
  return { midi, frequency: midiToFrequency(midi, a4), stringIndex: stringIndex === -1 ? null : stringIndex };
}

// ---------- Readings ----------

export interface TunerPitch extends Target {
  /** Displayed frequency in hertz: median of the last accepted measures. */
  measured: number;
  /** Distance from the target in cents. */
  cents: number;
  state: TuningState;
}

/** Describes a frequency against its target for the current mode. */
export function describePitch(frequency: number, config: TunerConfig): TunerPitch {
  const target = selectTarget(frequency, config);
  const cents = centsBetween(frequency, target.frequency);
  return { ...target, measured: frequency, cents, state: tuningState(cents) };
}

export interface TunerReading {
  /** What the display shows; null when no measure is displayed. */
  pitch: TunerPitch | null;
  /** True when the display is frozen on the last measures after the signal ended. */
  held: boolean;
  /** True when the current frame gave an accepted measure. */
  accepted: boolean;
  input: InputState;
  rmsDb: number;
  peakDb: number;
  /** Clarity of the current frame, 0 to 1. */
  clarity: number;
}

export function inputState(rmsDb: number, peakDb: number, clearNote: boolean): InputState {
  if (peakDb >= CLIP_DBFS) return 'clipping';
  if (rmsDb > MIN_RMS_DBFS) return 'ok';
  if (rmsDb > SILENCE_RMS_DBFS || (clearNote && Number.isFinite(rmsDb))) return 'weak';
  return 'none';
}

/**
 * Turns successive frames of samples into readings: McLeod measure, gate, octave
 * correction in string mode, median of the last five accepted measures and hold
 * of one second after the signal ends.
 */
export class TunerEngine {
  private config: TunerConfig;
  private detector: PitchDetector<Float32Array> | null = null;
  private filtered = new Float32Array(0);
  private accepted: number[] = [];
  private lastAcceptedAt: number | null = null;

  constructor(config: TunerConfig) {
    this.config = { ...config, tuning: config.tuning.slice() };
  }

  getConfig(): TunerConfig {
    return this.config;
  }

  /** Changes the instrument, the tuning, the mode, the string or the concert pitch. */
  setConfig(config: TunerConfig): void {
    this.config = { ...config, tuning: config.tuning.slice() };
    this.reset();
  }

  /** Forgets the measures kept for the display. */
  reset(): void {
    this.accepted = [];
    this.lastAcceptedAt = null;
  }

  /** Window size to feed `process` with, for the current instrument. */
  windowSize(sampleRate: number): number {
    return windowSize(this.config.kind, sampleRate);
  }

  /**
   * Analyses one frame.
   * @param frame samples between -1 and 1, ideally `windowSize(sampleRate)` long
   * @param sampleRate sample rate of the frame in hertz
   * @param timeMs time of the frame in milliseconds, on any monotonic clock
   */
  process(frame: Float32Array, sampleRate: number, timeMs: number): TunerReading {
    const config = this.config;
    const rmsDb = rmsDbfs(frame);
    const peakDb = peakDbfs(frame);

    let frequency = 0;
    let clarity = 0;
    // An all-zero frame has no pitch: skip the transform.
    if (Number.isFinite(rmsDb) && frame.length >= 4) {
      if (!this.detector || this.detector.inputLength !== frame.length) {
        this.detector = PitchDetector.forFloat32Array(frame.length);
        this.filtered = new Float32Array(frame.length);
      }
      lowPass(frame, this.filtered, sampleRate, ANALYSIS_LOW_PASS_HZ[config.kind]);
      const [f, c] = this.detector.findPitch(this.filtered, sampleRate);
      if (Number.isFinite(f) && Number.isFinite(c) && f > 0) {
        frequency = f;
        clarity = Math.max(0, c);
      }
    }

    const range = instrumentRange(config.tuning, config.a4);
    // The raw measure must be in the overall range; the octave correction of
    // string mode then picks the measure, its half or its double.
    const rawInRange = frequency >= MIN_FREQUENCY && frequency <= MAX_FREQUENCY;
    let candidate = frequency;
    if (rawInRange && config.mode === 'string') {
      const target = stringTarget(config);
      if (target) candidate = correctOctave(frequency, target.frequency);
    }
    const clearNote = rawInRange && clarity >= MIN_CLARITY && candidate >= range.min && candidate <= range.max;
    const accepted = rawInRange && acceptMeasure({ frequency: candidate, clarity, rmsDb }, range);

    if (accepted) {
      this.accepted.push(candidate);
      if (this.accepted.length > MEDIAN_SIZE) this.accepted.shift();
      this.lastAcceptedAt = timeMs;
    } else if (this.lastAcceptedAt !== null && timeMs - this.lastAcceptedAt > HOLD_MS) {
      this.reset();
    }

    const pitch = this.accepted.length > 0 ? describePitch(median(this.accepted), config) : null;
    return {
      pitch,
      held: pitch !== null && !accepted,
      accepted,
      input: inputState(rmsDb, peakDb, clearNote),
      rmsDb,
      peakDb,
      clarity,
    };
  }
}
