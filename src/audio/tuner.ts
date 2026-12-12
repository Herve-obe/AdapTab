// Browser part of the tuner (docs/SPEC.md section 7.1): microphone, Web Audio
// graph and analysis loop. Nothing is recorded, nothing is sent and nothing is
// played: the graph has no output. The measures themselves live in `tuner-core.ts`.

import { audioInputSupported } from './devices';
import { countChannels, MAX_INPUT_CHANNELS, resolveChannel } from './input-channel';
import { ANALYSES_PER_SECOND, TunerEngine, type TunerConfig, type TunerReading } from './tuner-core';

/** Why the tuner could not start. */
export type TunerErrorCode =
  /** The browser has no microphone access or no Web Audio (or the page is not served securely). */
  | 'unsupported'
  /** The user or the system refused the microphone. */
  | 'denied'
  /** No audio input on the device. */
  | 'no-device'
  /** The input exists but could not be opened, for example when another application holds it. */
  | 'failed';

export class TunerError extends Error {
  readonly code: TunerErrorCode;

  constructor(code: TunerErrorCode, cause?: unknown) {
    super(`tuner: ${code}`);
    this.name = 'TunerError';
    this.code = code;
    this.cause = cause;
  }
}

export interface TunerOptions {
  config: TunerConfig;
  /** Audio input chosen by the user, null for the system default. */
  deviceId: string | null;
  /** Channel of the input that feeds the analysis, from 0; null for the default behaviour. */
  channel: number | null;
  /** Called about 30 times per second with the current reading. */
  onReading: (reading: TunerReading) => void;
  /** Called when the input stops by itself, for example when it is unplugged. */
  onEnded?: () => void;
}

export interface TunerSession {
  /** Identifier of the input really in use, null when the browser does not tell. */
  readonly deviceId: string | null;
  /** False when the chosen input was not available and the default one was used instead. */
  readonly usedChosenDevice: boolean;
  /** Channels the input offers; 1 for a mono input or when the browser does not tell. */
  readonly channelCount: number;
  /** Channel really analysed, from 0; null when the default behaviour is in use. */
  readonly channel: number | null;
  /** Changes the instrument, the tuning, the mode, the string or the concert pitch. */
  setConfig(config: TunerConfig): void;
  /** Stops the tracks, closes the audio context and releases the screen. Safe to call twice. */
  stop(): void;
}

export function tunerSupported(): boolean {
  return audioInputSupported() && typeof AudioContext !== 'undefined';
}

function audioConstraints(deviceId: string | null, everyChannel: boolean): MediaTrackConstraints {
  return {
    // Voice processing would bend the pitch and pump the level: all of it is off.
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    // One channel, unless the user chose a channel of a multichannel interface:
    // then as many as the input has. It is only a wish, so a mono microphone still opens.
    channelCount: everyChannel ? { ideal: MAX_INPUT_CHANNELS } : 1,
    ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
  };
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : '';
}

function toTunerError(error: unknown): TunerError {
  switch (errorName(error)) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return new TunerError('denied', error);
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return new TunerError('no-device', error);
    case 'NotSupportedError':
      return new TunerError('unsupported', error);
    default:
      return new TunerError('failed', error);
  }
}

function requestStream(deviceId: string | null, everyChannel: boolean): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({ audio: audioConstraints(deviceId, everyChannel), video: false });
}

/** Opens one input: with every channel when asked, otherwise (or if that fails) with a single one. */
async function openInput(deviceId: string | null, everyChannel: boolean): Promise<MediaStream> {
  if (everyChannel) {
    try {
      return await requestStream(deviceId, true);
    } catch (error) {
      // A refusal or a missing input is final. Anything else is tried again as before.
      const name = errorName(error);
      if (toTunerError(error).code === 'denied' || name === 'OverconstrainedError' || name === 'NotFoundError') {
        throw error;
      }
    }
  }
  return requestStream(deviceId, false);
}

async function openStream(
  deviceId: string | null,
  everyChannel: boolean,
): Promise<{ stream: MediaStream; usedChosenDevice: boolean }> {
  try {
    return { stream: await openInput(deviceId, everyChannel), usedChosenDevice: true };
  } catch (error) {
    // The remembered input may be unplugged today: fall back on the default one.
    const name = errorName(error);
    if (deviceId && (name === 'OverconstrainedError' || name === 'NotFoundError')) {
      try {
        return { stream: await openInput(null, everyChannel), usedChosenDevice: false };
      } catch (fallbackError) {
        throw toTunerError(fallbackError);
      }
    }
    throw toTunerError(error);
  }
}

function stopStream(stream: MediaStream): void {
  for (const track of stream.getTracks()) track.stop();
}

/** Keeps the screen on while tuning, when the system allows it (7.1 point 7). */
class ScreenLock {
  private sentinel: WakeLockSentinel | null = null;
  private active = false;

