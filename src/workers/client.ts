// Client of the engine worker. One worker for the whole application, created
// at the first request.

import type {
  AdaptRequest,
  BassRequest,
  ChordChangeRequest,
  ChordPathRequest,
  EngineRequest,
  EngineResults,
  RequestMessage,
  ResponseMessage,
  VoicingsRequest,
} from './protocol';

interface Pending {
  resolve: (value: EngineResults[keyof EngineResults]) => void;
  reject: (reason: Error) => void;
  onProgress?: (ratio: number) => void;
}

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();

function ensureWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (event: MessageEvent<ResponseMessage>) => {
    const message = event.data;
    const entry = pending.get(message.id);
    if (!entry) return;
    if (message.type === 'progress') {
      entry.onProgress?.(message.ratio);
      return;
    }
    pending.delete(message.id);
    if (message.type === 'result') entry.resolve(message.result);
    else entry.reject(new Error(message.message));
  };
  worker.onerror = (event) => {
    // The worker died: fail every pending request and start a new one next time.
    for (const entry of pending.values()) entry.reject(new Error(event.message || 'engine worker error'));
    pending.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

function send<K extends EngineRequest['kind']>(
  request: Extract<EngineRequest, { kind: K }>,
  onProgress?: (ratio: number) => void,
): Promise<EngineResults[K]> {
  return new Promise<EngineResults[K]>((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve: resolve as Pending['resolve'], reject, onProgress });
    const message: RequestMessage = { id, request };
    try {
      ensureWorker().postMessage(message);
    } catch (error) {
      pending.delete(id);
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
}

export const engine = {
  adapt: (request: Omit<AdaptRequest, 'kind'>, onProgress?: (ratio: number) => void) =>
    send<'adapt'>({ kind: 'adapt', ...request }, onProgress),
  voicings: (request: Omit<VoicingsRequest, 'kind'>) => send<'voicings'>({ kind: 'voicings', ...request }),
  bass: (request: Omit<BassRequest, 'kind'>) => send<'bass'>({ kind: 'bass', ...request }),
  chordPath: (request: Omit<ChordPathRequest, 'kind'>) => send<'chordPath'>({ kind: 'chordPath', ...request }),
  chordChange: (request: Omit<ChordChangeRequest, 'kind'>) => send<'chordChange'>({ kind: 'chordChange', ...request }),
};
