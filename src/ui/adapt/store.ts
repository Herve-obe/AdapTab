// State of the Adapt tab. It lives outside the components so that the opened
// piece survives a change of tab, and so that an error never loses the file.

import type * as alphaTab from '@coderline/alphatab';
import { create } from 'zustand';
import { defaultPreset, instrumentKind, makeInstrument } from '../../engine/instruments';
import type { AdaptLevel, AdaptationResult, ChangeKind, HandProfile, Instrument } from '../../engine/types';
import {
  applyAdaptation,
  colourChanges,
  defaultTrackIndex,
  ensureTablature,
  extractTrack,
  listTracks,
  loadAlphaTex,
  loadScore,
  noteIdTable,
} from '../../formats/alphatab-adapter';
import type { AlphaTabModule, AppliedAdaptation, ExtractedTrack, TrackInfo } from '../../formats/alphatab-adapter';
import { asciiTabToAlphaTex, parseAsciiTab } from '../../formats/ascii-tab';
import { parseChordSheet } from '../../formats/chord-sheet';
import type { ChordSheet } from '../../formats/chord-sheet';
import { decodeText, detectFile, detectText } from '../../formats/detect';
import type { Detection, UnsupportedReason } from '../../formats/detect';
import type { MessageKey } from '../../i18n';
import { useProfile } from '../../state/profile';
import { useSession } from '../../state/session';
import { engine } from '../../workers/client';
import { loadAlphaTab, modelSettings } from './alphatab';

export type ScoreLayout = 'tab' | 'score' | 'both';
export type Showing = 'adapted' | 'original' | 'both';

interface Source {
  /** File name, or a generic name for pasted text. */
  name: string;
  title: string;
  kind: 'binary' | 'alphatex' | 'ascii';
  bytes?: Uint8Array;
  tex?: string;
  /** Text tablature: the rhythm is not written (6.3, point 5). */
  rhythmUnknown: boolean;
  /** Text tablature without string names: standard tuning was assumed. */
  tuningAssumed: boolean;
}

/** Objects that React does not need to watch. `revision` tells when they change. */
export interface AdaptDocs {
  at: AlphaTabModule;
  settings: alphaTab.Settings;
  original: alphaTab.model.Score;
  adapted: alphaTab.model.Score | null;
  applied: AppliedAdaptation | null;
  extract: ExtractedTrack | null;
  /** alphaTab note identifiers of the original that the adaptation removed. */
  removedInOriginal: Set<number>;
  /** Paths `bar.voice.beat` of the beats that lost a note. */
  removedBeats: Set<string>;
}

let docs: AdaptDocs | null = null;
let runId = 0;

export function getDocs(): AdaptDocs | null {
  return docs;
}

export interface AdaptState {
  status: 'empty' | 'loading' | 'ready' | 'error';
  error: MessageKey | null;
  source: Source | null;
  /** Chord sheet found in the text, if any. */
  sheet: ChordSheet | null;
  hasScore: boolean;
  /** Which of the two views of a text is shown. */
  mode: 'score' | 'sheet';
  tracks: TrackInfo[];
  trackIndex: number;
  level: AdaptLevel;
  layout: ScoreLayout;
  showing: Showing;
  marking: boolean;
  computing: boolean;
  progress: number;
  result: AdaptationResult | null;
  instrument: Instrument | null;
  hasTablature: boolean;
  revision: number;
  focusBar: { index: number; nonce: number } | null;
  openFile: (file: File) => Promise<void>;
  openText: (text: string, name: string) => Promise<void>;
  openDemo: (id: string, title: string) => Promise<void>;
  close: () => void;
  setTrack: (index: number) => void;
  setLevel: (level: AdaptLevel) => void;
  setLayout: (layout: ScoreLayout) => void;
  setShowing: (showing: Showing) => void;
  setMarking: (on: boolean) => void;
  setMode: (mode: 'score' | 'sheet') => void;
  recompute: () => Promise<void>;
  refreshColours: () => void;
  goToBar: (index: number) => void;
}

const UNSUPPORTED: Record<UnsupportedReason, MessageKey> = {
  powertab: 'adapt.error.powertab',
  tabledit: 'adapt.error.tabledit',
  pdf: 'adapt.error.pdf',
  image: 'adapt.error.image',
  midi: 'adapt.error.midi',
  unknown: 'adapt.error.unknown',
};

