/// <reference lib="webworker" />
// Engine worker: adaptation and chord dictionary off the main thread
// (docs/SPEC.md sections 5 and 9.2).

import { adapt, bassArpeggio, bassDoubleStops, bestChordChange, chooseVoicingPath, findVoicings } from '../engine';
import type { EngineRequest, EngineResults, RequestMessage, ResponseMessage } from './protocol';

declare const self: DedicatedWorkerGlobalScope;

function run(id: number, request: EngineRequest): EngineResults[keyof EngineResults] {
  switch (request.kind) {
    case 'adapt': {
      let last = -1;
      return adapt(
        request.notes,
        request.instrument,
        request.profile,
        request.level,
        request.locks,
        (ratio) => {
          // At most one progress message per percent.
          const step = Math.floor(ratio * 100);
          if (step === last) return;
          last = step;
          const message: ResponseMessage = { id, type: 'progress', ratio };
          self.postMessage(message);
        },
        request.context,
      );
    }
    case 'voicings':
      return findVoicings(request.spec, request.instrument, request.profile, request.options);
    case 'bass':
      return {
        arpeggio: bassArpeggio(request.spec, request.instrument, request.profile),
        doubleStops: bassDoubleStops(request.spec, request.instrument, request.profile),
      };
    case 'chordPath':
      return chooseVoicingPath(request.chords, request.instrument, request.profile);
    case 'chordChange':
      return bestChordChange(request.first, request.second, request.instrument, request.profile);
  }
}

self.onmessage = (event: MessageEvent<RequestMessage>) => {
  const { id, request } = event.data;
  let message: ResponseMessage;
  try {
    message = { id, type: 'result', result: run(id, request) };
  } catch (error) {
    message = { id, type: 'error', message: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(message);
};
