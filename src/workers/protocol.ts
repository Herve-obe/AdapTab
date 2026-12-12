// Typed messages between the interface and the engine worker (docs/SPEC.md
// section 9.2): request identifier, progress, result, error.

import type { ChordChangeResult } from '../engine/chord-change';
import type { ChordSpec } from '../engine/chords';
import type {
  AdaptContext,
  AdaptLevel,
  AdaptationResult,
  AdaptedNote,
  HandProfile,
  Instrument,
  NoteEvent,
  Placement,
} from '../engine/types';
import type { DoubleStop, Voicing, VoicingOptions, VoicingResult } from '../engine/voicings';

export interface AdaptRequest {
  kind: 'adapt';
  notes: NoteEvent[];
  instrument: Instrument;
  profile: HandProfile;
  level: AdaptLevel;
  locks?: Record<string, Placement>;
  context?: AdaptContext;
}

export interface VoicingsRequest {
  kind: 'voicings';
  spec: ChordSpec;
  instrument: Instrument;
  profile: HandProfile;
  options?: VoicingOptions;
}

export interface BassRequest {
  kind: 'bass';
  spec: ChordSpec;
  instrument: Instrument;
  profile: HandProfile;
}

export interface ChordPathRequest {
  kind: 'chordPath';
  chords: ChordSpec[];
  instrument: Instrument;
  profile: HandProfile;
}

export interface ChordChangeRequest {
  kind: 'chordChange';
  first: ChordSpec;
  second: ChordSpec;
  instrument: Instrument;
  profile: HandProfile;
}

export type EngineRequest = AdaptRequest | VoicingsRequest | BassRequest | ChordPathRequest | ChordChangeRequest;

export interface BassResult {
  arpeggio: AdaptedNote[];
  doubleStops: DoubleStop[];
}

export interface EngineResults {
  adapt: AdaptationResult;
  voicings: VoicingResult;
  bass: BassResult;
  chordPath: Array<Voicing | null>;
  chordChange: ChordChangeResult;
}

export type RequestMessage = { id: number; request: EngineRequest };

export type ResponseMessage =
  | { id: number; type: 'progress'; ratio: number }
  | { id: number; type: 'result'; result: EngineResults[keyof EngineResults] }
  | { id: number; type: 'error'; message: string };
