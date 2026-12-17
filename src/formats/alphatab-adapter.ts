// alphaTab adapter (docs/SPEC.md section 6.2).
//
// Reads an alphaTab Score into the NoteEvent list of the engine and writes an
// adaptation back into a second Score. The alphaTab module is received as a
// parameter so that the library stays in its own lazily loaded chunk.
//
// String numbering, checked in the installed types (Note.string: "1 is the
// lowest string on the guitar"): alphaTab counts from the lowest string, the
// engine from the highest. The two conversion functions below are the only
// place where the numbering changes, and a test locks them.

import type * as alphaTab from '@coderline/alphatab';
import { parseChordSymbol } from '../engine/chords';
import { guessKind, makeInstrument } from '../engine/instruments';
import type {
  AdaptContext,
  AdaptationResult,
  ChangeKind,
  Finger,
  Instrument,
  NoteEvent,
  NoteFx,
} from '../engine/types';

export type AlphaTabModule = typeof alphaTab;
type Score = alphaTab.model.Score;
type Staff = alphaTab.model.Staff;
type Beat = alphaTab.model.Beat;
type Note = alphaTab.model.Note;
type Settings = alphaTab.Settings;

/** alphaTab string number (1 = lowest) to engine string number (1 = highest). */
export function toEngineString(alphaTabString: number, stringCount: number): number {
  return stringCount - alphaTabString + 1;
}

/** Engine string number (1 = highest) to alphaTab string number (1 = lowest). */
export function toAlphaTabString(engineString: number, stringCount: number): number {
  return stringCount - engineString + 1;
}

// Values of alphaTab enums, read in the installed types. They are compared as
// numbers so that this file needs no runtime import of the library.
const FINGER_UNKNOWN = -2; // Fingers.Unknown
const SLIDE_SHIFT = 1; // SlideOutType.Shift
const SLIDE_LEGATO = 2; // SlideOutType.Legato
const SLIDE_NONE = 0; // SlideOutType.None
const SUB_TAB_FRET = 4; // NoteSubElement.GuitarTabFretNumber
const SUB_NOTE_HEAD = 1; // NoteSubElement.StandardNotationNoteHead

export interface TrackInfo {
  index: number;
  name: string;
  /** False for percussion: the track cannot be adapted. */
  adaptable: boolean;
  /** True when the file carries strings and frets. */
  hasTablature: boolean;
  stringCount: number;
  noteCount: number;
  kind: 'guitar' | 'bass';
  /** True for a track with tablature, or played by a guitar or a bass sound. */
  fretted: boolean;
}

export interface ExtractedTrack {
  notes: NoteEvent[];
  instrument: Instrument;
  context: AdaptContext;
  /** False when the file had no strings and frets (MusicXML without tablature). */
  hasTablature: boolean;
  /** Tempo at the start, in quarter notes per minute. */
  tempo: number;
}

function firstStaff(score: Score, trackIndex: number): Staff | null {
  const track = score.tracks[trackIndex];
  if (!track || track.staves.length === 0) return null;
  return track.staves[0];
}

function forEachBeat(staff: Staff, visit: (beat: Beat, path: string) => void): void {
  for (const bar of staff.bars) {
    for (const voice of bar.voices) {
      for (const beat of voice.beats) visit(beat, `${bar.index}.${voice.index}.${beat.index}`);
    }
  }
}

function noteId(path: string, note: Note): string {
  return `${path}.${note.index}`;
}

/** Engine tuning (string 1 = highest first) of a staff; alphaTab stores it the same way. */
function staffTuning(staff: Staff): number[] {
  return staff.tuning.slice();
}

function countNotes(staff: Staff): number {
  let n = 0;
  forEachBeat(staff, (beat) => {
    n += beat.notes.length;
  });
  return n;
}

function lowestPitch(staff: Staff): number {
  let low = Number.POSITIVE_INFINITY;
  forEachBeat(staff, (beat) => {
    for (const note of beat.notes) low = Math.min(low, note.realValue);
  });
  return low;
}

