// Text tablature parser (docs/SPEC.md section 6.3).
//
// The format carries no rhythm: every played column becomes an eighth note and
// the bars follow the bar lines of the text.

import { makeInstrument } from '../engine/instruments';
import type { Instrument } from '../engine/types';

export interface AsciiNoteFx {
  /** Reached from the previous note of the line by a hammer-on or a pull-off. */
  hammerOrPull?: boolean;
  /** Reached from the previous note of the line by a slide. */
  slide?: boolean;
  bend?: boolean;
  vibrato?: boolean;
  dead?: boolean;
  ghost?: boolean;
  harmonic?: boolean;
}

export interface AsciiNote {
  /** Engine numbering: 1 = highest string = first line of the system. */
  string: number;
  fret: number;
  fx: AsciiNoteFx;
}

export interface AsciiTab {
  stringCount: number;
  /** Open strings, from string 1 (highest) to the lowest. */
  tuning: number[];
  /** False when the text gives no string names: standard tuning is assumed. */
  tuningKnown: boolean;
  kind: 'guitar' | 'bass';
  /** Bars, each a list of columns, each a list of simultaneous notes. */
  bars: AsciiNote[][][];
  /** Text lines found between the systems (section titles, lyrics). */
  annotations: string[];
  /**
   * Text written just above a system, with the index of the first bar of that
   * system: it is kept as an annotation of the score (6.3, point 6).
   */
  barTexts: Array<{ bar: number; text: string }>;
}

/** Lines of text kept above one system, and length of the annotation. */
const ANNOTATION_LINES = 2;
const ANNOTATION_LENGTH = 80;

const STANDARD: Record<number, number[]> = {
  4: [43, 38, 33, 28],
  5: [43, 38, 33, 28, 23],
  6: [64, 59, 55, 50, 45, 40],
  7: [64, 59, 55, 50, 45, 40, 35],
  8: [64, 59, 55, 50, 45, 40, 35, 30],
};