  private readonly onVisibility = () => {
    // The system drops the lock when the page is hidden: ask again when it comes back.
    if (this.active && document.visibilityState === 'visible') void this.request();
  };

  acquire(): void {
    if (this.active) return;
    this.active = true;
    document.addEventListener('visibilitychange', this.onVisibility);
    void this.request();
  }

  release(): void {
    if (!this.active) return;
    this.active = false;
    document.removeEventListener('visibilitychange', this.onVisibility);
    const sentinel = this.sentinel;
    this.sentinel = null;
    if (sentinel) void sentinel.release().catch(() => undefined);
  }

  private async request(): Promise<void> {
    if (!('wakeLock' in navigator) || this.sentinel) return;
    try {
      const sentinel = await navigator.wakeLock.request('screen');
      if (!this.active) {
        void sentinel.release().catch(() => undefined);
        return;
      }
      this.sentinel = sentinel;
      sentinel.addEventListener('release', () => {
        if (this.sentinel === sentinel) this.sentinel = null;
      });
    } catch {
      // Refused (battery saver, hidden page): tuning works all the same.
    }
  }
}

/**
 * Starts listening. Must be called from a user action (a click), as browsers
 * require for audio. Rejects with a `TunerError` that says why it could not start.
 */
export async function startTuner(options: TunerOptions): Promise<TunerSession> {
  if (!tunerSupported()) throw new TunerError('unsupported');

  // Created before the permission prompt, while the user action is still fresh.
  let context: AudioContext;
  try {
    context = new AudioContext({ latencyHint: 'interactive' });
  } catch (error) {
    throw new TunerError('unsupported', error);
  }

  let stream: MediaStream;
  let usedChosenDevice: boolean;
  try {
    ({ stream, usedChosenDevice } = await openStream(options.deviceId, options.channel !== null));
  } catch (error) {
    void context.close().catch(() => undefined);
    throw error;
  }

  const engine = new TunerEngine(options.config);
  const lock = new ScreenLock();
  let source: MediaStreamAudioSourceNode;
  let splitter: ChannelSplitterNode | null = null;
  let highPass: BiquadFilterNode;
  let analyser: AnalyserNode;
  // The real channel count comes from the open track, not from what was asked.
  const track = stream.getAudioTracks()[0];
  const settings = track?.getSettings();
  const channels = countChannels(settings?.channelCount, track?.getCapabilities?.().channelCount?.max);
  const channel = resolveChannel(options.channel, channels.stream);
  try {
    if (context.state === 'suspended') await context.resume();
    // Graph: stream source, chosen channel if any, 20 Hz high-pass, analyser. No
    // connection to the destination.
    source = context.createMediaStreamSource(stream);
    highPass = context.createBiquadFilter();
    highPass.type = 'highpass';
    highPass.frequency.value = 20;
    highPass.Q.value = Math.SQRT1_2;
    analyser = context.createAnalyser();
    analyser.smoothingTimeConstant = 0;
    analyser.fftSize = engine.windowSize(context.sampleRate);
    if (channel === null) {
      source.connect(highPass);
    } else {
      // One output per channel of the stream: only the chosen one goes on.
      splitter = context.createChannelSplitter(channels.stream);
      source.connect(splitter);
      splitter.connect(highPass, channel);
    }
    highPass.connect(analyser);
  } catch (error) {
    stopStream(stream);
    void context.close().catch(() => undefined);
    throw new TunerError('failed', error);
  }

  let frame = new Float32Array(analyser.fftSize);
  let stopped = false;

  const analyse = () => {
    if (stopped || context.state !== 'running') return;
    // The sample rate can change when the system switches device: follow it.
    const size = engine.windowSize(context.sampleRate);
    if (analyser.fftSize !== size) analyser.fftSize = size;
    if (frame.length !== size) frame = new Float32Array(size);
    analyser.getFloatTimeDomainData(frame);
    options.onReading(engine.process(frame, context.sampleRate, performance.now()));
  };
  const timer = window.setInterval(analyse, 1000 / ANALYSES_PER_SECOND);

  const stop = () => {
    if (stopped) return;
    stopped = true;
    window.clearInterval(timer);
    lock.release();
    for (const track of stream.getTracks()) track.removeEventListener('ended', onTrackEnded);
    stopStream(stream);
    try {
      source.disconnect();
      splitter?.disconnect();
      highPass.disconnect();
    } catch {
      // Already disconnected.
    }
    void context.close().catch(() => undefined);
  };

  function onTrackEnded(): void {
    if (stopped) return;
    stop();
    options.onEnded?.();
  }
  for (const track of stream.getTracks()) track.addEventListener('ended', onTrackEnded);

  lock.acquire();

  return {
    deviceId: settings?.deviceId ?? null,
    usedChosenDevice,
    channelCount: channels.available,
    channel,
    setConfig: (config) => engine.setConfig(config),
    stop,
  };
}