export function listTracks(score: Score): TrackInfo[] {
  return score.tracks.map((track, index) => {
    const staff = track.staves[0];
    const tuning = staff ? staffTuning(staff) : [];
    const hasTablature = tuning.length > 0 && !track.isPercussion;
    const noteCount = staff ? countNotes(staff) : 0;
    // General MIDI: guitars are programs 24 to 31, basses 32 to 39.
    const program = track.playbackInfo.program;
    let kind: 'guitar' | 'bass' = 'guitar';
    if (hasTablature) kind = guessKind(tuning);
    else if (program >= 32 && program <= 39) kind = 'bass';
    else if (!(program >= 24 && program <= 31) && staff && noteCount > 0 && lowestPitch(staff) < 40) kind = 'bass';
    return {
      index,
      name: track.name || `${index + 1}`,
      adaptable: !track.isPercussion && noteCount > 0,
      hasTablature,
      stringCount: tuning.length,
      noteCount,
      kind,
      fretted: hasTablature || (program >= 24 && program <= 39),
    };
  });
}

/** Index of the first track that can be adapted, or -1. */
export function defaultTrackIndex(score: Score): number {
  const tracks = listTracks(score);
  const withTab = tracks.find((t) => t.adaptable && t.hasTablature);
  return (withTab ?? tracks.find((t) => t.adaptable && t.fretted) ?? tracks.find((t) => t.adaptable))?.index ?? -1;
}

/**
 * Gives strings and frets to a staff that has none (MusicXML without
 * tablature): every note goes to the free string that gives the lowest fret.
 * Notes outside the range of the instrument are moved by octaves.
 * Does nothing when the staff already has a tuning.
 */
export function ensureTablature(score: Score, trackIndex: number, fallback: Instrument, settings: Settings): boolean {
  const staff = firstStaff(score, trackIndex);
  if (!staff || staff.tuning.length > 0) return false;
  const tuning = fallback.tuning;
  const count = tuning.length;
  const lowest = tuning[count - 1] + fallback.capo;
  const highest = tuning[0] + fallback.fretCount;
  staff.stringTuning.tunings = tuning.slice();
  staff.capo = fallback.capo;
  forEachBeat(staff, (beat) => {
    const used = new Set<number>();
    const ordered = beat.notes.slice().sort((a, b) => b.realValue - a.realValue);
    for (const note of ordered) {
      let pitch = note.realValue;
      while (pitch < lowest) pitch += 12;
      while (pitch > highest) pitch -= 12;
      let best = -1;
      let bestFret = Number.POSITIVE_INFINITY;
      for (let s = 1; s <= count; s++) {
        if (used.has(s)) continue;
        const fret = pitch - tuning[s - 1] - fallback.capo;
        if (fret >= 0 && fret + fallback.capo <= fallback.fretCount && fret < bestFret) {
          best = s;
          bestFret = fret;
        }
      }
      if (best < 0) {
        beat.removeNote(note);
        continue;
      }
      used.add(best);
      note.string = toAlphaTabString(best, count);
      note.fret = bestFret;
    }
  });
  staff.showTablature = true;
  consolidate(score, trackIndex, settings);
  return true;
}

interface TempoPoint {
  tick: number;
  bpm: number;
}

function tempoMap(score: Score): TempoPoint[] {
  const points: TempoPoint[] = [{ tick: 0, bpm: score.tempo > 0 ? score.tempo : 120 }];
  for (const masterBar of score.masterBars) {
    const length = masterBar.calculateDuration();
    for (const automation of masterBar.tempoAutomations) {
      if (automation.value > 0) points.push({ tick: masterBar.start + Math.round(automation.ratioPosition * length), bpm: automation.value });
    }
  }
  return points.sort((a, b) => a.tick - b.tick);
}

function bpmAt(points: TempoPoint[], tick: number): number {
  let bpm = points[0].bpm;
  for (const p of points) {
    if (p.tick > tick) break;
    bpm = p.bpm;
  }
  return bpm;
}

function fingerOf(note: Note): Finger | undefined {
  const f = note.leftHandFinger;
  return f === 0 || f === 1 || f === 2 || f === 3 || f === 4 ? f : undefined;
}

function fxOf(note: Note, beat: Beat): NoteFx {
  const fx: NoteFx = {};
  if (note.isTieDestination) fx.tied = true;
  if (note.isHammerPullDestination) fx.hammerOrPull = true;
  const origin = note.slideOrigin;
  if (origin && (origin.slideOutType === SLIDE_SHIFT || origin.slideOutType === SLIDE_LEGATO)) fx.slide = true;
  if (note.hasBend) fx.bend = true;
  if (note.isHarmonic) fx.harmonic = true;
  if (note.isDead) fx.dead = true;
  if (note.isLetRing || beat.isLetRing) fx.letRing = true;
  if (note.isLeftHandTapped || beat.tap) fx.tapped = true;
  return fx;
}