const CHANGE_VARIABLES: Record<ChangeKind, string> = {
  refingered: '--chg-refingered',
  moved: '--chg-moved',
  octave: '--chg-octave',
  removed: '--chg-removed',
  legatoRemoved: '--chg-legato',
  unplayable: '--chg-unplayable',
};

function changeColours(): Partial<Record<ChangeKind, string>> {
  const style = getComputedStyle(document.documentElement);
  const out: Partial<Record<ChangeKind, string>> = {};
  for (const kind of Object.keys(CHANGE_VARIABLES) as ChangeKind[]) {
    const value = style.getPropertyValue(CHANGE_VARIABLES[kind]).trim();
    if (value) out[kind] = value;
  }
  return out;
}

function fallbackInstrument(): Instrument {
  const id = useProfile.getState().defaultInstrument;
  return makeInstrument(instrumentKind(id), defaultPreset(id).tuning, 0);
}

function freshScore(at: AlphaTabModule, settings: alphaTab.Settings, source: Source): alphaTab.model.Score {
  if (source.kind === 'binary' && source.bytes) return loadScore(at, source.bytes, settings);
  return loadAlphaTex(at, source.tex ?? '', settings);
}

function baseName(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

export const useAdapt = create<AdaptState>((set, get) => {
  /** Reads a detected source: builds the original Score and starts the adaptation. */
  async function open(detection: Detection, name: string, bytes: Uint8Array | null, title?: string): Promise<void> {
    const id = ++runId;
    docs = null;
    set({
      status: 'loading',
      error: null,
      source: null,
      sheet: null,
      hasScore: false,
      result: null,
      tracks: [],
      trackIndex: 0,
      computing: false,
      progress: 0,
      showing: 'adapted',
    });
    useSession.getState().setSongTuning(null);
    if (detection.kind === 'unsupported') {
      set({ status: 'error', error: UNSUPPORTED[detection.reason] });
      return;
    }

    let sheet: ChordSheet | null = null;
    let source: Source | null = null;
    if (detection.kind === 'alphatab' && bytes) {
      source = { name, title: title ?? baseName(name), kind: 'binary', bytes, rhythmUnknown: false, tuningAssumed: false };
    } else if (detection.kind === 'alphatex') {
      source = { name, title: title ?? baseName(name), kind: 'alphatex', tex: detection.text, rhythmUnknown: false, tuningAssumed: false };
    } else if (detection.kind === 'text') {
      if (detection.hasChords) sheet = parseChordSheet(detection.text);
      if (detection.hasTab) {
        const tab = parseAsciiTab(detection.text);
        if (tab) {
          source = {
            name,
            title: title ?? baseName(name),
            kind: 'ascii',
            tex: asciiTabToAlphaTex(tab),
            rhythmUnknown: true,
            tuningAssumed: !tab.tuningKnown,
          };
        }
      }
      if (!source && !sheet) {
        set({ status: 'error', error: 'adapt.error.text' });
        return;
      }
    }

    if (!source) {
      // Chords only: no score, the sheet view does the work.
      set({ status: 'ready', sheet, hasScore: false, mode: 'sheet', source: { name, title: sheet?.title || baseName(name), kind: 'ascii', rhythmUnknown: true, tuningAssumed: false } });
      return;
    }

    try {
      const at = await loadAlphaTab();
      if (id !== runId) return;
      const settings = modelSettings(at);
      const original = freshScore(at, settings, source);
      const tracks = listTracks(original);
      const trackIndex = defaultTrackIndex(original);
      if (trackIndex < 0) {
        set({ status: 'error', error: 'adapt.error.noTrack', source });
        return;
      }
      docs = { at, settings, original, adapted: null, applied: null, extract: null, removedInOriginal: new Set(), removedBeats: new Set() };
      set({
        status: 'ready',
        source,
        sheet,
        hasScore: true,
        mode: 'score',
        tracks,
        trackIndex,
        layout: source.rhythmUnknown ? 'tab' : get().layout,
      });
      await get().recompute();
    } catch {
      if (id !== runId) return;
      // The file is kept in `source`: the user can try again.
      set({ status: 'error', error: source.kind === 'binary' ? 'adapt.error.read' : 'adapt.error.parse', source });
    }
  }

  return {
    status: 'empty',
    error: null,
    source: null,
    sheet: null,
    hasScore: false,
    mode: 'score',
    tracks: [],
    trackIndex: 0,
    level: 'playableFirst',
    layout: 'tab',
    showing: 'adapted',
    marking: true,
    computing: false,
    progress: 0,
    result: null,
    instrument: null,
    hasTablature: true,
    revision: 0,
    focusBar: null,

    async openFile(file) {
      let bytes: Uint8Array;
      try {
        bytes = new Uint8Array(await file.arrayBuffer());
      } catch {
        set({ status: 'error', error: 'adapt.error.read' });
        return;
      }
      await open(detectFile(file.name, bytes), file.name, bytes);
    },

    async openText(text, name) {
      const detection = detectText(text);
      await open(detection, name, detection.kind === 'alphatab' ? new TextEncoder().encode(text) : null);
    },

    async openDemo(id, title) {
      set({ status: 'loading', error: null });
      try {
        const response = await fetch(new URL(`demos/${id}.atex`, document.baseURI));
        if (!response.ok) throw new Error(String(response.status));
        const text = decodeText(new Uint8Array(await response.arrayBuffer()));
        await open({ kind: 'alphatex', text }, `${id}.atex`, null, title);
      } catch {
        set({ status: 'error', error: 'adapt.error.read' });
      }
    },

    close() {
      runId += 1;
      docs = null;
      useSession.getState().setSongTuning(null);
      set({ status: 'empty', error: null, source: null, sheet: null, hasScore: false, result: null, tracks: [], computing: false, instrument: null });
    },

    setTrack(index) {
      if (index === get().trackIndex) return;
      set({ trackIndex: index });
      void get().recompute();
    },

    setLevel(level) {
      if (level === get().level) return;
      set({ level });
      void get().recompute();
    },

    setLayout(layout) {
      set({ layout });
    },

    setShowing(showing) {
      set({ showing });
    },

    setMarking(marking) {
      set({ marking });
      get().refreshColours();
    },

    setMode(mode) {
      set({ mode });
    },

    refreshColours() {
      if (!docs || !docs.adapted || !docs.applied) return;
      colourChanges(docs.at, docs.adapted, get().trackIndex, docs.applied.changes, get().marking ? changeColours() : null);
      set({ revision: get().revision + 1 });
    },

    goToBar(index) {
      set({ focusBar: { index, nonce: Date.now() } });
    },

    async recompute() {
      const current = docs;
      const source = get().source;
      if (!current || !source) return;
      const id = ++runId;
      const { at, settings, original } = current;
      const trackIndex = get().trackIndex;
      const profile: HandProfile = useProfile.getState().profile;
      set({ computing: true, progress: 0, error: null, status: 'ready' });
      try {
        const info = get().tracks.find((t) => t.index === trackIndex);
        const hasTablature = info?.hasTablature ?? true;
        if (!hasTablature) ensureTablature(original, trackIndex, fallbackInstrument(), settings);
        const extract = extractTrack(original, trackIndex, source.rhythmUnknown);
        // "Fingerings only" needs the placements of the file (6.1).
        const level: AdaptLevel = !hasTablature && get().level === 'fingeringOnly' ? 'playableFirst' : get().level;
        const result = await engine.adapt(
          { notes: extract.notes, instrument: extract.instrument, profile, level, context: extract.context },
          (ratio) => {
            if (id === runId) set({ progress: ratio });
          },
        );
        if (id !== runId) return;
        const adapted = freshScore(at, settings, source);
        if (!hasTablature) ensureTablature(adapted, trackIndex, fallbackInstrument(), settings);
        const applied = applyAdaptation(adapted, trackIndex, result, settings);
        if (get().marking) colourChanges(at, adapted, trackIndex, applied.changes, changeColours());

        const removedIds = new Set(result.removed.map((n) => n.id));
        const removedInOriginal = new Set<number>();
        for (const [noteId, engineId] of noteIdTable(original, trackIndex)) if (removedIds.has(engineId)) removedInOriginal.add(noteId);
        const removedBeats = new Set<string>();
        for (const engineId of removedIds) removedBeats.add(engineId.slice(0, engineId.lastIndexOf('.')));

        docs = { ...current, adapted, applied, extract, removedInOriginal, removedBeats };
        set({
          computing: false,
          progress: 1,
          result,
          level,
          instrument: extract.instrument,
          hasTablature,
          revision: get().revision + 1,
        });
        useSession.getState().setSongTuning({ kind: extract.instrument.kind, tuning: extract.instrument.tuning, title: source.title });
      } catch {
        if (id !== runId) return;
        set({ computing: false, status: 'error', error: 'adapt.error.compute' });
      }
    },
  };
});
