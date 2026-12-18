// Play and pause of the shown score. The sound bank is fetched at the first
// playback only (docs/SPEC.md section 9.2). Shared by the player card and by
// the bar of the full screen view.

import type * as alphaTab from '@coderline/alphatab';
import { useEffect, useRef, useState } from 'react';
import { assetUrl, SOUNDFONT_PATH } from './alphatab';

export interface Playback {
  playing: boolean;
  /** The sound bank is being fetched. */
  loading: boolean;
  failed: boolean;
  toggle: () => void;
  stop: () => void;
}

export function usePlayback(api: alphaTab.AlphaTabApi | null): Playback {
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const soundRequested = useRef(false);
  const wantPlay = useRef(false);

  useEffect(() => {
    if (!api) return undefined;
    soundRequested.current = false;
    const offState = api.playerStateChanged.on((e) => setPlaying(e.state === 1));
    const offReady = api.playerReady.on(() => {
      setLoading(false);
      if (wantPlay.current) {
        wantPlay.current = false;
        api.play();
      }
    });
    const offError = api.error.on(() => {
      if (wantPlay.current) {
        wantPlay.current = false;
        setLoading(false);
        setFailed(true);
      }
    });
    return () => {
      offState();
      offReady();
      offError();
      setPlaying(false);
    };
  }, [api]);

  const toggle = (): void => {
    if (!api) return;
    setFailed(false);
    if (playing) {
      api.pause();
      return;
    }
    if (api.isReadyForPlayback) {
      api.play();
      return;
    }
    wantPlay.current = true;
    setLoading(true);
    if (!soundRequested.current) {
      soundRequested.current = true;
      api.loadSoundFontFromUrl(assetUrl(SOUNDFONT_PATH), false);
    }
  };

  return { playing, loading, failed, toggle, stop: () => api?.stop() };
}