/** Reads a track into the notes of the engine, with ticks, tempo, tuning and capo. */
export function extractTrack(score: Score, trackIndex: number, uniformSpeed = false): ExtractedTrack {
  const staff = firstStaff(score, trackIndex);
  const tempos = tempoMap(score);
  if (!staff || staff.tuning.length === 0) {
    return {
      notes: [],
      instrument: makeInstrument('guitar', [64, 59, 55, 50, 45, 40], 0),
      context: {},
      hasTablature: false,
      tempo: tempos[0].bpm,
    };
  }
  const tuning = staffTuning(staff);
  const count = tuning.length;
  const instrument = makeInstrument(guessKind(tuning), tuning, Math.max(0, staff.capo));
  const notes: NoteEvent[] = [];
  const chordRoots: Array<{ tick: number; root: number }> = [];
  forEachBeat(staff, (beat, path) => {
    const tick = beat.absolutePlaybackStart;
    const chord = beat.chord;
    if (chord) {
      const spec = parseChordSymbol(chord.name);
      if (spec) chordRoots.push({ tick, root: spec.bass ?? spec.root });
    }
    for (const note of beat.notes) {
      if (note.string < 1 || note.string > count) continue;
      notes.push({
        id: noteId(path, note),
        tick,
        durationTicks: Math.max(1, beat.playbackDuration),
        msFromPrevOnset: 0,
        pitch: note.realValueWithoutHarmonic,
        string: toEngineString(note.string, count),
        fret: note.fret,
        originalFinger: fingerOf(note),
        fx: fxOf(note, beat),
      });
    }
  });
  notes.sort((a, b) => a.tick - b.tick || a.string - b.string);
  let previousOnset = Number.NaN;
  let previousGap = 0;
  for (const note of notes) {
    if (Number.isNaN(previousOnset)) {
      previousOnset = note.tick;
    } else if (note.tick !== previousOnset) {
      previousGap = ((note.tick - previousOnset) / 960) * (60000 / bpmAt(tempos, previousOnset));
      previousOnset = note.tick;
    }
    note.msFromPrevOnset = previousGap;
  }
  chordRoots.sort((a, b) => a.tick - b.tick);
  return {
    notes,
    instrument,
    context: {
      barStarts: score.masterBars.map((mb) => mb.start),
      ticksPerQuarter: 960,
      chordRoots: chordRoots.length > 0 ? chordRoots : undefined,
      uniformSpeed: uniformSpeed || undefined,
    },
    hasTablature: true,
    tempo: tempos[0].bpm,
  };
}

/**
 * Consolidation of the model after an edit. alphaTab documents `Score.finish`
 * for this; the links it derives (hammer-on targets, slide targets, slurs,
 * string lookups) are cleared first so that they are computed again from the
 * new strings.
 */
export function consolidate(score: Score, trackIndex: number, settings: Settings): void {
  const staff = firstStaff(score, trackIndex);
  if (staff) {
    forEachBeat(staff, (beat) => {
      beat.noteStringLookup.clear();
      beat.noteValueLookup.clear();
      beat.effectSlurOrigin = null;
      beat.effectSlurDestination = null;
      beat.isEffectSlurOrigin = false;
      beat.notes.forEach((note, index) => {
        note.index = index;
        beat.noteStringLookup.set(note.string, note);
        note.hammerPullOrigin = null;
        note.hammerPullDestination = null;
        note.slideOrigin = null;
        if (note.slideOutType === SLIDE_SHIFT || note.slideOutType === SLIDE_LEGATO) note.slideTarget = null;
        note.effectSlurOrigin = null;
        note.effectSlurDestination = null;
        note.isEffectSlurOrigin = false;
        note.hasEffectSlur = false;
      });
    });
  }
  score.finish(settings);
}

export interface AppliedAdaptation {
  /** Change kind of every changed note, keyed by the alphaTab note identifier. */
  changes: Map<number, ChangeKind>;
  /** Engine note identifier of every alphaTab note identifier still present. */
  engineIds: Map<number, string>;
}

/**
 * Writes an adaptation into a Score: string, fret and finger of every note,
 * removed notes deleted (an emptied beat becomes a rest), legato marked
 * `legatoRemoved` taken away. The Score must be a second copy read from the
 * bytes of the file: the original stays untouched.
 */
