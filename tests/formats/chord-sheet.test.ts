// Chord sheets (docs/SPEC.md sections 6.4 and 11.2) and format detection (6.1).
import { describe, expect, it } from 'vitest';
import { exportChordSheet, isChordLine, looksLikeChordSheet, parseChordSheet } from '../../src/formats/chord-sheet';
import { detectFile, detectText, exportName } from '../../src/formats/detect';

const SHEET = `Chanson d'essai

[Couplet]
G           Em
Sur le pont du matin
C              D7
A la claire fontaine
Am   F/C   G
`;

const CHORDPRO = `{title: Test song}
{artist: Nobody}
{start_of_chorus}
[G]Over the [Em]hills and [C]far a[D7]way
{end_of_chorus}
No chord on this line
`;

describe('chord lines and lyric lines', () => {
  it('applies the 70 % rule', () => {
    expect(isChordLine('G           Em')).toBe(true);
    expect(isChordLine('Am   F/C   G')).toBe(true);
    expect(isChordLine('| G | Em | C | D7 |')).toBe(true);
    expect(isChordLine('C#m7  Bbmaj7  F#dim  Gsus4  Aadd9')).toBe(true);
    expect(isChordLine('Sur le pont du matin')).toBe(false);
    expect(isChordLine('A la claire fontaine')).toBe(false);
    expect(isChordLine('Am I the one')).toBe(false);
    expect(isChordLine('')).toBe(false);
  });

  it('accepts latin names', () => {
    expect(isChordLine('Do   Lam   Fa   Sol7')).toBe(true);
    const sheet = parseChordSheet('Do   Lam   Fa   Sol7\nUne ligne de paroles\nRém  Sol  Do\n');
    expect(sheet.sequence.map((c) => [c.spec.root, c.spec.type])).toEqual([
      [0, ''],
      [9, 'm'],
      [5, ''],
      [7, '7'],
      [2, 'm'],
      [7, ''],
      [0, ''],
    ]);
    expect(sheet.unique).toHaveLength(6);
  });

  it('pairs chords with the lyrics under them', () => {
    const sheet = parseChordSheet(SHEET);
    expect(sheet.title).toBe("Chanson d'essai");
    const lyrics = sheet.lines.filter((l) => l.kind === 'lyrics');
    expect(lyrics).toHaveLength(3);
    expect(lyrics[0]).toMatchObject({ text: 'Sur le pont du matin' });
    if (lyrics[0].kind === 'lyrics') expect(lyrics[0].chords.map((c) => [c.symbol, c.column])).toEqual([['G', 0], ['Em', 12]]);
    if (lyrics[2].kind === 'lyrics') {
      expect(lyrics[2].text).toBe('');
      expect(lyrics[2].chords[1].spec).toEqual({ root: 5, type: '', bass: 0 });
    }
    expect(sheet.lines.some((l) => l.kind === 'section' && l.text === 'Couplet')).toBe(true);
    expect(sheet.unique.map((c) => c.symbol)).toEqual(['G', 'Em', 'C', 'D7', 'Am', 'F/C']);
  });

  it('reads ChordPro', () => {
    const sheet = parseChordSheet(CHORDPRO);
    expect(sheet.title).toBe('Test song');
    expect(sheet.artist).toBe('Nobody');
    const lyrics = sheet.lines.filter((l) => l.kind === 'lyrics');
    expect(lyrics[0]).toMatchObject({ text: 'Over the hills and far away' });
    if (lyrics[0].kind === 'lyrics') expect(lyrics[0].chords.map((c) => [c.symbol, c.column])).toEqual([['G', 0], ['Em', 9], ['C', 19], ['D7', 24]]);
    if (lyrics[1].kind === 'lyrics') expect(lyrics[1].chords).toHaveLength(0);
    expect(sheet.lines.some((l) => l.kind === 'section')).toBe(true);
  });

  it('exports the positions in fret notation', () => {
    const sheet = parseChordSheet(SHEET);
    const text = exportChordSheet(sheet, (c) => c.symbol, (c) => (c.symbol === 'Em' ? '022000' : null), 'none');
    expect(text).toContain('Em   022000');
    expect(text).toContain('G    none');
    expect(text).toContain('G           Em\nSur le pont du matin');
  });
});

describe('format detection', () => {
  const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

  it('sends binary and XML files to alphaTab', () => {
    expect(detectFile('song.gp5', new Uint8Array([1, 0, 2])).kind).toBe('alphatab');
    expect(detectFile('song.musicxml', bytes('<?xml version="1.0"?><score-partwise/>')).kind).toBe('alphatab');
    expect(detectFile('unknown.bin', new Uint8Array([80, 75, 3, 4, 0, 0])).kind).toBe('alphatab');
    expect(detectFile('song.atex', bytes('\\title "x"\n:4 0.1')).kind).toBe('alphatex');
  });

  it('classifies text files and offers both views when both are present', () => {
    const tab = 'e|--0--3--|\nB|--1--0--|\nG|--0--0--|\nD|--2--0--|\nA|--3--2--|\nE|-----3--|\n';
    expect(detectFile('a.txt', bytes(tab))).toMatchObject({ kind: 'text', hasTab: true, hasChords: false });
    expect(detectFile('a.txt', bytes(SHEET))).toMatchObject({ kind: 'text', hasTab: false, hasChords: true });
    expect(detectText(`${SHEET}\n${tab}`)).toMatchObject({ kind: 'text', hasTab: true, hasChords: true });
    expect(looksLikeChordSheet(CHORDPRO)).toBe(true);
    expect(detectText('Just some words\nand more words\n')).toMatchObject({ kind: 'text', hasTab: false, hasChords: false });
  });

  it('names what is not supported', () => {
    expect(detectFile('a.ptb', new Uint8Array(4))).toEqual({ kind: 'unsupported', reason: 'powertab' });
    expect(detectFile('a.tef', new Uint8Array(4))).toEqual({ kind: 'unsupported', reason: 'tabledit' });
    expect(detectFile('a.pdf', bytes('%PDF-1.7'))).toEqual({ kind: 'unsupported', reason: 'pdf' });
    expect(detectFile('a.png', new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toEqual({ kind: 'unsupported', reason: 'image' });
  });

  it('names the exported file after the original', () => {
    expect(exportName('My song.gp5', 'gp')).toBe('My song-adaptab.gp');
    expect(exportName('', 'txt')).toBe('tablature-adaptab.txt');
  });
});
