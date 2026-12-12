// MIDI import (docs/SPEC.md section 6.1, priority 2).
import { readFileSync } from 'node:fs';
import * as alphaTab from '@coderline/alphatab';
import { describe, expect, it } from 'vitest';
import { makeInstrument } from '../../src/engine/instruments';
import { defaultTrackIndex, ensureTablature, exportMidi, extractTrack, listTracks, loadAlphaTex } from '../../src/formats/alphatab-adapter';
import { detectFile } from '../../src/formats/detect';
import { midiToAlphaTex, parseMidi, splitDuration } from '../../src/formats/midi-import';

const settings = new alphaTab.Settings();
const demo = (name: string): string => readFileSync(new URL(`../../public/demos/${name}.atex`, import.meta.url), 'utf8');

// ---------- A small MIDI file written by hand ----------

function variable(value: number): number[] {
  const out = [value & 0x7f];
  let rest = value >> 7;
  while (rest > 0) {
    out.unshift((rest & 0x7f) | 0x80);
    rest >>= 7;
  }
  return out;
}

function chunk(id: string, data: number[]): number[] {
  const size = data.length;
  return [...id].map((c) => c.charCodeAt(0)).concat([(size >> 24) & 255, (size >> 16) & 255, (size >> 8) & 255, size & 255], data);
}

/** Format 1, 480 ticks per quarter: a tempo track, a guitar track with running status, a drum track. */
function handMade(): Uint8Array {
  const header = chunk('MThd', [0, 1, 0, 3, 0x01, 0xe0]);
  const conductor = chunk('MTrk', [
    ...variable(0), 0xff, 0x51, 3, 0x07, 0xa1, 0x20, // 120 quarter notes per minute
    ...variable(0), 0xff, 0x58, 4, 3, 2, 24, 8, // 3/4
    ...variable(0), 0xff, 0x2f, 0,
  ]);
  const name = [...'Lead'].map((c) => c.charCodeAt(0));
  const guitar = chunk('MTrk', [
    ...variable(0), 0xff, 0x03, name.length, ...name,
    ...variable(0), 0xc1, 27,
    ...variable(0), 0x91, 64, 90, // E4, a quarter note
    ...variable(480), 64, 0, // running status, velocity 0 = note off
    ...variable(0), 60, 90, // C4 and G4 together, a dotted quarter slightly late and short
    ...variable(0), 67, 90,
    ...variable(700), 0x81, 60, 0,
    ...variable(0), 67, 0,
    ...variable(260), 0x91, 62, 90, // D4 over the bar line: an eighth then a half
    ...variable(1200), 0x81, 62, 0,
    ...variable(0), 0xff, 0x2f, 0,
  ]);
  const drums = chunk('MTrk', [...variable(0), 0x99, 36, 100, ...variable(240), 0x89, 36, 0, ...variable(0), 0xff, 0x2f, 0]);
  return new Uint8Array([...header, ...conductor, ...guitar, ...drums]);
}

describe('MIDI file reader', () => {
  it('reads header, tempo, signature, names, programs, running status and percussion', () => {
    const midi = parseMidi(handMade());
    expect(midi.ticksPerQuarter).toBe(480);
    expect(midi.tempo).toBeCloseTo(120, 5);
    expect([midi.numerator, midi.denominator]).toEqual([3, 4]);
    expect(midi.tracks.map((t) => [t.name, t.channel, t.program, t.percussion, t.notes.length])).toEqual([
      ['Lead', 1, 27, false, 4],
      ['2', 9, 0, true, 1],
    ]);
    expect(midi.tracks[0].notes).toEqual([
      { tick: 0, durationTicks: 480, pitch: 64 },
      { tick: 480, durationTicks: 700, pitch: 60 },
      { tick: 480, durationTicks: 700, pitch: 67 },
      { tick: 1440, durationTicks: 1200, pitch: 62 },
    ]);
  });

  it('refuses bytes that are not a MIDI file', () => {
    expect(() => parseMidi(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))).toThrow();
    expect(() => parseMidi(handMade().slice(0, 40))).toThrow();
  });

  it('is recognised by its extension or by its first bytes', () => {
    expect(detectFile('song.mid', handMade())).toEqual({ kind: 'midi' });
    expect(detectFile('song.midi', new Uint8Array())).toEqual({ kind: 'midi' });
    expect(detectFile('song', handMade())).toEqual({ kind: 'midi' });
  });
});