const LETTER_PC: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const NAME = /^\s*([A-Ga-g][#b♯♭]?)(?=\s*[|:-])/;
const BODY = /^[-0-9|:hpbrxXtsv~/\\()<>*.=\s^]+$/;

interface TabLine {
  name: string | null;
  content: string;
}

/** Reads one line as a tablature line, or returns null. */
function readTabLine(raw: string): TabLine | null {
  const line = raw.replace(/\s+$/, '');
  let name: string | null = null;
  let rest = line.replace(/^\s+/, '');
  const match = NAME.exec(rest);
  if (match) {
    name = match[1];
    rest = rest.slice(match[0].length).replace(/^\s*:?/, '');
  }
  if (!BODY.test(rest)) return null;
  const dashes = (rest.match(/-/g) ?? []).length;
  const digits = (rest.match(/[0-9]/g) ?? []).length;
  const bars = (rest.match(/\|/g) ?? []).length;
  if (dashes < 2 || (dashes + digits + bars) / Math.max(1, rest.replace(/\s/g, '').length) < 0.6) return null;
  // A line such as "b------" is a string name followed by the content, but a
  // content starting with a letter of the body alphabet stays the content.
  return { name, content: rest };
}

function pitchFromName(name: string, standard: number): number {
  let pc = LETTER_PC[name[0].toLowerCase()];
  const accidental = name[1];
  if (accidental === '#' || accidental === '♯') pc += 1;
  if (accidental === 'b' || accidental === '♭') pc -= 1;
  pc = ((pc % 12) + 12) % 12;
  let best = standard;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let pitch = standard - 6; pitch <= standard + 6; pitch++) {
    if (((pitch % 12) + 12) % 12 !== pc) continue;
    const distance = Math.abs(pitch - standard);
    if (distance < bestDistance) {
      best = pitch;
      bestDistance = distance;
    }
  }
  return best;
}

interface Token {
  line: number;
  column: number;
  width: number;
  fret: number;
  fx: AsciiNoteFx;
}

/** Splits the content of one line into fret tokens and applies the symbols. */
function tokenise(content: string, line: number, pending: { link: 'h' | 's' | null }): Token[] {
  const tokens: Token[] = [];
  let last: Token | null = null;
  let i = 0;
  const digit = (c: string | undefined): boolean => c !== undefined && c >= '0' && c <= '9';
  const pushNumber = (start: number, fx: AsciiNoteFx): number => {
    let end = start + 1;
    let fret = Number(content[start]);
    if (digit(content[end])) {
      const two = fret * 10 + Number(content[end]);
      if (two <= 24) {
        fret = two;
        end += 1;
      }
    }
    if (pending.link === 'h') fx.hammerOrPull = true;
    if (pending.link === 's') fx.slide = true;
    pending.link = null;
    last = { line, column: start, width: end - start, fret, fx };
    tokens.push(last);
    return end;
  };
  while (i < content.length) {
    const c = content[i];
    if (digit(c)) {
      i = pushNumber(i, {});
      continue;
    }
    if (c === '(' && digit(content[i + 1])) {
      i = pushNumber(i + 1, { ghost: true });
      if (content[i] === ')') i += 1;
      continue;
    }
    if (c === '<' && digit(content[i + 1])) {
      i = pushNumber(i + 1, { harmonic: true });
      if (content[i] === '>') i += 1;
      continue;
    }
    if (c === 'x' || c === 'X') {
      pending.link = null;
      last = { line, column: i, width: 1, fret: 0, fx: { dead: true } };
      tokens.push(last);
    } else if (c === 'h' || c === 'p') {
      pending.link = 'h';
    } else if (c === '/' || c === '\\' || c === 's') {
      pending.link = 's';
    } else if (c === 'b' || c === 'r' || c === '^') {
      const target: Token | null = last;
      if (target && c !== 'r') target.fx.bend = true;
      // The digits after a bend or a release give the target pitch, not a note.
      while (digit(content[i + 1])) i += 1;
    } else if (c === '~' || c === 'v') {
      const target: Token | null = last;
      if (target) target.fx.vibrato = true;
    } else if (c === '|') {
      last = null;
    }
    i += 1;
  }
  return tokens;
}

function parseSystem(lines: TabLine[], bars: AsciiNote[][][], carry: Array<{ link: 'h' | 's' | null }>): void {
  const width = Math.max(...lines.map((l) => l.content.length));
  const contents = lines.map((l) => l.content.padEnd(width, '-'));
  const tokens: Token[] = [];
  contents.forEach((content, index) => tokens.push(...tokenise(content, index, carry[index])));

  // Bar lines: columns where a line has '|' and no line has a note.
  const barColumns: number[] = [];
  for (let col = 0; col < width; col++) {
    const bars_ = contents.filter((c) => c[col] === '|').length;
    if (bars_ >= Math.ceil(contents.length / 2)) barColumns.push(col);
  }

  // Columns: tokens starting at the same index are simultaneous. A one digit
  // token right aligned under a two digit token joins its column.
  tokens.sort((a, b) => a.column - b.column || a.line - b.line);
  const groups: Array<{ column: number; end: number; tokens: Token[] }> = [];
  for (const token of tokens) {
    const group = groups[groups.length - 1];
    const sameLine = group?.tokens.some((t) => t.line === token.line) ?? false;
    if (group && !sameLine && (token.column === group.column || (token.column < group.end && token.width === 1))) {
      group.tokens.push(token);
      group.end = Math.max(group.end, token.column + token.width);
    } else {
      groups.push({ column: token.column, end: token.column + token.width, tokens: [token] });
    }
  }

  let current: AsciiNote[][] = [];
  let nextBar = 0;
  const closeBar = (): void => {
    if (current.length > 0) bars.push(current);
    current = [];
  };
  for (const group of groups) {
    while (nextBar < barColumns.length && barColumns[nextBar] < group.column) {
      closeBar();
      nextBar += 1;
    }
    current.push(
      group.tokens
        .slice()
        .sort((a, b) => a.line - b.line)
        .map((t) => ({ string: t.line + 1, fret: t.fret, fx: t.fx })),
    );
  }
  closeBar();
}

/** Parses a text tablature. Returns null when the text holds no system. */
export function parseAsciiTab(text: string): AsciiTab | null {
  const rawLines = text.replace(/\r\n?/g, '\n').split('\n');
  const systems: TabLine[][] = [];
  const above = new Map<TabLine[], string[]>();
  const annotations: string[] = [];
  let block: TabLine[] = [];
  // Last block of text lines met since the last system; a blank line ends a block.
  let pending: string[] = [];
  let gap = false;
  let blockAbove: string[] = [];
  const flush = (): void => {
    if (block.length >= 4 && block.length <= 8) {
      systems.push(block);
      above.set(block, blockAbove);
    }
    block = [];
  };
  for (const raw of rawLines) {
    const line = readTabLine(raw);
    if (line) {
      if (block.length === 0) {
        blockAbove = pending.slice(-ANNOTATION_LINES);
        pending = [];
        gap = false;
      }
      block.push(line);
    } else {
      flush();
      const text = raw.trim();
      if (text.length > 0) {
        annotations.push(text);
        if (gap) pending = [];
        gap = false;
        pending.push(text);
      } else {
        gap = true;
      }
    }
  }
  flush();
  if (systems.length === 0) return null;

  // The most frequent line count gives the number of strings.
  const frequency = new Map<number, number>();
  for (const s of systems) frequency.set(s.length, (frequency.get(s.length) ?? 0) + 1);
  let stringCount = systems[0].length;
  for (const [count, n] of frequency) if (n > (frequency.get(stringCount) ?? 0)) stringCount = count;
  const kept = systems.filter((s) => s.length === stringCount);

  const standard = STANDARD[stringCount];
  const named = kept.find((s) => s.every((l) => l.name !== null));
  const tuning = named ? named.map((l, i) => pitchFromName(l.name ?? 'e', standard[i])) : standard.slice();
  // Names must go down from the first line to the last; otherwise keep standard.
  const descending = tuning.every((p, i) => i === 0 || p < tuning[i - 1]);

  const bars: AsciiNote[][][] = [];
  const carry = Array.from({ length: stringCount }, () => ({ link: null as 'h' | 's' | null }));
  const barTexts: Array<{ bar: number; text: string }> = [];
  for (const system of kept) {
    const first = bars.length;
    parseSystem(system, bars, carry);
    const text = (above.get(system) ?? []).join(' / ').replace(/\s+/g, ' ').slice(0, ANNOTATION_LENGTH).trim();
    if (text && bars.length > first) barTexts.push({ bar: first, text });
  }
  if (bars.length === 0) return null;

  return {
    stringCount,
    tuning: descending ? tuning : standard.slice(),
    tuningKnown: named !== undefined && descending,
    kind: stringCount <= 5 ? 'bass' : 'guitar',
    bars,
    annotations,
    barTexts,
  };
}

/** True when the text contains at least one tablature system. */
export function looksLikeAsciiTab(text: string): boolean {
  let run = 0;
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    run = readTabLine(raw) ? run + 1 : 0;
    if (run >= 4) return true;
  }
  return false;
}

