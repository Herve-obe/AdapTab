// Chord sheet parser (docs/SPEC.md section 6.4): chords above lyrics, and
// the ChordPro format (chords in square brackets, directives in braces).

import { parseChordSymbol } from '../engine/chords';
import type { ChordSpec } from '../engine/chords';

export interface SheetChord {
  /** Symbol as written in the text. */
  symbol: string;
  spec: ChordSpec;
  /** Character position of the chord over the lyrics. */
  column: number;
}

export type SheetLine =
  | { kind: 'lyrics'; text: string; chords: SheetChord[] }
  | { kind: 'section'; text: string }
  | { kind: 'empty' };

export interface ChordSheet {
  title: string;
  artist: string;
  lines: SheetLine[];
  /** Every chord of the piece, in playing order. */
  sequence: SheetChord[];
  /** Distinct chords, in order of first appearance. */
  unique: SheetChord[];
}

const BAR_SIGNS = /^(\||\|\||\|:|:\||%|-|–|x\d+|\(?x\d+\)?|n\.?c\.?)$/i;

function chordOf(word: string): ChordSpec | null {
  const cleaned = word.replace(/^[([]+|[)\],.;:]+$/g, '');
  if (cleaned.length === 0) return null;
  return parseChordSymbol(cleaned);
}

/** Splits a line into words with their start column. */
function words(line: string): Array<{ text: string; column: number }> {
  const out: Array<{ text: string; column: number }> = [];
  const pattern = /\S+/g;
  let match = pattern.exec(line);
  while (match) {
    out.push({ text: match[0], column: match.index });
    match = pattern.exec(line);
  }
  return out;
}

/**
 * A line is a chord line when at least 70 % of its words are chord symbols.
 * Bar signs and repeat marks are not counted as words.
 */
export function isChordLine(line: string): boolean {
  const counted = words(line).filter((w) => !BAR_SIGNS.test(w.text));
  if (counted.length === 0) return false;
  const chords = counted.filter((w) => chordOf(w.text) !== null).length;
  // A single capital letter such as "A" starting a sentence is not enough
  // when the line also has ordinary words: the 70 % rule decides.
  return chords / counted.length >= 0.7;
}

function chordsOfLine(line: string): SheetChord[] {
  const out: SheetChord[] = [];
  for (const w of words(line)) {
    const spec = chordOf(w.text);
    if (spec) out.push({ symbol: w.text.replace(/^[([]+|[)\],.;:]+$/g, ''), spec, column: w.column });
  }
  return out;
}

const DIRECTIVE = /^\s*\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}\s*$/i;
const INLINE = /\[([^\]\s]{1,14})\]/g;

function isChordPro(text: string): boolean {
  if (/^\s*\{\s*(title|t|subtitle|st|artist|soc|eoc|start_of_chorus|start_of_verse|comment|c|key|capo)\b/im.test(text)) return true;
  let hits = 0;
  for (const match of text.matchAll(INLINE)) if (parseChordSymbol(match[1])) hits += 1;
  return hits >= 2;
}

function parseChordPro(text: string): ChordSheet {
  const sheet: ChordSheet = { title: '', artist: '', lines: [], sequence: [], unique: [] };
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^\s*#/.test(raw)) continue;
    const directive = DIRECTIVE.exec(raw);
    if (directive) {
      const name = directive[1].toLowerCase();
      const value = directive[2] ?? '';
      if (name === 'title' || name === 't') sheet.title = value;
      else if (name === 'artist' || name === 'subtitle' || name === 'st') sheet.artist = sheet.artist || value;
      else if (name === 'comment' || name === 'c' || name === 'ci' || name === 'comment_italic') sheet.lines.push({ kind: 'section', text: value });
      else if (name === 'start_of_chorus' || name === 'soc') sheet.lines.push({ kind: 'section', text: value || 'Chorus' });
      else if (name === 'start_of_verse' || name === 'sov') sheet.lines.push({ kind: 'section', text: value || 'Verse' });
      else if (name === 'start_of_bridge' || name === 'sob') sheet.lines.push({ kind: 'section', text: value || 'Bridge' });
      continue;
    }
    if (raw.trim().length === 0) {
      sheet.lines.push({ kind: 'empty' });
      continue;
    }
    const chords: SheetChord[] = [];
    let lyrics = '';
    let cursor = 0;
    for (const match of raw.matchAll(INLINE)) {
      const spec = parseChordSymbol(match[1]);
      const index = match.index ?? 0;
      lyrics += raw.slice(cursor, spec ? index : index + match[0].length);
      cursor = index + match[0].length;
      if (spec) chords.push({ symbol: match[1], spec, column: lyrics.length });
    }
    lyrics += raw.slice(cursor);
    sheet.lines.push({ kind: 'lyrics', text: lyrics.replace(/\s+$/, ''), chords });
  }
  return finish(sheet);
}

