// Display tools of the score: its size and the full screen view. On a phone
// the full screen view gives the whole screen to the tablature, with its own
// play button, and keeps the played bar on screen.

import type { RefObject } from 'react';
import { useI18n } from '../../i18n';
import { Icon } from '../components/Icon';
import { useAdapt, ZOOM_MAX, ZOOM_MIN } from './store';
import type { Playback } from './usePlayback';

export function ScoreToolbar({
  reading,
  playback,
  playable,
  onOpen,
  onClose,
  openRef,
  closeRef,
}: {
  reading: boolean;
  playback: Playback;
  playable: boolean;
  onOpen: () => void;
  onClose: () => void;
  openRef: RefObject<HTMLButtonElement | null>;
  closeRef: RefObject<HTMLButtonElement | null>;
}) {
  const { t } = useI18n();
  const zoom = useAdapt((s) => s.zoom);
  const scale = useAdapt((s) => s.scale);
  const setZoom = useAdapt((s) => s.setZoom);
  const percent = Math.round(scale * 100);
  const step = (delta: number): void => setZoom(Math.round((zoom ?? scale) * 10) / 10 + delta);

  return (
    <div className="score-tools no-print" role="group" aria-label={t('adapt.view.tools')}>
      {reading ? (
        <>
          <button type="button" className="btn" onClick={onClose} ref={closeRef} data-testid="reading-close">
            <Icon name="close" />
            {t('adapt.reading.close')}
          </button>
          <button type="button" className="btn btn-primary" onClick={playback.toggle} disabled={!playable} data-testid="reading-play">
            <Icon name={playback.playing ? 'pause' : 'play'} />
            {playback.playing ? t('action.pause') : t('action.play')}
          </button>
        </>
      ) : null}
      <div className="row zoom-row">
        <button
          type="button"
          className="btn btn-icon"
          onClick={() => step(-0.1)}
          disabled={(zoom ?? scale) <= ZOOM_MIN + 0.001}
          aria-label={t('adapt.zoom.out')}
          data-testid="zoom-out"
        >
          <Icon name="minus" />
        </button>
        <span className="zoom-value mono" aria-label={t('adapt.zoom.value', { percent })} role="status" data-testid="zoom-value">
          {t('adapt.zoom.percent', { percent })}
        </span>
        <button
          type="button"
          className="btn btn-icon"
          onClick={() => step(0.1)}
          disabled={(zoom ?? scale) >= ZOOM_MAX - 0.001}
          aria-label={t('adapt.zoom.in')}
          data-testid="zoom-in"
        >
          <Icon name="plus" />
        </button>
        {zoom !== null ? (
          <button type="button" className="btn btn-quiet" onClick={() => setZoom(null)} data-testid="zoom-auto">
            {t('adapt.zoom.auto')}
          </button>
        ) : null}
      </div>
      {reading ? null : (
        <button type="button" className="btn" onClick={onOpen} ref={openRef} data-testid="reading-open">
          <Icon name="expand" />
          {t('adapt.reading.open')}
        </button>
      )}
    </div>
  );
}
