// State shared between tabs for the current session only (nothing is stored).

import { create } from 'zustand';

export interface SongTuning {
  kind: 'guitar' | 'bass';
  /** MIDI notes from string 1 (highest) to the lowest. */
  tuning: number[];
  title: string;
}

export interface SessionState {
  /** Tuning of the tablature opened in the Adapt tab, for "Tune like this piece" (7.3). */
  songTuning: SongTuning | null;
  /** Set by the Adapt tab to ask the tuner to load the song tuning. */
  tunerRequest: SongTuning | null;
  setSongTuning: (t: SongTuning | null) => void;
  requestTuner: (t: SongTuning | null) => void;
}

export const useSession = create<SessionState>((set) => ({
  songTuning: null,
  tunerRequest: null,
  setSongTuning: (songTuning) => set({ songTuning }),
  requestTuner: (tunerRequest) => set({ tunerRequest }),
}));
