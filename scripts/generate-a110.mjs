// Generates tests/fixtures/a110.wav: the note A2 (110 Hz) that feeds the fake
// microphone of Chromium in the end-to-end test of the tuner (section 11.4, test 6).
// Mono, 16 bits, 48 kHz, 2 seconds: exactly 220 periods, so the file loops cleanly.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const SAMPLE_RATE = 48000;
const SECONDS = 2;
const FREQUENCY = 110;
/** Fundamental and decreasing harmonics, as a plucked string roughly has. */
const HARMONICS = [1, 0.5, 0.33, 0.25, 0.2, 0.16];
const PEAK_DBFS = -9;

const length = SAMPLE_RATE * SECONDS;
const samples = new Float64Array(length);
let peak = 0;
for (let i = 0; i < length; i++) {
  let value = 0;
  for (let k = 0; k < HARMONICS.length; k++) {
    // A different phase for each harmonic keeps the crest of the wave moderate.
    value += HARMONICS[k] * Math.sin((2 * Math.PI * (k + 1) * FREQUENCY * i) / SAMPLE_RATE + k * 1.3);
  }
  samples[i] = value;
  peak = Math.max(peak, Math.abs(value));
}
const gain = Math.pow(10, PEAK_DBFS / 20) / peak;

const dataBytes = length * 2;
const wav = Buffer.alloc(44 + dataBytes);
wav.write('RIFF', 0, 'ascii');
wav.writeUInt32LE(36 + dataBytes, 4);
wav.write('WAVE', 8, 'ascii');
wav.write('fmt ', 12, 'ascii');
wav.writeUInt32LE(16, 16); // size of the format block
wav.writeUInt16LE(1, 20); // PCM
wav.writeUInt16LE(1, 22); // one channel
wav.writeUInt32LE(SAMPLE_RATE, 24);
wav.writeUInt32LE(SAMPLE_RATE * 2, 28); // bytes per second
wav.writeUInt16LE(2, 32); // bytes per frame
wav.writeUInt16LE(16, 34); // bits per sample
wav.write('data', 36, 'ascii');
wav.writeUInt32LE(dataBytes, 40);
for (let i = 0; i < length; i++) {
  wav.writeInt16LE(Math.round(samples[i] * gain * 32767), 44 + i * 2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'tests', 'fixtures');
await mkdir(out, { recursive: true });
await writeFile(path.join(out, 'a110.wav'), wav);
console.log(`a110.wav written to tests/fixtures (${wav.length} bytes)`);
