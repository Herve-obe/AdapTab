// Runs the tuner for the screen: starts on a user action, follows the settings,
// stops when the screen goes away (docs/SPEC.md section 7.1).

import { useCallback, useEffect, useRef, useState } from 'react';
import { startTuner, TunerError, tunerSupported, type TunerErrorCode, type TunerSession } from '../../audio/tuner';
import type { InputState, TunerConfig, TunerPitch } from '../../audio/tuner-core';

export type TunerPhase = 'idle' | 'starting' | 'running';
/** Why the tuner is not running: a start failure, or an input that stopped by itself. */
export type TunerProblem = TunerErrorCode | 'ended';

/** What the screen shows for one analysis. */
export interface TunerFrame {
  pitch: TunerPitch | null;
  /** True when the display is frozen on the last measure. */
  held: boolean;
  /** State of the input, with the clipping alert held for a moment so that it can be read. */
  input: InputState;
  /** Peak level in dBFS, falling slowly so that it can be read. */
  levelDb: number;
}

export interface TunerLive {
  supported: boolean;
  phase: TunerPhase;
  problem: TunerProblem | null;
  frame: TunerFrame | null;
  /** Input really in use while running. */
  activeDeviceId: string | null;
  /** True when the chosen input was missing and the default one is used. */
  usingFallbackInput: boolean;
  /** Starts listening on the given input. Call it from a user action. */
  start: (deviceId: string | null) => void;
  stop: () => void;
}

/** Fall of the displayed level, in decibels per second. */
const LEVEL_FALL_DB_PER_SECOND = 24;
const CLIP_HOLD_MS = 1500;

export function useTuner(config: TunerConfig): TunerLive {
  const [phase, setPhase] = useState<TunerPhase>('idle');
  const [problem, setProblem] = useState<TunerProblem | null>(null);
  const [frame, setFrame] = useState<TunerFrame | null>(null);
  const [activeDeviceId, setActiveDeviceId] = useState<string | null>(null);
  const [usingFallbackInput, setUsingFallbackInput] = useState(false);

  const session = useRef<TunerSession | null>(null);
  /** Counts the starts and stops: a late answer of an older start is ignored. */
  const run = useRef(0);
  const latestConfig = useRef(config);
  const meter = useRef({ levelDb: -Infinity, at: 0, clipUntil: 0 });

  const halt = useCallback(() => {
    run.current += 1;
    session.current?.stop();
    session.current = null;
  }, []);

  const stop = useCallback(() => {
    halt();
    setPhase('idle');
    setFrame(null);
    setActiveDeviceId(null);
    setUsingFallbackInput(false);
  }, [halt]);

  const start = useCallback(
    (deviceId: string | null) => {
      halt();
      const current = run.current;
      meter.current = { levelDb: -Infinity, at: 0, clipUntil: 0 };
      setProblem(null);
      setFrame(null);
      setPhase('starting');

      startTuner({
        config: latestConfig.current,
        deviceId,
        onReading: (reading) => {
          if (run.current !== current) return;
          const now = performance.now();
          const m = meter.current;
          const fallen = m.levelDb - ((now - m.at) / 1000) * LEVEL_FALL_DB_PER_SECOND;
          m.levelDb = Math.max(reading.peakDb, fallen);
          m.at = now;
          if (reading.input === 'clipping') m.clipUntil = now + CLIP_HOLD_MS;
          setFrame({
            pitch: reading.pitch,
            held: reading.held,
            input: now < m.clipUntil ? 'clipping' : reading.input,
            levelDb: m.levelDb,
          });
        },
        onEnded: () => {
          if (run.current !== current) return;
          session.current = null;
          run.current += 1;
          setPhase('idle');
          setFrame(null);
          setActiveDeviceId(null);
          setProblem('ended');
        },
      }).then(
        (started) => {
          if (run.current !== current) {
            started.stop();
            return;
          }
          // The settings may have changed while the browser asked for the microphone.
          started.setConfig(latestConfig.current);
          session.current = started;
          setActiveDeviceId(started.deviceId);
          setUsingFallbackInput(!started.usedChosenDevice);
          setPhase('running');
        },
        (error: unknown) => {
          if (run.current !== current) return;
          setPhase('idle');
          setProblem(error instanceof TunerError ? error.code : 'failed');
        },
      );
    },
    [halt],
  );

  // Follow the instrument, the tuning, the mode, the string and the concert pitch.
  useEffect(() => {
    latestConfig.current = config;
    session.current?.setConfig(config);
  }, [config]);

  // Leaving the tab stops the tracks and closes the audio context.
  useEffect(() => halt, [halt]);

  return { supported: tunerSupported(), phase, problem, frame, activeDeviceId, usingFallbackInput, start, stop };
}
