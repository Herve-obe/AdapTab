// MIDI import (docs/SPEC.md section 6.1, priority 2).
//
// A Standard MIDI File is read here, without any library, and converted to
// alphaTex with pitched notes and no tuning, so that display, playback and
// export are shared with every other format. A MIDI file has no strings and
// no frets: the placements are computed afterwards (lowest fret first, then
// the engine), exactly as for a MusicXML file without tablature.
//
// MIDI stores performances, not notation. The rhythm is brought back to a grid
// of sixteenth notes, in one voice per track; percussion is left out.

export interface MidiNote {
  /** Start, in ticks of the file. */
  tick: number;
  durationTicks: number;
  /** MIDI pitch, 0 to 127. */
  pitch: number;
}

export interface MidiTrack {
  name: string;
  /** Channel, 0 to 15; 9 is percussion. */
  channel: number;
  /** General MIDI program, 0 to 127. */
  program: number;
  percussion: boolean;
  notes: MidiNote[];
}

export interface MidiFile {
  ticksPerQuarter: number;
  /** First tempo of the file, in quarter notes per minute. */
  tempo: number;
  /** First time signature of the file. */
  numerator: number;
  denominator: number;
  tracks: MidiTrack[];
}

class Reader {
  position = 0;

  constructor(
    private readonly bytes: Uint8Array,
    private readonly end = bytes.length,
  ) {}

  get done(): boolean {
    return this.position >= this.end;
  }

  byte(): number {
    if (this.position >= this.end) throw new Error('unexpected end of the MIDI file');
    return this.bytes[this.position++];
  }

  uint(size: number): number {
    let value = 0;
    for (let i = 0; i < size; i++) value = value * 256 + this.byte();
    return value;
  }

  /** Variable length quantity. */
  variable(): number {
    let value = 0;
    for (let i = 0; i < 4; i++) {
      const b = this.byte();
      value = value * 128 + (b & 0x7f);
      if ((b & 0x80) === 0) break;
    }
    return value;
  }

  text(size: number): string {
    let out = '';
    for (let i = 0; i < size; i++) out += String.fromCharCode(this.byte());
    return out;
  }

  skip(size: number): void {
    this.position = Math.min(this.end, this.position + size);
  }

  sub(size: number): Reader {
    const end = Math.min(this.end, this.position + size);
    const reader = new Reader(this.bytes, end);
    reader.position = this.position;
    this.position = end;
    return reader;
  }
}

interface Part {
  name: string;
  channel: number;
  program: number | null;
  notes: MidiNote[];
  /** Start ticks of the notes still sounding, by pitch. */
  open: Map<number, number[]>;
}