describe('MIDI to score', () => {
  it('splits a length into note values that start where they are written', () => {
    const units = (position: number, length: number): number[] => splitDuration(position, length).map((v) => v.units);
    expect(units(0, 16)).toEqual([16]);
    expect(units(0, 6)).toEqual([6]);
    expect(units(0, 3)).toEqual([3]);
    expect(units(1, 4)).toEqual([1, 2, 1]);
    expect(units(2, 6)).toEqual([2, 4]);
    expect(units(4, 12)).toEqual([4, 8]);
    for (let position = 0; position < 16; position++) {
      for (let length = 1; length <= 16; length++) expect(units(position, length).reduce((a, b) => a + b, 0)).toBe(length);
    }
  });

  it('writes one voice on a sixteenth note grid, with rests, ties across bars and no percussion', () => {
    const tex = midiToAlphaTex(parseMidi(handMade()), 'Hand "made"');
    const score = loadAlphaTex(alphaTab, tex, settings);
    expect(score.title).toBe('Hand made');
    expect(score.tempo).toBe(120);
    expect(score.tracks.map((t) => t.name)).toEqual(['Lead']);
    expect(score.tracks[0].playbackInfo.program).toBe(27);
    expect(score.masterBars).toHaveLength(2);
    expect([score.masterBars[0].timeSignatureNumerator, score.masterBars[0].timeSignatureDenominator]).toEqual([3, 4]);
    const staff = score.tracks[0].staves[0];
    expect(staff.tuning).toEqual([]);
    const beats = staff.bars.flatMap((bar) => bar.voices[0].beats.map((b) => `${bar.index}@${b.absolutePlaybackStart}:${b.isRest ? 'r' : b.notes.map((n) => `${n.realValue}${n.isTieDestination ? 't' : ''}`).join('+')}`));
    // alphaTab counts 960 ticks per quarter note. The chord of 700 ticks becomes a
    // quarter tied to an eighth, and the long D a half tied to an eighth.
    expect(beats).toEqual(['0@0:64', '0@960:60+67', '0@1920:60t+67t', '0@2400:r', '1@2880:62', '1@4800:62t', '1@5280:r']);
    // Every pitch of the file is there, at its quantised start (alphaTab counts 960 ticks per quarter).
    const struck = staff.bars.flatMap((bar) => bar.voices[0].beats.flatMap((b) => b.notes.filter((n) => !n.isTieDestination).map((n) => `${b.absolutePlaybackStart}:${n.realValue}`)));
    expect(struck).toEqual(['0:64', '960:60', '960:67', '2880:62']);
    // Each bar is full: 3 quarters.
    for (const bar of staff.bars) {
      const total = bar.voices[0].beats.reduce((sum, b) => sum + b.playbackDuration, 0);
      expect(total).toBe(3 * 960);
    }
  });

  it('brings back the notes of a piece exported to MIDI, and they can be placed on the neck', () => {
    const original = loadAlphaTex(alphaTab, demo('melody'), settings);
    const expected = extractTrack(original, 0).notes.filter((n) => !n.fx.tied).map((n) => `${n.tick}:${n.pitch}`);
    const midi = parseMidi(exportMidi(alphaTab, original, settings));
    const score = loadAlphaTex(alphaTab, midiToAlphaTex(midi, 'melody'), settings);
    const tracks = listTracks(score);
    expect(tracks).toHaveLength(1);
    expect(tracks[0].hasTablature).toBe(false);
    expect(tracks[0].adaptable).toBe(true);
    expect(tracks[0].kind).toBe('guitar');

    expect(ensureTablature(score, 0, makeInstrument('guitar', [64, 59, 55, 50, 45, 40], 0), settings)).toBe(true);
    const back = extractTrack(score, 0).notes.filter((n) => !n.fx.tied);
    expect(back.map((n) => `${n.tick}:${n.pitch}`)).toEqual(expected);
    for (const n of back) expect(n.fret).toBeGreaterThanOrEqual(0);
  });

  it('reads several tracks, also when a track starts with a chord', () => {
    const tex = [
      '\\tempo 100',
      '\\track "Piano"', '\\instrument 0', '\\staff {score}', '\\tuning piano', '\\ts (4 4)', 'C4.4 E4.4 G4.4 C5.4 | (C4 E4 G4).2 r.2',
      '\\track "Guitar"', '\\instrument 25', '\\staff {tabs}', '\\tuning (E4 B3 G3 D3 A2 E2)', '(0.1 1.2 0.3 2.4 3.5).4 3.5.8 2.4.8 (1.1 1.2 2.3 3.4 3.5 1.6).2 | 0.3.8 2.3.8 0.2.8 1.2.8 3.2.4 1.1.4',
      '\\track "Bass"', '\\instrument 33', '\\staff {tabs}', '\\tuning (G2 D2 A1 E1)', '3.3.2 1.4.2 | 3.3.1',
    ].join('\n');
    const midi = parseMidi(exportMidi(alphaTab, loadAlphaTex(alphaTab, tex, settings), settings));
    expect(midi.tracks.map((t) => [t.program, t.notes.length])).toEqual([[0, 7], [25, 19], [33, 3]]);
    const score = loadAlphaTex(alphaTab, midiToAlphaTex(midi, 'three'), settings);
    const tracks = listTracks(score);
    expect(tracks.map((t) => [t.kind, t.fretted, t.hasTablature, t.noteCount])).toEqual([
      ['guitar', false, false, 7],
      ['guitar', true, false, 19],
      ['bass', true, false, 3],
    ]);
    // The guitar comes first, before the piano of the first track.
    expect(defaultTrackIndex(score)).toBe(1);
    expect(score.masterBars).toHaveLength(2);
  });

  it('refuses a file with percussion only', () => {
    const midi = parseMidi(handMade());
    expect(() => midiToAlphaTex({ ...midi, tracks: midi.tracks.filter((t) => t.percussion) })).toThrow();
  });
});
