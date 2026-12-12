// Asks the engine worker for the positions of a chord (docs/SPEC.md sections
// 8.2 and 9.2). Nothing is computed on the main thread; a response that comes
// back after the request changed is ignored.

import { useCallback, useEffect, useState } from 'react';
import type { ChordSpec } from '../../engine/chords';
import type { HandProfile, Instrument } from '../../engine/types';
import type { VoicingResult } from '../../engine/voicings';
import { engine } from '../../workers/client';
import type { BassResult } from '../../workers/protocol';

export interface ChordRequest {
  spec: ChordSpec;
  instrument: Instrument;
  profile: HandProfile;
  inversions: boolean;
  /** Identifier of the tuning preset of `instrument`, kept with the favourites. */
  tuningId: string;
}

interface OutcomeBase {
  request: ChordRequest;
  attempt: number;
}

export type ChordOutcome =
  | (OutcomeBase & { kind: 'guitar'; data: VoicingResult })
  | (OutcomeBase & { kind: 'bass'; data: BassResult })
  | (OutcomeBase & { kind: 'error' });

export interface ChordResults {
  /** Last answer received; it may belong to an earlier request while `busy` is true. */
  outcome: ChordOutcome | null;
  busy: boolean;
  retry: () => void;
}

export function useChordResults(request: ChordRequest): ChordResults {
  const [outcome, setOutcome] = useState<ChordOutcome | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stale = false;
    const settle = (next: ChordOutcome) => {
      if (!stale) setOutcome(next);
    };
    const fail = () => settle({ request, attempt, kind: 'error' });
    const { spec, instrument, profile, inversions } = request;
    if (instrument.kind === 'bass') {
      engine.bass({ spec, instrument, profile }).then((data) => settle({ request, attempt, kind: 'bass', data }), fail);
    } else {
      engine
        .voicings({ spec, instrument, profile, options: { inversions } })
        .then((data) => settle({ request, attempt, kind: 'guitar', data }), fail);
    }
    return () => {
      stale = true;
    };
  }, [request, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const busy = outcome === null || outcome.request !== request || outcome.attempt !== attempt;
  return { outcome, busy, retry };
}

/** True once `flag` has stayed true for `ms`: a quick answer never flashes a loading state. */
export function useLingering(flag: boolean, ms: number): boolean {
  const [lingering, setLingering] = useState(false);
  useEffect(() => {
    if (!flag) return;
    const timer = window.setTimeout(() => setLingering(true), ms);
    return () => {
      window.clearTimeout(timer);
      setLingering(false);
    };
  }, [flag, ms]);
  return flag && lingering;
}
