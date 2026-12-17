// alphaTab adapter (docs/SPEC.md sections 6.2 and 11.2).
import { readFileSync } from 'node:fs';
import * as alphaTab from '@coderline/alphatab';
import { describe, expect, it } from 'vitest';
import { adapt } from '../../src/engine';
import type { AdaptationResult, AdaptedNote, HandProfile } from '../../src/engine';
import {
  applyAdaptation,
  defaultTrackIndex,
  ensureTablature,
  exportAlphaTex,
  exportGuitarPro,
  exportMidi,
  extractTrack,
  listTracks,
  loadAlphaTex,
  loadScore,
  toAlphaTabString,
  toEngineString,
} from '../../src/formats/alphatab-adapter';
import { makeInstrument } from '../../src/engine/instruments';

const settings = new alphaTab.Settings();
const demo = (name: string): string => readFileSync(new URL(`../../public/demos/${name}.atex`, import.meta.url), 'utf8');
const NO_MIDDLE: HandProfile = { frettingHand: 'left', unavailable: [2], thumbOver: false, handSize: 'M' };

/** An adaptation that changes nothing: every note keeps its placement. */
function identity(notes: ReturnType<typeof extractTrack>['notes']): AdaptationResult {
  const adapted: AdaptedNote[] = notes.map((n) => ({
    ...n,
    placement: { string: n.string, fret: n.fret, finger: n.originalFinger ?? null, barre: false },
    change: null,
  }));
  return {
    notes: adapted,
    removed: [],
    report: {
      counts: { refingered: 0, moved: 0, octave: 0, removed: 0, legatoRemoved: 0, unplayable: 0 },
      playableBarsBefore: 1,
      playableBarsAfter: 1,
      difficultyByBar: [],
      flaggedBars: [],
      difficultyByBarBefore: [],
    },
  };
}

describe('string numbering', () => {
  it('converts between alphaTab (1 = lowest) and the engine (1 = highest)', () => {
    expect(toEngineString(1, 6)).toBe(6);
    expect(toEngineString(6, 6)).toBe(1);
    expect(toAlphaTabString(1, 4)).toBe(4);
    for (let s = 1; s <= 7; s++) expect(toAlphaTabString(toEngineString(s, 7), 7)).toBe(s);
  });

  it('reads the low E string as engine string 6 and the high E string as string 1', () => {
    const score = loadAlphaTex(alphaTab, '\\tuning (E4 B3 G3 D3 A2 E2)\n:4 3.6 1.1 0.3 2.5', settings);
    const { notes, instrument } = extractTrack(score, 0);
    expect(instrument.tuning).toEqual([64, 59, 55, 50, 45, 40]);
    expect(notes.map((n) => [n.string, n.fret, n.pitch])).toEqual([
      [6, 3, 43],
      [1, 1, 65],
      [3, 0, 55],
      [5, 2, 47],
    ]);
    // In the alphaTab model the low E string is string 1.
    expect(score.tracks[0].staves[0].bars[0].voices[0].beats[0].notes[0].string).toBe(1);
  });
});

describe('reading a score', () => {
  it('gives ticks, tempo, capo, bars and effects', () => {
    const tex = '\\tempo 120\n\\tuning (E4 B3 G3 D3 A2 E2)\n\\capo 2\n:8 0.6 3.6{h} 5.6 2.5{lf 2} | :2 (0.1 1.2){ch "Am"} r';
    const score = loadAlphaTex(alphaTab, tex, settings);
    const track = extractTrack(score, 0);
    expect(track.instrument.capo).toBe(2);
    expect(track.tempo).toBe(120);
    expect(track.notes.map((n) => n.tick)).toEqual([0, 480, 960, 1440, 3840, 3840]);
    expect(track.notes[0].pitch).toBe(42);
    expect(track.notes[2].fx.hammerOrPull).toBe(true);
    expect(track.notes[1].fx.hammerOrPull).toBeUndefined();
    expect(track.notes[3].originalFinger).toBe(1);
    // An eighth note at 120 to the quarter lasts 250 ms.
    expect(track.notes[1].msFromPrevOnset).toBeCloseTo(250, 5);
    expect(track.context.barStarts).toEqual([0, 3840]);
    expect(track.context.chordRoots).toEqual([{ tick: 3840, root: 9 }]);
  });

  it('lists the tracks and skips percussion', () => {
    const score = loadAlphaTex(alphaTab, demo('melody'), settings);
    const tracks = listTracks(score);
    expect(tracks).toHaveLength(1);
    expect(tracks[0]).toMatchObject({ adaptable: true, hasTablature: true, stringCount: 6, kind: 'guitar' });
    expect(defaultTrackIndex(score)).toBe(0);
  });
});