export function applyAdaptation(score: Score, trackIndex: number, result: AdaptationResult, settings: Settings): AppliedAdaptation {
  const changes = new Map<number, ChangeKind>();
  const engineIds = new Map<number, string>();
  const staff = firstStaff(score, trackIndex);
  if (!staff) return { changes, engineIds };
  const count = staff.tuning.length;
  const byId = new Map<string, Note>();
  forEachBeat(staff, (beat, path) => {
    for (const note of beat.notes) byId.set(noteId(path, note), note);
  });

  const removed = new Set<Note>();
  for (const event of result.removed) {
    const note = byId.get(event.id);
    if (note) removed.add(note);
  }

  for (const adapted of result.notes) {
    const note = byId.get(adapted.id);
    if (!note || removed.has(note)) continue;
    if (adapted.change === 'legatoRemoved') {
      const hammerOrigin = note.hammerPullOrigin;
      if (hammerOrigin) hammerOrigin.isHammerPullOrigin = false;
      const slideOrigin = note.slideOrigin;
      if (slideOrigin) slideOrigin.slideOutType = SLIDE_NONE;
    }
    note.string = toAlphaTabString(adapted.placement.string, count);
    note.fret = adapted.placement.fret;
    note.leftHandFinger = adapted.placement.finger ?? FINGER_UNKNOWN;
    if (adapted.change) changes.set(note.id, adapted.change);
    engineIds.set(note.id, adapted.id);
  }

  for (const note of removed) {
    const destination = note.tieDestination;
    if (destination && !removed.has(destination)) {
      destination.isTieDestination = false;
      destination.tieOrigin = null;
    }
    const origin = note.tieOrigin;
    if (origin) origin.tieDestination = null;
    if (note.hammerPullOrigin) note.hammerPullOrigin.isHammerPullOrigin = false;
    if (note.slideOrigin) note.slideOrigin.slideOutType = SLIDE_NONE;
    note.beat.removeNote(note);
  }

  consolidate(score, trackIndex, settings);
  return { changes, engineIds };
}

/** Text annotation of every bar of a track (text of its first beat), by bar index. */
export function barTexts(score: Score, trackIndex: number): Record<number, string> {
  const out: Record<number, string> = {};
  const staff = firstStaff(score, trackIndex);
  if (!staff) return out;
  for (const bar of staff.bars) {
    const text = bar.voices[0]?.beats[0]?.text;
    if (text) out[bar.index] = text;
  }
  return out;
}

/** Engine identifier of every note of a track, keyed by the alphaTab note identifier. */
export function noteIdTable(score: Score, trackIndex: number): Map<number, string> {
  const table = new Map<number, string>();
  const staff = firstStaff(score, trackIndex);
  if (!staff) return table;
  forEachBeat(staff, (beat, path) => {
    for (const note of beat.notes) table.set(note.id, noteId(path, note));
  });
  return table;
}

/** Colours the changed notes (fret number and note head), or clears the colours. */
export function colourChanges(
  at: AlphaTabModule,
  score: Score,
  trackIndex: number,
  changes: Map<number, ChangeKind>,
  colours: Partial<Record<ChangeKind, string>> | null,
): void {
  const staff = firstStaff(score, trackIndex);
  if (!staff) return;
  forEachBeat(staff, (beat) => {
    for (const note of beat.notes) {
      const kind = changes.get(note.id);
      const css = kind && colours ? colours[kind] : undefined;
      const colour = css ? at.model.Color.fromJson(css) : null;
      if (!colour) {
        note.style = undefined;
        continue;
      }
      const style = new at.model.NoteStyle();
      style.colors.set(SUB_TAB_FRET, colour);
      style.colors.set(SUB_NOTE_HEAD, colour);
      note.style = style;
    }
  });
}

export function loadScore(at: AlphaTabModule, bytes: Uint8Array, settings: Settings): Score {
  return at.importer.ScoreLoader.loadScoreFromBytes(bytes, settings);
}

export function loadAlphaTex(at: AlphaTabModule, tex: string, settings: Settings): Score {
  return at.importer.ScoreLoader.loadAlphaTex(tex, settings);
}

export function exportGuitarPro(at: AlphaTabModule, score: Score, settings: Settings): Uint8Array {
  return new at.exporter.Gp7Exporter().export(score, settings);
}

export function exportAlphaTex(at: AlphaTabModule, score: Score, settings: Settings): string {
  return new at.exporter.AlphaTexExporter().exportToString(score, settings);
}

export function exportMidi(at: AlphaTabModule, score: Score, settings: Settings): Uint8Array {
  const file = new at.midi.MidiFile();
  const handler = new at.midi.AlphaSynthMidiFileHandler(file, true);
  new at.midi.MidiFileGenerator(score, settings, handler).generate();
  return file.toBinary();
}
