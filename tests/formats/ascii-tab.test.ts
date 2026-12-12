// Text tablature (docs/SPEC.md sections 6.3, 6.5 and 11.2).
import * as alphaTab from '@coderline/alphatab';
import { describe, expect, it } from 'vitest';
import type { AdaptedNote } from '../../src/engine';
import { barTexts, extractTrack, loadAlphaTex } from '../../src/formats/alphatab-adapter';
import { exportAsciiTab } from '../../src/formats/ascii-export';
import { asciiInstrument, asciiTabToAlphaTex, looksLikeAsciiTab, parseAsciiTab } from '../../src/formats/ascii-tab';
import type { AsciiTab } from '../../src/formats/ascii-tab';

const SIX = `
Intro

e|-----0---3---|-0--------10-12-|
B|---1-----0---|-1--------------|
G|-0-------0---|-0---7h9p7------|
D|---------0---|-2-------------x|
A|---------2---|-3--5/7---------|
E|---------3---|------------8b--|
`;

const FOUR = `
G|-----------|---------5-7-|
D|-----5-7---|---5-7-------|
A|-5-7-------|-7-----------|
E|-----------|-------------|
`;

const LABELS = {
  fingers: 'fingers',
  changed: 'changed note',
  fingerLegend: 'Line under the system: fretting hand fingers, from the lowest string up.',
  noRhythm: 'Rhythm is not written in this format.',
  tuning: 'Tuning:',
  capo: 'capo',
};

function columns(tab: AsciiTab): string[] {
  return tab.bars.flat().map((col) => col.map((n) => `${n.string}:${n.fret}${n.fx.dead ? 'x' : ''}`).join(' '));
}

describe('text tablature parser', () => {
  it('reads a six line system: tuning, bars, columns and two digit frets', () => {
    const tab = parseAsciiTab(SIX);
    expect(tab).not.toBeNull();
    if (!tab) return;
    expect(tab.stringCount).toBe(6);
    expect(tab.kind).toBe('guitar');
    expect(tab.tuningKnown).toBe(true);
    expect(tab.tuning).toEqual([64, 59, 55, 50, 45, 40]);
    expect(tab.bars).toHaveLength(2);
    expect(columns(tab)).toEqual([
      '3:0',
      '2:1',
      '1:0',
      '1:3 2:0 3:0 4:0 5:2 6:3',
      '1:0 2:1 3:0 4:2 5:3',
      '5:5',
      '3:7',
      '5:7',
      '3:9',
      '3:7',
      '1:10',
      '6:8',
      '1:12',
      '4:0x',
    ]);
    expect(tab.annotations).toContain('Intro');
  });

  it('reads the symbols h, p, /, b and x', () => {
    const tab = parseAsciiTab(SIX);
    if (!tab) throw new Error('no tab');
    const flat = tab.bars.flat().flat();
    const g = flat.filter((n) => n.string === 3 && n.fret >= 7);
    expect(g.map((n) => [n.fret, n.fx.hammerOrPull === true])).toEqual([
      [7, false],
      [9, true],
      [7, true],
    ]);
    const a7 = flat.find((n) => n.string === 5 && n.fret === 7);
    expect(a7?.fx.slide).toBe(true);
    expect(flat.find((n) => n.string === 6 && n.fret === 8)?.fx.bend).toBe(true);
    expect(flat.find((n) => n.fx.dead)?.string).toBe(4);
  });

  it('reads a four line system as a bass', () => {
    const tab = parseAsciiTab(FOUR);
    if (!tab) throw new Error('no tab');
    expect(tab.stringCount).toBe(4);
    expect(tab.kind).toBe('bass');
    expect(tab.tuning).toEqual([43, 38, 33, 28]);
    expect(columns(tab)).toEqual(['3:5', '3:7', '2:5', '2:7', '3:7', '2:5', '2:7', '1:5', '1:7']);
    expect(tab.bars.map((b) => b.length)).toEqual([4, 5]);
  });

  it('assumes standard tuning without string names and reads other tunings from the names', () => {
    const unnamed = parseAsciiTab('|--0--|\n|--1--|\n|--0--|\n|--2--|\n|--3--|\n|-----|\n');
    expect(unnamed?.tuningKnown).toBe(false);
    expect(unnamed?.tuning).toEqual([64, 59, 55, 50, 45, 40]);
    const dropD = parseAsciiTab('e|--0--|\nB|--1--|\nG|--0--|\nD|--2--|\nA|--3--|\nD|--0--|\n');
    expect(dropD?.tuning).toEqual([64, 59, 55, 50, 45, 38]);
  });

  it('treats 25 and above as two frets and skips the target of a bend', () => {
    const tab = parseAsciiTab('e|-35--7b9--5-|\nB|------------|\nG|------------|\nD|------------|\nA|------------|\nE|------------|\n');
    if (!tab) throw new Error('no tab');
    expect(columns(tab)).toEqual(['1:3', '1:5', '1:7', '1:5']);
  });

  it('tells a tablature from ordinary text', () => {
    expect(looksLikeAsciiTab(SIX)).toBe(true);
    expect(looksLikeAsciiTab('Hello\n-----\nsome words - and dashes\n')).toBe(false);
    expect(parseAsciiTab('Just a line of lyrics\nAnd another one\n')).toBeNull();
  });
});

