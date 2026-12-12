// What the user chose in the tuner: instrument, tuning, mode and string. It is
// kept in memory for the session, so that it survives a visit to another tab.

import type { TunerKind, TunerMode } from '../../audio/tuner-core';
import { defaultPreset, instrumentKind, presetsFor, type InstrumentId } from '../../engine/instruments';

/** Tuning of the opened piece. */
export const CUSTOM_TUNING_ID = 'custom';
/** Tuning defined by the user in the editor; its notes are kept with the settings. */
export const USER_TUNING_ID = 'user';

export interface CustomTuning {
  instrument: InstrumentId;
  kind: TunerKind;
  /** MIDI notes, string 1 (highest) first. */
  tuning: number[];
}

export interface TunerSelection {
  instrument: InstrumentId;
  /**
   * Identifier of a preset, `CUSTOM_TUNING_ID` for the tuning of the opened piece,
   * or `USER_TUNING_ID` for the custom tuning of the user.
   */
  tuningId: string;
  custom: CustomTuning | null;
  mode: TunerMode;
  /** Index of the chosen string in the tuning (string 1 first). */
  stringIndex: number;
}

let remembered: TunerSelection | null = null;

export function initialSelection(defaultInstrument: InstrumentId): TunerSelection {
  if (remembered) return remembered;
  const preset = defaultPreset(defaultInstrument);
  return {
    instrument: defaultInstrument,
    tuningId: preset.id,
    custom: null,
    mode: 'auto',
    // The lowest string: where tuning usually starts.
    stringIndex: preset.tuning.length - 1,
  };
}

export function rememberSelection(selection: TunerSelection): void {
  remembered = selection;
}

/**
 * Tuning and kind of instrument of a selection.
 * @param userTuning custom tuning of the user for the instrument of the selection, if any
 */
export function resolveTuning(
  selection: TunerSelection,
  userTuning: number[] | null = null,
): { kind: TunerKind; tuning: number[] } {
  if (selection.tuningId === CUSTOM_TUNING_ID && selection.custom) {
    return { kind: selection.custom.kind, tuning: selection.custom.tuning };
  }
  if (selection.tuningId === USER_TUNING_ID) {
    // Nothing defined yet, or not for this instrument: the editor starts from the standard tuning.
    const standard = defaultPreset(selection.instrument).tuning;
    const fits = userTuning !== null && userTuning.length === standard.length;
    return { kind: instrumentKind(selection.instrument), tuning: fits ? userTuning : standard };
  }
  const preset = presetsFor(selection.instrument).find((p) => p.id === selection.tuningId) ?? defaultPreset(selection.instrument);
  return { kind: instrumentKind(selection.instrument), tuning: preset.tuning };
}

/** Instrument of the selector that fits the tuning of a piece. */
export function instrumentForTuning(kind: TunerKind, stringCount: number): InstrumentId {
  if (kind === 'bass') return stringCount >= 5 ? 'bass5' : 'bass4';
  return stringCount >= 7 ? 'guitar7' : 'guitar6';
}

export function withInstrument(selection: TunerSelection, instrument: InstrumentId): TunerSelection {
  const preset = defaultPreset(instrument);
  return { ...selection, instrument, tuningId: preset.id, stringIndex: preset.tuning.length - 1 };
}

export function withTuning(selection: TunerSelection, tuningId: string): TunerSelection {
  const next = { ...selection, tuningId };
  const count = resolveTuning(next).tuning.length;
  return { ...next, stringIndex: Math.min(selection.stringIndex, count - 1) };
}

/** Loads the tuning of the opened piece as the current tuning. */
export function withSongTuning(selection: TunerSelection, kind: TunerKind, tuning: number[]): TunerSelection {
  const instrument = instrumentForTuning(kind, tuning.length);
  return {
    ...selection,
    instrument,
    tuningId: CUSTOM_TUNING_ID,
    custom: { instrument, kind, tuning: tuning.slice() },
    stringIndex: tuning.length - 1,
  };
}
