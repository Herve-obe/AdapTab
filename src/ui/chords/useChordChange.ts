// Asks the engine worker for the best pair of positions of two chords and the
// cost of the change (docs/SPEC.md section 8.4, priority 2). Nothing is
// computed on the main thread; a late response to an earlier request is ignored.

import { useCallback, useEffect, useState } from 'react';
import type { ChordChangeResult } from '../../engine/chord-change';
import type { ChordSpec } from '../../engine/chords';
import type { HandProfile, Instrument } from '../../engine/types';
import { engine } from '../../workers/client';

export interface ChangeRequest {
  first: ChordSpec;
  second: ChordSpec;
  instrument: Instrument;
  profile: HandProfile;
}

interface OutcomeBase {
  request: ChangeRequest;
  attempt: number;
}

export type ChangeOutcome = (OutcomeBase & { kind: 'done'; data: ChordChangeResult }) | (OutcomeBase & { kind: 'error' });

export interface ChangeResults {
  /** Last answer received; it may belong to an earlier request while `busy` is true. */
  outcome: ChangeOutcome | null;
  busy: boolean;
  retry: () => void;
}

/** `request` is null while the change is not asked for: nothing is computed then. */
export function useChordChange(request: ChangeRequest | null): ChangeResults {
  const [outcome, setOutcome] = useState<ChangeOutcome | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (request === null) return;
    let stale = false;
    const settle = (next: ChangeOutcome) => {
      if (!stale) setOutcome(next);
    };
    engine.chordChange(request).then(
      (data) => settle({ request, attempt, kind: 'done', data }),
      () => settle({ request, attempt, kind: 'error' }),
    );
    return () => {
      stale = true;
    };
  }, [request, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const busy = request !== null && (outcome === null || outcome.request !== request || outcome.attempt !== attempt);
  return { outcome: request === null ? null : outcome, busy, retry };
}
