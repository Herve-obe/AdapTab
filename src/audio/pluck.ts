// Plucked string synthesiser (Karplus-Strong) in Web Audio, without any sample
// to download (docs/SPEC.md section 8.4). Used to listen to chords and to play
// the reference note of the tuner.

/** Frequency of a MIDI note for a given concert pitch (section 7.2). */
export function midiToFrequency(midi: number, a4 = 440): number {
  return a4 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Karplus-Strong: a burst of noise goes round a delay line of one period and is
 * averaged at each turn. Pure function, deterministic (the noise is seeded).
 */
export function karplusStrong(frequency: number, sampleRate: number, seconds: number, seed = 1): Float32Array {
  const length = Math.max(1, Math.floor(seconds * sampleRate));
  const out = new Float32Array(length);
  const period = Math.max(2, Math.round(sampleRate / frequency));
  const line = new Float32Array(period);
  let state = seed >>> 0 || 1;
  for (let i = 0; i < period; i++) {
    // xorshift noise in [-1, 1]
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    line[i] = ((state >>> 0) / 4294967295) * 2 - 1;
  }
  // Lower strings ring longer: keep a similar decay time whatever the pitch.
  const decay = Math.pow(0.001, 1 / (frequency * Math.max(0.5, seconds) * 0.9));
  const damping = Math.min(0.9995, Math.max(0.95, decay));
  let index = 0;
  for (let i = 0; i < length; i++) {
    const next = (index + 1) % period;
    const value = line[index];
    out[i] = value;
    line[index] = damping * 0.5 * (value + line[next]);
    index = next;
  }
  // Short fade out to avoid a click at the end.
  const fade = Math.min(length, Math.floor(sampleRate * 0.05));
  for (let i = 0; i < fade; i++) out[length - 1 - i] *= i / fade;
  return out;
}

let context: AudioContext | null = null;

function audioContext(): AudioContext | null {
  try {
    if (!context) context = new AudioContext();
    if (context.state === 'suspended') void context.resume();
    return context;
  } catch {
    return null;
  }
}

export interface PluckOptions {
  /** Concert pitch in hertz. */
  a4?: number;
  /** Delay between two strings, in milliseconds: a quick arpeggio. */
  strumMs?: number;
  /** Length of each note, in seconds. */
  seconds?: number;
  gain?: number;
}

/**
 * Plays MIDI notes, from the first to the last, as a quick arpeggio.
 * Returns false when audio output is unavailable.
 */
export function pluck(midiNotes: number[], options: PluckOptions = {}): boolean {
  const ctx = audioContext();
  if (!ctx || midiNotes.length === 0) return false;
  const { a4 = 440, strumMs = 45, seconds = 2.2, gain = 0.5 } = options;
  const master = ctx.createGain();
  master.gain.value = gain / Math.sqrt(midiNotes.length);
  master.connect(ctx.destination);
  const start = ctx.currentTime + 0.02;
  midiNotes.forEach((midi, i) => {
    const data = karplusStrong(midiToFrequency(midi, a4), ctx.sampleRate, seconds, 1 + i * 7919);
    const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
    buffer.getChannelData(0).set(data);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(master);
    source.start(start + (i * strumMs) / 1000);
  });
  window.setTimeout(() => master.disconnect(), (seconds + (midiNotes.length * strumMs) / 1000 + 0.5) * 1000);
  return true;
}