/** Reads a Standard MIDI File (formats 0 and 1). Throws when the bytes are not one. */
export function parseMidi(bytes: Uint8Array): MidiFile {
  const reader = new Reader(bytes);
  if (reader.text(4) !== 'MThd') throw new Error('not a MIDI file');
  const headerLength = reader.uint(4);
  const header = reader.sub(headerLength);
  header.uint(2); // format
  const trackCount = header.uint(2);
  const division = header.uint(2);
  if ((division & 0x8000) !== 0 || division === 0) throw new Error('MIDI time code division is not supported');

  let tempo: number | null = null;
  let signature: { numerator: number; denominator: number } | null = null;
  const parts: Part[] = [];

  for (let trackIndex = 0; trackIndex < trackCount && !reader.done; trackIndex++) {
    const id = reader.text(4);
    const length = reader.uint(4);
    if (id !== 'MTrk') {
      reader.skip(length);
      continue;
    }
    const track = reader.sub(length);
    let tick = 0;
    let status = 0;
    let trackName = '';
    const byChannel = new Map<number, Part>();
    const partOf = (channel: number): Part => {
      let part = byChannel.get(channel);
      if (!part) {
        part = { name: '', channel, program: null, notes: [], open: new Map() };
        byChannel.set(channel, part);
      }
      return part;
    };
    const noteOff = (part: Part, pitch: number): void => {
      const starts = part.open.get(pitch);
      const start = starts?.shift();
      if (start === undefined) return;
      part.notes.push({ tick: start, durationTicks: Math.max(1, tick - start), pitch });
    };

    while (!track.done) {
      tick += track.variable();
      let first = track.byte();
      if (first < 0x80) {
        // Running status: the byte is already the first data byte.
        if (status === 0) throw new Error('MIDI running status without a status');
        track.position -= 1;
        first = status;
      } else if (first < 0xf0) {
        status = first;
      }
      if (first === 0xff) {
        const type = track.byte();
        const size = track.variable();
        const data = track.sub(size);
        if (type === 0x03 && !trackName) trackName = data.text(size).trim();
        else if (type === 0x51 && size >= 3 && tempo === null) tempo = 60_000_000 / Math.max(1, data.uint(3));
        else if (type === 0x58 && size >= 2 && signature === null) signature = { numerator: data.byte(), denominator: 2 ** data.byte() };
        else if (type === 0x2f) break;
        continue;
      }
      if (first === 0xf0 || first === 0xf7) {
        track.skip(track.variable());
        continue;
      }
      const kind = first & 0xf0;
      const channel = first & 0x0f;
      if (kind === 0xc0 || kind === 0xd0) {
        const value = track.byte();
        if (kind === 0xc0) {
          const part = partOf(channel);
          // The program in force when the first note starts names the instrument.
          if (part.notes.length === 0 && part.open.size === 0) part.program = value;
        }
        continue;
      }
      const a = track.byte();
      const b = track.byte();
      if (kind === 0x90 && b > 0) {
        const part = partOf(channel);
        const starts = part.open.get(a);
        if (starts) starts.push(tick);
        else part.open.set(a, [tick]);
      } else if (kind === 0x80 || kind === 0x90) {
        noteOff(partOf(channel), a);
      }
    }

    // Notes never released end with the track.
    for (const part of byChannel.values()) {
      for (const [pitch, starts] of part.open) for (const start of starts) part.notes.push({ tick: start, durationTicks: Math.max(1, tick - start), pitch });
      part.open.clear();
      part.name = trackName;
      if (part.notes.length > 0) parts.push(part);
    }
  }

  return {
    ticksPerQuarter: division,
    tempo: tempo ?? 120,
    numerator: signature?.numerator ?? 4,
    denominator: signature?.denominator ?? 4,
    tracks: parts.map((part, index) => ({
      name: part.name || `${index + 1}`,
      channel: part.channel,
      program: part.program ?? 0,
      percussion: part.channel === 9,
      notes: part.notes.sort((x, y) => x.tick - y.tick || x.pitch - y.pitch),
    })),
  };
}

