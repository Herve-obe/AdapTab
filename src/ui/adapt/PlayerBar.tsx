// Playback: play and pause, tempo from 25 to 150 %, loop over a range of bars
// (4.2, point 4). The sound bank is fetched at the first playback only.

import type * as alphaTab from '@coderline/alphatab';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n';
import { Banner } from '../components/Banner';
import { Icon } from '../components/Icon';
import { Switch } from '../components/Switch';
import { assetUrl, SOUNDFONT_PATH } from './alphatab';
import { getDocs, useAdapt } from './store';

export function PlayerBar({ api }: { api: alphaTab.AlphaTabApi | null }) {
  const { t } = useI18n();
  const revision = useAdapt((s) => s.revision);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tempo, setTempo] = useState(100);
  const [loop, setLoop] = useState(false);
  const barCount = getDocs()?.original.masterBars.length ?? 1;
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(barCount);
  const soundRequested = useRef(false);
  const wantPlay = useRef(false);

  useEffect(() => {
    setFrom(1);
    setTo(getDocs()?.original.masterBars.length ?? 1);
    setLoop(false);
  }, [revision]);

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

  useEffect(() => {
    if (api) api.playbackSpeed = tempo / 100;
  }, [api, tempo]);

  // Loop range, in bars.
  useEffect(() => {
    const docs = getDocs();
    if (!api || !docs) return;
    api.isLooping = loop;
    const bars = docs.adapted?.masterBars ?? docs.original.masterBars;
    if (!loop || bars.length === 0) {
      api.playbackRange = null;
      return;
    }
    const first = bars[Math.min(bars.length, Math.max(1, Math.min(from, to))) - 1];
    const last = bars[Math.min(bars.length, Math.max(1, Math.max(from, to))) - 1];
    api.playbackRange = { startTick: first.start, endTick: last.start + last.calculateDuration() };
  }, [api, loop, from, to, revision]);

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

  return (
    <section className="card stack player no-print" aria-labelledby="player-title">
      <h2 id="player-title">{t('adapt.player.title')}</h2>
      <div className="row player-row">
        <button type="button" className="btn btn-primary" onClick={toggle} disabled={!api} data-testid="player-toggle">
          <Icon name={playing ? 'pause' : 'play'} />
          {playing ? t('action.pause') : t('action.play')}
        </button>
        <button type="button" className="btn" onClick={() => api?.stop()} disabled={!api}>
          <Icon name="stop" />
          {t('action.stop')}
        </button>
        <span role="status" className="muted small">
          {loading ? t('adapt.player.loading') : ''}
        </span>
      </div>
      {failed ? <Banner tone="warning">{t('adapt.player.error')}</Banner> : null}
      <div className="field">
        <label className="field-label" htmlFor="player-tempo">
          {t('adapt.player.tempo')} <span className="mono">{t('adapt.player.percent', { percent: tempo })}</span>
        </label>
        <div className="row tempo-row">
          <button type="button" className="btn btn-icon" onClick={() => setTempo((v) => Math.max(25, v - 5))} aria-label={`${t('adapt.player.tempo')} −5`}>
            <Icon name="minus" />
          </button>
          <input
            id="player-tempo"
            className="grow"
            type="range"
            min={25}
            max={150}
            step={5}
            value={tempo}
            onChange={(e) => setTempo(Number(e.target.value))}
          />
          <button type="button" className="btn btn-icon" onClick={() => setTempo((v) => Math.min(150, v + 5))} aria-label={`${t('adapt.player.tempo')} +5`}>
            <Icon name="plus" />
          </button>
        </div>
      </div>
      <Switch label={t('adapt.player.loop')} checked={loop} onChange={setLoop} />
      {loop ? (
        <div className="row loop-row">
          <div className="field">
            <label className="field-label" htmlFor="loop-from">
              {t('adapt.player.from')}
            </label>
            <input id="loop-from" className="input mono" type="number" inputMode="numeric" min={1} max={barCount} value={from} onChange={(e) => setFrom(Number(e.target.value) || 1)} />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="loop-to">
              {t('adapt.player.to')}
            </label>
            <input id="loop-to" className="input mono" type="number" inputMode="numeric" min={1} max={barCount} value={to} onChange={(e) => setTo(Number(e.target.value) || 1)} />
          </div>
        </div>
      ) : null}
    </section>
  );
}