export function asciiInstrument(tab: AsciiTab): Instrument {
  return makeInstrument(tab.kind, tab.tuning, 0);
}

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function texPitch(midi: number): string {
  return `${SHARP_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

function texNote(note: AsciiNote, origin: { hammer: boolean; slide: boolean }): string {
  const effects: string[] = [];
  if (origin.hammer) effects.push('h');
  if (origin.slide) effects.push('sl');
  if (note.fx.bend) effects.push('b (0 4)');
  if (note.fx.vibrato) effects.push('v');
  if (note.fx.ghost) effects.push('g');
  if (note.fx.harmonic) effects.push('nh');
  const head = note.fx.dead ? `x.${note.string}` : `${note.fret}.${note.string}`;
  return effects.length > 0 ? `${head}{${effects.join(' ')}}` : head;
}

/**
 * Converts a parsed text tablature to alphaTex, so that display, playback and
 * export are shared with every other format (6.3, point 7).
 */
export function asciiTabToAlphaTex(tab: AsciiTab, title = '', tempo = 90): string {
  // Flat list of columns, to find the next note of each string.
  const flat: AsciiNote[][] = tab.bars.flat();
  const linkOut = new Map<AsciiNote, { hammer: boolean; slide: boolean }>();
  const lastOnString = new Map<number, AsciiNote>();
  for (const column of flat) {
    for (const note of column) {
      const previous = lastOnString.get(note.string);
      if (previous && (note.fx.hammerOrPull || note.fx.slide) && !previous.fx.dead && !note.fx.dead) {
        linkOut.set(previous, { hammer: note.fx.hammerOrPull === true, slide: note.fx.slide === true && !note.fx.hammerOrPull });
      }
      lastOnString.set(note.string, note);
    }
  }

  const lines: string[] = [];
  const safeTitle = title.replace(/["\\]/g, ' ').trim();
  if (safeTitle) lines.push(`\\title "${safeTitle}"`);
  lines.push(`\\tempo ${tempo}`);
  lines.push(`\\track "${tab.kind === 'bass' ? 'Bass' : 'Guitar'}"`);
  lines.push(`\\instrument ${tab.kind === 'bass' ? 33 : 25}`);
  lines.push('\\staff {tabs}');
  lines.push(`\\tuning (${tab.tuning.map(texPitch).join(' ')})`);
  if (tab.kind === 'bass') lines.push('\\clef F4');
  let signature = 0;
  const texts = new Map(tab.barTexts.map((entry) => [entry.bar, entry.text.replace(/["\\]/g, ' ').replace(/\s+/g, ' ').trim()]));
  const texBars = tab.bars.map((bar, barIndex) => {
    const parts: string[] = [];
    if (bar.length !== signature) {
      signature = bar.length;
      parts.push(`\\ts (${signature} 8)`);
    }
    parts.push(':8');
    bar.forEach((column, columnIndex) => {
      const notes = column.map((n) => texNote(n, linkOut.get(n) ?? { hammer: false, slide: false }));
      let beat = notes.length === 1 ? notes[0] : `(${notes.join(' ')})`;
      // The text above the system goes on the first beat of its first bar (beat
      // effects come after an explicit duration).
      const text = columnIndex === 0 ? texts.get(barIndex) : undefined;
      if (text) beat += `.8{txt "${text}"}`;
      parts.push(beat);
    });
    return parts.join(' ');
  });
  lines.push(texBars.join(' |\n'));
  return `${lines.join('\n')}\n`;
}