// ---------- Conversion to alphaTex ----------

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function texPitch(midi: number): string {
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

/**
 * Note values in sixteenth notes, longest first, with their alphaTex writing.
 * `align` is where a value may start in its bar: on a multiple of itself, and
 * a dotted value on a multiple of twice its undotted value.
 */
const VALUES: Array<{ units: number; align: number; tex: string }> = [
  { units: 16, align: 16, tex: '1' },
  { units: 12, align: 16, tex: '2{d}' },
  { units: 8, align: 8, tex: '2' },
  { units: 6, align: 8, tex: '4{d}' },
  { units: 4, align: 4, tex: '4' },
  { units: 3, align: 4, tex: '8{d}' },
  { units: 2, align: 2, tex: '8' },
  { units: 1, align: 1, tex: '16' },
];

/** Splits a length that starts at `position` in its bar into note values, each one starting where it is usually written. */
export function splitDuration(position: number, length: number): Array<{ units: number; tex: string }> {
  const out: Array<{ units: number; tex: string }> = [];
  let at = position;
  let left = length;
  while (left > 0) {
    const value = VALUES.find((v) => v.units <= left && at % v.align === 0) ?? VALUES[VALUES.length - 1];
    out.push({ units: value.units, tex: value.tex });
    at += value.units;
    left -= value.units;
  }
  return out;
}

interface Segment {
  /** Start and end, in sixteenth notes from the start of the piece. */
  start: number;
  end: number;
  /** Pitches struck together; empty for a rest. */
  pitches: number[];
}

/** One voice on a sixteenth note grid: chords at their onsets, rests in between. */
function segmentsOf(notes: MidiNote[], ticksPerQuarter: number): Segment[] {
  const unit = ticksPerQuarter / 4;
  const onsets = new Map<number, { pitches: Set<number>; end: number }>();
  for (const note of notes) {
    const start = Math.round(note.tick / unit);
    const end = Math.max(start + 1, Math.round((note.tick + note.durationTicks) / unit));
    const chord = onsets.get(start);
    if (chord) {
      chord.pitches.add(note.pitch);
      chord.end = Math.max(chord.end, end);
    } else {
      onsets.set(start, { pitches: new Set([note.pitch]), end });
    }
  }
  const starts = [...onsets.keys()].sort((a, b) => a - b);
  const segments: Segment[] = [];
  let cursor = 0;
  starts.forEach((start, index) => {
    const chord = onsets.get(start);
    if (!chord) return;
    if (start > cursor) segments.push({ start: cursor, end: start, pitches: [] });
    // A chord stops when the next one starts: one voice per track.
    const next = index + 1 < starts.length ? starts[index + 1] : Number.POSITIVE_INFINITY;
    const end = Math.min(chord.end, next);
    segments.push({ start, end, pitches: [...chord.pitches].sort((a, b) => a - b) });
    cursor = end;
  });
  return segments;
}

function texBeat(pitches: number[], value: string, tied: boolean): string {
  if (pitches.length === 0) return `r.${value}`;
  const notes = pitches.map((pitch) => `${texPitch(pitch)}${tied ? '{t}' : ''}`);
  return `${notes.length === 1 ? notes[0] : `(${notes.join(' ')})`}.${value}`;
}

/** Bars of one track, as alphaTex, padded with rests up to `barCount` bars. */
function texBars(segments: Segment[], barUnits: number, barCount: number): string[] {
  const bars: string[][] = Array.from({ length: barCount }, () => []);
  const filled: number[] = new Array<number>(barCount).fill(0);
  for (const segment of segments) {
    let at = segment.start;
    let tied = false;
    while (at < segment.end) {
      const bar = Math.floor(at / barUnits);
      if (bar >= barCount) break;
      const inBar = at - bar * barUnits;
      const length = Math.min(segment.end - at, barUnits - inBar);
      for (const value of splitDuration(inBar, length)) {
        bars[bar].push(texBeat(segment.pitches, value.tex, tied));
        tied = segment.pitches.length > 0;
      }
      filled[bar] = inBar + length;
      at += length;
    }
  }
  return bars.map((beats, bar) => {
    if (filled[bar] < barUnits) for (const value of splitDuration(filled[bar], barUnits - filled[bar])) beats.push(`r.${value.tex}`);
    return beats.join(' ');
  });
}

function safeText(text: string): string {
  return text.replace(/["\\]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** True for the General MIDI guitars (24 to 31) and basses (32 to 39). */
export function isFrettedProgram(program: number): boolean {
  return program >= 24 && program <= 39;
}

/**
 * Converts a MIDI file to alphaTex: one track per pitched MIDI track, with
 * pitched notes and no tuning. Throws when the file has no pitched note.
 */
export function midiToAlphaTex(midi: MidiFile, title = ''): string {
  const pitched = midi.tracks.filter((track) => !track.percussion && track.notes.length > 0);
  if (pitched.length === 0) throw new Error('no pitched track in the MIDI file');
  const barUnits = Math.max(1, Math.round((midi.numerator * 16) / midi.denominator));
  const all = pitched.map((track) => segmentsOf(track.notes, midi.ticksPerQuarter));
  const lastUnit = Math.max(...all.map((segments) => segments[segments.length - 1]?.end ?? 0));
  const barCount = Math.max(1, Math.ceil(lastUnit / barUnits));

  const lines: string[] = [];
  const safeTitle = safeText(title);
  if (safeTitle) lines.push(`\\title "${safeTitle}"`);
  lines.push(`\\tempo ${Math.max(20, Math.min(400, Math.round(midi.tempo)))}`);
  pitched.forEach((track, index) => {
    const bars = texBars(all[index], barUnits, barCount);
    const lowest = Math.min(...track.notes.map((note) => note.pitch));
    const bass = (track.program >= 32 && track.program <= 39) || lowest < 40;
    lines.push(`\\track "${safeText(track.name) || String(index + 1)}"`);
    lines.push(`\\instrument ${track.program}`);
    lines.push('\\staff {score}');
    // In parentheses: a chord at the start of the first bar must not be read as an argument.
    lines.push('\\tuning (none)');
    if (bass) lines.push('\\clef F4');
    if (index === 0) bars[0] = `\\ts (${midi.numerator} ${midi.denominator}) ${bars[0]}`;
    lines.push(bars.join(' |\n'));
  });
  return `${lines.join('\n')}\n`;
}