describe('writing back', () => {
  for (const name of ['melody', 'open-chords', 'barre-chords']) {
    it(`keeps the strings and the frets of ${name} when nothing changes`, () => {
      const original = loadAlphaTex(alphaTab, demo(name), settings);
      const copy = loadAlphaTex(alphaTab, demo(name), settings);
      const track = extractTrack(original, 0);
      expect(track.notes.length).toBeGreaterThan(50);
      const applied = applyAdaptation(copy, 0, identity(track.notes), settings);
      expect(applied.changes.size).toBe(0);
      const after = extractTrack(copy, 0);
      expect(after.notes.map((n) => [n.id, n.tick, n.string, n.fret, n.pitch])).toEqual(
        track.notes.map((n) => [n.id, n.tick, n.string, n.fret, n.pitch]),
      );
      expect(exportAlphaTex(alphaTab, copy, settings)).toBe(exportAlphaTex(alphaTab, original, settings));
    });
  }

  it('writes the adapted placements and fingers, and a Guitar Pro export keeps them', () => {
    const tex = demo('barre-chords');
    const original = loadAlphaTex(alphaTab, tex, settings);
    const copy = loadAlphaTex(alphaTab, tex, settings);
    const track = extractTrack(original, 0);
    const result = adapt(track.notes, track.instrument, NO_MIDDLE, 'playableFirst', undefined, undefined, track.context);
    expect(result.report.counts.unplayable).toBe(0);
    const applied = applyAdaptation(copy, 0, result, settings);
    expect(applied.changes.size).toBeGreaterThan(0);

    const expected = result.notes
      .map((n) => [n.tick, n.placement.string, n.placement.fret, n.placement.finger ?? -1])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const read = (score: alphaTab.model.Score): number[][] =>
      extractTrack(score, 0)
        .notes.map((n) => [n.tick, n.string, n.fret, n.originalFinger ?? -1])
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    expect(read(copy)).toEqual(expected);
    expect(expected.some((n) => n[3] === 2)).toBe(false);

    const bytes = exportGuitarPro(alphaTab, copy, settings);
    expect(bytes.length).toBeGreaterThan(500);
    const reloaded = loadScore(alphaTab, bytes, settings);
    expect(read(reloaded)).toEqual(expected);
    // The original is untouched.
    expect(extractTrack(original, 0).notes).toEqual(track.notes);
  });

  it('removes notes, turns an emptied beat into a rest and drops a removed legato', () => {
    const tex = '\\tuning (E4 B3 G3 D3 A2 E2)\n:4 3.6{h} 5.6 (0.1 1.2) 2.3';
    const copy = loadAlphaTex(alphaTab, tex, settings);
    const track = extractTrack(copy, 0);
    const result = identity(track.notes);
    const hammered = result.notes.find((n) => n.fx.hammerOrPull);
    expect(hammered).toBeDefined();
    if (hammered) hammered.change = 'legatoRemoved';
    const last = result.notes[result.notes.length - 1];
    result.removed.push(last);
    result.notes = result.notes.filter((n) => n !== last);
    const upper = result.notes.find((n) => n.string === 1);
    if (upper) {
      result.removed.push(upper);
      result.notes = result.notes.filter((n) => n !== upper);
    }
    applyAdaptation(copy, 0, result, settings);
    const beats = copy.tracks[0].staves[0].bars[0].voices[0].beats;
    expect(beats[0].notes[0].isHammerPullOrigin).toBe(false);
    expect(beats[1].notes[0].isHammerPullDestination).toBe(false);
    expect(beats[2].notes).toHaveLength(1);
    expect(beats[3].isRest).toBe(true);
    expect(extractTrack(copy, 0).notes.some((n) => n.fx.hammerOrPull)).toBe(false);
  });

  it('exports MIDI and alphaTex that are not empty', () => {
    const score = loadAlphaTex(alphaTab, demo('melody'), settings);
    const midi = exportMidi(alphaTab, score, settings);
    expect(String.fromCharCode(...midi.slice(0, 4))).toBe('MThd');
    expect(midi.length).toBeGreaterThan(200);
    expect(exportAlphaTex(alphaTab, score, settings)).toContain('\\tuning');
  });
});

describe('a staff without tablature', () => {
  it('places every note on the string that gives the lowest fret', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1"><part-list><score-part id="P1"><part-name>Melody</part-name></score-part></part-list>
<part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>
<note><pitch><step>E</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>
<note><pitch><step>G</step><octave>3</octave></pitch><duration>1</duration><type>quarter</type></note>
<note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>
<note><pitch><step>A</step><octave>2</octave></pitch><duration>1</duration><type>quarter</type></note>
</measure></part></score-partwise>`;
    const score = loadScore(alphaTab, new TextEncoder().encode(xml), settings);
    expect(listTracks(score)[0].hasTablature).toBe(false);
    const placed = ensureTablature(score, 0, makeInstrument('guitar', [64, 59, 55, 50, 45, 40], 0), settings);
    expect(placed).toBe(true);
    const track = extractTrack(score, 0);
    expect(track.hasTablature).toBe(true);
    // The pitches follow the staff transposition of the file; the placements are the lowest frets.
    for (const n of track.notes) {
      expect(n.pitch).toBe(track.instrument.tuning[n.string - 1] + n.fret);
      const lower = track.instrument.tuning.some((open) => n.pitch - open >= 0 && n.pitch - open < n.fret);
      expect(lower).toBe(false);
    }
    expect(track.notes).toHaveLength(4);
  });
});