describe('conversion to alphaTab', () => {
  it('gives the same strings and frets once loaded by alphaTab', () => {
    for (const text of [SIX, FOUR]) {
      const tab = parseAsciiTab(text);
      if (!tab) throw new Error('no tab');
      const score = loadAlphaTex(alphaTab, asciiTabToAlphaTex(tab, 'Test'), new alphaTab.Settings());
      const track = extractTrack(score, 0, true);
      expect(track.instrument.tuning).toEqual(tab.tuning);
      expect(score.masterBars).toHaveLength(tab.bars.length);
      const byTick = new Map<number, string[]>();
      for (const n of track.notes) byTick.set(n.tick, [...(byTick.get(n.tick) ?? []), `${n.string}:${n.fret}${n.fx.dead ? 'x' : ''}`]);
      expect([...byTick.values()].map((v) => v.join(' '))).toEqual(columns(tab));
      // Every column is an eighth note.
      expect(new Set(track.notes.map((n) => n.durationTicks))).toEqual(new Set([480]));
      const legato = track.notes.filter((n) => n.fx.hammerOrPull).length;
      expect(legato).toBe(tab.bars.flat().flat().filter((n) => n.fx.hammerOrPull).length);
    }
  });
});

describe('text export', () => {
  it('gives the same notes when read again by the parser', () => {
    for (const text of [SIX, FOUR]) {
      const tab = parseAsciiTab(text);
      if (!tab) throw new Error('no tab');
      const score = loadAlphaTex(alphaTab, asciiTabToAlphaTex(tab), new alphaTab.Settings());
      const track = extractTrack(score, 0, true);
      const adapted: AdaptedNote[] = track.notes.map((n, i) => ({
        ...n,
        placement: { string: n.string, fret: n.fret, finger: n.fret === 0 ? null : 1, barre: false },
        change: i % 5 === 0 ? 'moved' : null,
      }));
      const exported = exportAsciiTab(adapted, track.instrument, { title: 'Test', barStarts: track.context.barStarts, labels: LABELS, width: 40 });
      expect(exported).toContain('*');
      expect(exported).toContain(LABELS.changed);
      const again = parseAsciiTab(exported);
      if (!again) throw new Error('export not parsed');
      expect(again.tuning).toEqual(tab.tuning);
      expect(columns(again)).toEqual(columns(tab));
      const links = (t: AsciiTab): string[] => t.bars.flat().flat().map((n) => `${n.fx.hammerOrPull ? 'h' : ''}${n.fx.slide ? 's' : ''}${n.fx.bend ? 'b' : ''}`);
      expect(links(again)).toEqual(links(tab));
    }
  });

  it('keeps the text above a system as an annotation of its first bar (6.3, point 6)', () => {
    const text = `Song title\nSome artist\n\n[Verse]\n${FOUR}\nHold "this" note\nsecond line\n${FOUR}`;
    const tab = parseAsciiTab(text);
    if (!tab) throw new Error('no tab');
    expect(tab.bars).toHaveLength(4);
    expect(tab.barTexts).toEqual([
      { bar: 0, text: '[Verse]' },
      { bar: 2, text: 'Hold "this" note / second line' },
    ]);

    // The annotation reaches the score, on the first beat of the bar.
    const settings = new alphaTab.Settings();
    const score = loadAlphaTex(alphaTab, asciiTabToAlphaTex(tab), settings);
    expect(barTexts(score, 0)).toEqual({ 0: '[Verse]', 2: 'Hold this note / second line' });
    // The notes are untouched by the annotation.
    const plain = loadAlphaTex(alphaTab, asciiTabToAlphaTex({ ...tab, barTexts: [] }), settings);
    const frets = (s: typeof score): string => extractTrack(s, 0, true).notes.map((n) => `${n.tick}:${n.string}:${n.fret}`).join(' ');
    expect(frets(score)).toBe(frets(plain));

    // And it comes back in the text export, above the system of its bar.
    const extract = extractTrack(score, 0, true);
    const notes: AdaptedNote[] = extract.notes.map((n) => ({ ...n, placement: { string: n.string, fret: n.fret, finger: null, barre: false }, change: null }));
    const exported = exportAsciiTab(notes, extract.instrument, { barStarts: extract.context.barStarts, barTexts: barTexts(score, 0), labels: LABELS });
    const lines = exported.split('\n');
    expect(lines[lines.indexOf('[Verse]') + 1]).toMatch(/^G\|/);
    expect(parseAsciiTab(exported)?.barTexts.map((entry) => entry.text)).toContain('[Verse]');
  });

  it('writes a fingering line under every system', () => {
    const notes: AdaptedNote[] = [0, 1, 2].map((i) => ({
      id: `n${i}`,
      tick: i * 480,
      durationTicks: 480,
      msFromPrevOnset: 250,
      pitch: 60 + i,
      string: 2,
      fret: 1 + i,
      fx: {},
      placement: { string: 2, fret: 1 + i, finger: i === 0 ? 1 : i === 1 ? 3 : 4, barre: false },
      change: i === 1 ? 'refingered' : null,
    }));
    const text = exportAsciiTab(notes, asciiInstrument({ stringCount: 6, tuning: [64, 59, 55, 50, 45, 40], tuningKnown: true, kind: 'guitar', bars: [], annotations: [], barTexts: [] }), {
      labels: LABELS,
    });
    const lines = text.split('\n');
    const b = lines.find((l) => l.startsWith('B|'));
    expect(b).toBe('B|-1-2*-3-|');
    const fingerLine = lines[lines.indexOf(b ?? '') + 5];
    expect(fingerLine).toBe('   1 3  4');
  });
});