function finish(sheet: ChordSheet): ChordSheet {
  const seen = new Set<string>();
  for (const line of sheet.lines) {
    if (line.kind !== 'lyrics') continue;
    for (const chord of line.chords) {
      sheet.sequence.push(chord);
      const key = `${chord.spec.root}|${chord.spec.type}|${chord.spec.bass ?? ''}`;
      if (!seen.has(key)) {
        seen.add(key);
        sheet.unique.push(chord);
      }
    }
  }
  return sheet;
}

const SECTION = /^\s*[[(]?\s*(intro|verse|chorus|bridge|outro|solo|couplet|refrain|pont|pre-?chorus|pré-?refrain|interlude|final|coda)\b[^\])]*[\])]?\s*:?\s*$/i;

/** Parses a chord sheet: chords above the lyrics, or ChordPro. */
export function parseChordSheet(text: string): ChordSheet {
  if (isChordPro(text)) return parseChordPro(text);
  const sheet: ChordSheet = { title: '', artist: '', lines: [], sequence: [], unique: [] };
  const rows = text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
  let i = 0;
  let first = true;
  while (i < rows.length) {
    const row = rows[i];
    if (row.trim().length === 0) {
      sheet.lines.push({ kind: 'empty' });
    } else if (isChordLine(row)) {
      const chords = chordsOfLine(row);
      const next = rows[i + 1];
      if (next !== undefined && next.trim().length > 0 && !isChordLine(next) && !SECTION.test(next)) {
        sheet.lines.push({ kind: 'lyrics', text: next.replace(/\s+$/, ''), chords });
        i += 1;
      } else {
        sheet.lines.push({ kind: 'lyrics', text: '', chords });
      }
    } else if (SECTION.test(row)) {
      sheet.lines.push({ kind: 'section', text: row.trim().replace(/^[[(]\s*|\s*[\])]\s*:?$|:$/g, '') });
    } else if (first) {
      sheet.title = row.trim();
    } else {
      sheet.lines.push({ kind: 'lyrics', text: row.replace(/\s+$/, ''), chords: [] });
    }
    if (row.trim().length > 0) first = false;
    i += 1;
  }
  return finish(sheet);
}

/** True when the text contains chords: at least two chord lines or ChordPro chords. */
export function looksLikeChordSheet(text: string): boolean {
  if (isChordPro(text)) return true;
  let chordLines = 0;
  for (const row of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (row.trim().length > 0 && isChordLine(row)) chordLines += 1;
  }
  return chordLines >= 2;
}

/**
 * Text export of a chord sheet: the list of chords with their position in
 * fret notation (for example `x02210`), then the lyrics with their chords.
 */
export function exportChordSheet(
  sheet: ChordSheet,
  nameOf: (chord: SheetChord) => string,
  positionOf: (chord: SheetChord) => string | null,
  noPosition: string,
): string {
  const out: string[] = [];
  if (sheet.title) out.push(sheet.title);
  if (sheet.artist) out.push(sheet.artist);
  if (out.length > 0) out.push('');
  const width = Math.max(0, ...sheet.unique.map((c) => nameOf(c).length));
  for (const chord of sheet.unique) out.push(`${nameOf(chord).padEnd(width, ' ')}  ${positionOf(chord) ?? noPosition}`);
  out.push('');
  for (const line of sheet.lines) {
    if (line.kind === 'empty') out.push('');
    else if (line.kind === 'section') out.push(`[${line.text}]`);
    else {
      if (line.chords.length > 0) {
        let row = '';
        for (const chord of line.chords) {
          row = row.length > 0 && row.length >= chord.column ? `${row} ` : row.padEnd(chord.column, ' ');
          row += nameOf(chord);
        }
        out.push(row);
      }
      if (line.text.length > 0) out.push(line.text);
    }
  }
  return `${out.join('\n').replace(/\n{3,}/g, '\n\n')}\n`;
}
