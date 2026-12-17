// Text tablature export (docs/SPEC.md section 6.5): tablature, a fingering
// line under every system, an asterisk on the changed notes, a legend.

import type { AdaptedNote, Instrument } from '../engine/types';

export interface AsciiExportLabels {
  /** Text placed in front of the fingering line, for example "doigts". */
  fingers: string;
  /** Legend of the asterisk. */
  changed: string;
  /** Legend of the fingering line. */
  fingerLegend: string;
  /** Note shown when the rhythm is not written in this format. */
  noRhythm: string;
  tuning: string;
  capo: string;
}

export interface AsciiExportOptions {
  title?: string;
  /** Start tick of every bar. */
  barStarts?: number[];
  /** Maximum width of a system, in characters. */
  width?: number;
  /** Annotation of a bar, by bar index: it is written above the system that holds the bar. */
  barTexts?: Record<number, string>;
  labels: AsciiExportLabels;
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function stringNames(instrument: Instrument): string[] {
  const names = instrument.tuning.map((p) => NAMES[((p % 12) + 12) % 12]);
  // The highest string is written in lower case when its name is used twice.
  if (names.length > 1 && names[0] === names[names.length - 1]) names[0] = names[0].toLowerCase();
  const width = Math.max(...names.map((n) => n.length));
  return names.map((n) => n.padEnd(width, ' '));
}

interface Column {
  tick: number;
  cells: Array<string | null>;
  /** Character written just before the cell: legato or slide sign. */
  leads: Array<string | null>;
  finger: string;
  width: number;
}

function buildColumns(notes: AdaptedNote[], stringCount: number): Column[] {
  const sorted = notes.slice().sort((a, b) => a.tick - b.tick || a.placement.string - b.placement.string);
  const columns: Column[] = [];
  const lastFret = new Map<number, number>();
  for (const note of sorted) {
    // A tied note is the continuation of the previous one: nothing is struck.
    if (note.fx.tied) continue;
    let column = columns[columns.length - 1];
    if (!column || column.tick !== note.tick) {
      column = { tick: note.tick, cells: Array.from({ length: stringCount }, () => null), leads: Array.from({ length: stringCount }, () => null), finger: '', width: 1 };
      columns.push(column);
    }
    const s = note.placement.string;
    if (s < 1 || s > stringCount || column.cells[s - 1] !== null) continue;
    let cell = note.fx.dead ? 'x' : String(note.placement.fret);
    const legato = note.change !== 'legatoRemoved';
    const previous = lastFret.get(s);
    if (legato && note.fx.hammerOrPull && previous !== undefined) column.leads[s - 1] = note.placement.fret >= previous ? 'h' : 'p';
    else if (legato && note.fx.slide && previous !== undefined) column.leads[s - 1] = note.placement.fret >= previous ? '/' : '\\';
    if (note.fx.bend) cell += 'b';
    if (note.change) cell += '*';
    column.cells[s - 1] = cell;
    lastFret.set(s, note.placement.fret);
  }
  // Fingering line: the fingers of the column from the lowest string up.
  const byTick = new Map<number, AdaptedNote[]>();
  for (const note of sorted) {
    if (note.fx.tied) continue;
    const list = byTick.get(note.tick) ?? [];
    list.push(note);
    byTick.set(note.tick, list);
  }
  for (const column of columns) {
    const fingers = (byTick.get(column.tick) ?? [])
      .slice()
      .sort((a, b) => b.placement.string - a.placement.string)
      .map((n) => (n.placement.finger === null ? '' : n.placement.finger === 0 ? 'T' : String(n.placement.finger)))
      .join('');
    column.finger = fingers;
    column.width = Math.max(1, fingers.length, ...column.cells.map((c) => (c ? c.length : 0)));
  }
  return columns;
}

/** Writes an adapted track as a text tablature. */
export function exportAsciiTab(notes: AdaptedNote[], instrument: Instrument, options: AsciiExportOptions): string {
  const stringCount = instrument.tuning.length;
  const names = stringNames(instrument);
  const columns = buildColumns(notes, stringCount);
  const barStarts = (options.barStarts ?? []).slice().sort((a, b) => a - b);
  const maxWidth = options.width ?? 78;
  const labels = options.labels;
  const prefix = names[0].length + 1;
  const fingerPrefix = ' '.repeat(prefix);

  const out: string[] = [];
  if (options.title) out.push(options.title, '');
  const tuningText = instrument.tuning
    .slice()
    .reverse()
    .map((p) => NAMES[((p % 12) + 12) % 12])
    .join(' ');
  out.push(`${labels.tuning} ${tuningText}${instrument.capo > 0 ? `, ${labels.capo} ${instrument.capo}` : ''}`);
  out.push(labels.noRhythm, '');

  let lines: string[] = names.map((n) => `${n}|`);
  let fingerLine = fingerPrefix;
  let hasContent = false;
  let systemTexts: string[] = [];
  let lastTextBar = -1;
  const flush = (): void => {
    if (!hasContent) return;
    out.push(...systemTexts);
    systemTexts = [];
    for (const line of lines) out.push(line.endsWith('|') ? line : `${line}|`);
    out.push(fingerLine.replace(/\s+$/, ''));
    out.push('');
    lines = names.map((n) => `${n}|`);
    fingerLine = fingerPrefix;
    hasContent = false;
  };
  const append = (texts: string[], finger: string): void => {
    const width = texts[0].length;
    lines = lines.map((l, i) => l + texts[i]);
    fingerLine = fingerLine.padEnd(lines[0].length - width, ' ') + finger;
    hasContent = true;
  };

  let barIndex = 0;
  const barOf = (tick: number): number => {
    while (barIndex + 1 < barStarts.length && barStarts[barIndex + 1] <= tick) barIndex += 1;
    return barIndex;
  };
  let previousBar = columns.length > 0 ? barOf(columns[0].tick) : 0;
  for (const column of columns) {
    const bar = barOf(column.tick);
    const cellWidth = column.width + 1;
    if (bar !== previousBar && hasContent) {
      // An annotated bar starts a system, so that its text sits right above it.
      if (options.barTexts?.[bar] || lines[0].length + cellWidth + 2 > maxWidth) flush();
      else append(Array.from({ length: stringCount }, () => '|'), '');
    } else if (lines[0].length + cellWidth + 1 > maxWidth) {
      flush();
    }
    previousBar = bar;
    if (bar !== lastTextBar) {
      lastTextBar = bar;
      const text = options.barTexts?.[bar];
      if (text) systemTexts.push(text);
    }
    const texts = column.cells.map((cell, i) => `${column.leads[i] ?? '-'}${(cell ?? '').padEnd(column.width, '-')}`);
    append(texts, ` ${column.finger}`);
  }
  if (hasContent) lines = lines.map((l) => `${l}-`);
  flush();

  out.push(`* ${labels.changed}`);
  out.push(labels.fingerLegend);
  return `${out.join('\n')}\n`;
}
