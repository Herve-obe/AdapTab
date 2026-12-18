// Adapt tab (docs/SPEC.md section 4.2): import, choose the track, set the
// level, read the result, export.

import type * as alphaTab from '@coderline/alphatab';
import { useEffect, useRef, useState } from 'react';
import { midiNoteName } from '../../engine/chords';
import type { AdaptLevel } from '../../engine/types';
import { useI18n } from '../../i18n';
import type { MessageKey } from '../../i18n';
import { useProfile } from '../../state/profile';
import { useSession } from '../../state/session';
import { useSettings } from '../../state/settings';
import type { ScoreViewSetting } from '../../state/settings';
import { Banner } from '../components/Banner';
import { Icon } from '../components/Icon';
import { Segmented } from '../components/Segmented';
import { SelectField } from '../components/SelectField';
import { ChordSheetView } from './ChordSheetView';
import { ExportPanel } from './ExportPanel';
import { ImportPanel } from './ImportPanel';
import { PlacementPanel } from './PlacementPanel';
import { PlayerBar } from './PlayerBar';
import { Legend, ReportPanel } from './ReportPanel';
import { ScoreToolbar } from './ScoreToolbar';
import { ScoreView } from './ScoreView';
import { getDocs, useAdapt } from './store';
import type { ScoreLayout, Showing } from './store';
import { usePlayback } from './usePlayback';
import './adapt.css';

const VIEW_CHOICES: ScoreViewSetting[] = ['original', 'changes', 'adapted', 'both'];
const LEVELS: AdaptLevel[] = ['fingeringOnly', 'sameNotes', 'playableFirst'];
const LEVEL_LABEL: Record<AdaptLevel, MessageKey> = {
  fingeringOnly: 'adapt.level.fingeringOnly',
  sameNotes: 'adapt.level.sameNotes',
  playableFirst: 'adapt.level.playableFirst',
};
const LEVEL_HINT: Record<AdaptLevel, MessageKey> = {
  fingeringOnly: 'adapt.level.hint.fingeringOnly',
  sameNotes: 'adapt.level.hint.sameNotes',
  playableFirst: 'adapt.level.hint.playableFirst',
};

function useWide(): boolean {
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)');
    const listener = (): void => setWide(query.matches);
    query.addEventListener('change', listener);
    return () => query.removeEventListener('change', listener);
  }, []);
  return wide;
}

function Workspace() {
  const { t, naming } = useI18n();
  const state = useAdapt();
  const wide = useWide();
  const [api, setApi] = useState<alphaTab.AlphaTabApi | null>(null);
  const playback = usePlayback(api);
  const [reading, setReading] = useState(false);
  const openRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const wasReading = useRef(false);
  const requestTuner = useSession((s) => s.requestTuner);
  const songTuning = useSession((s) => s.songTuning);
  const { source, tracks, result, computing } = state;
  const docs = getDocs();
  // The two versions together need a wide screen: on a narrow one that choice shows the adapted one with its changes.
  const view: ScoreViewSetting = state.view === 'both' && !wide ? 'changes' : state.view;
  const showing: Showing = view === 'both' ? 'both' : view === 'original' ? 'original' : 'adapted';
  const title = source?.title ?? '';
  const rhythmUnknown = source?.rhythmUnknown ?? false;
  const adaptable = tracks.filter((track) => track.adaptable);

  // Full screen view: the rest of the page is put aside, and the back button of the phone closes it.
  const openReading = (): void => {
    window.history.pushState({ adaptabReading: true }, '');
    setReading(true);
  };
  const closeReading = (): void => {
    const entry = window.history.state as { adaptabReading?: boolean } | null;
    if (entry?.adaptabReading) window.history.back();
    else setReading(false);
  };
  useEffect(() => {
    if (!reading) {
      if (wasReading.current) openRef.current?.focus();
      wasReading.current = false;
      return undefined;
    }
    wasReading.current = true;
    document.documentElement.dataset.reading = 'true';
    closeRef.current?.focus();
    const onPop = (): void => setReading(false);
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      const entry = window.history.state as { adaptabReading?: boolean } | null;
      if (entry?.adaptabReading) window.history.back();
      else setReading(false);
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('keydown', onKey);
    return () => {
      delete document.documentElement.dataset.reading;
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('keydown', onKey);
    };
  }, [reading]);

  const trackLabel = (index: number): string => {
    const track = tracks.find((item) => item.index === index);
    if (!track) return '';
    if (!track.hasTablature) return t('adapt.track.noTab', { name: track.name });
    const staff = docs?.original.tracks[index]?.staves[0];
    const tuning = (staff?.tuning ?? [])
      .slice()
      .reverse()
      .map((pitch) => midiNoteName(pitch, naming).replace(/-?\d+$/, ''))
      .join(' ');
    return t('adapt.track.option', { name: track.name, strings: track.stringCount, tuning });
  };

  return (
    <div className="stack workspace">
      <section className="card stack no-print" aria-label={title}>
        <div className="row piece-head">
          <h2 className="grow" data-testid="piece-title">
            {title}
          </h2>
          <button type="button" className="btn btn-quiet" onClick={state.close} data-testid="piece-close">
            <Icon name="close" />
            {t('adapt.file.close')}
          </button>
        </div>
        {adaptable.length > 1 ? (
          <SelectField
            label={t('adapt.track.label')}
            value={String(state.trackIndex)}
            options={adaptable.map((track) => ({ value: String(track.index), label: trackLabel(track.index) }))}
            onChange={(value) => state.setTrack(Number(value))}
          />
        ) : null}
        <Segmented
          legend={t('adapt.level.label')}
          value={state.level}
          options={LEVELS.map((level) => ({ value: level, label: t(LEVEL_LABEL[level]), disabled: level === 'fingeringOnly' && !state.hasTablature }))}
          onChange={state.setLevel}
          hint={state.hasTablature ? t(LEVEL_HINT[state.level]) : `${t(LEVEL_HINT[state.level])} ${t('adapt.level.noTab')}`}
        />
        <div className="row controls-row">
          <Segmented
            legend={t('adapt.layout.label')}
            value={rhythmUnknown ? 'tab' : state.layout}
            options={(['tab', 'score', 'both'] as ScoreLayout[]).map((layout) => ({
              value: layout,
              label: t(`adapt.layout.${layout}` as MessageKey),
              disabled: rhythmUnknown && layout !== 'tab',
            }))}
            onChange={state.setLayout}
          />
        </div>
        <Segmented
          legend={t('adapt.show.label')}
          value={view}
          options={(wide ? VIEW_CHOICES : VIEW_CHOICES.filter((choice) => choice !== 'both')).map((choice) => ({
            value: choice,
            label: t(`adapt.show.${choice}` as MessageKey),
          }))}
          onChange={state.setView}
          hint={t(`adapt.show.hint.${view}` as MessageKey)}
        />
        {rhythmUnknown ? <Banner>{t('adapt.noRhythm')}</Banner> : null}
        {source?.tuningAssumed ? <Banner>{t('adapt.tuningAssumed')}</Banner> : null}
        {source?.fromMidi ? <Banner>{t('adapt.midi.note')}</Banner> : null}
        {songTuning ? (
          <div className="row">
            <button
              type="button"
              className="btn"
              onClick={() => {
                requestTuner(songTuning);
                window.location.hash = '#tuner';
              }}
            >
              <Icon name="tuner" />
              {t('adapt.tune')}
            </button>
          </div>
        ) : null}
      </section>

      {state.status === 'error' && state.error ? (
        <Banner tone="danger" live>
          <p>{t(state.error)}</p>
          <div className="row no-print">
            <button type="button" className="btn" onClick={() => void state.recompute()} data-testid="adapt-retry">
              {t('action.retry')}
            </button>
          </div>
        </Banner>
      ) : null}

      <div className="progress-slot no-print" role="status" aria-live="polite">
        {computing ? (
          <>
            <span>{t('adapt.computing')}</span>
            <progress className="progress" max={1} value={state.progress} aria-label={t('adapt.computing')} />
          </>
        ) : null}
      </div>

      {docs && result ? (
        <>
          <div
            className={`scores${showing === 'both' ? ' scores-both' : ''}${reading ? ' reading' : ''}`}
            data-computing={computing ? 'true' : 'false'}
            data-testid="scores"
            data-showing={showing}
            role={reading ? 'dialog' : undefined}
            aria-modal={reading ? true : undefined}
            aria-label={reading ? t('adapt.reading.label') : undefined}
          >
            <ScoreToolbar reading={reading} playback={playback} playable={api !== null} onOpen={openReading} onClose={closeReading} openRef={openRef} closeRef={closeRef} />
            {showing !== 'original' ? (
              <section className="score-card" aria-labelledby="score-adapted-title">
                <h2 id="score-adapted-title">{t('adapt.score.adapted')}</h2>
                <ScoreView key="adapted" which="adapted" withPlayer follow={reading} label={t('adapt.score.label.adapted', { title })} onApi={setApi} />
              </section>
            ) : null}
            {showing !== 'adapted' ? (
              <section className="score-card" aria-labelledby="score-original-title">
                <h2 id="score-original-title">{t('adapt.score.original')}</h2>
                <ScoreView
                  key="original"
                  which="original"
                  withPlayer={showing === 'original'}
                  follow={reading}
                  label={t('adapt.score.label.original', { title })}
                  onApi={showing === 'original' ? setApi : undefined}
                />
              </section>
            ) : null}
            {state.ribbon ? (
              <p className="muted small ribbon-note no-print" data-testid="ribbon-note">
                {t('adapt.ribbon.note')}
              </p>
            ) : null}
          </div>
          {showing !== 'original' ? <Legend marks={state.marking} /> : null}
          <PlayerBar api={api} playback={playback} />
          <ReportPanel />
          <PlacementPanel />
          <ExportPanel disabled={computing} />
        </>
      ) : null}
    </div>
  );
}

export default function AdaptTab() {
  const { t } = useI18n();
  const status = useAdapt((s) => s.status);
  const error = useAdapt((s) => s.error);
  const source = useAdapt((s) => s.source);
  const sheet = useAdapt((s) => s.sheet);
  const hasScore = useAdapt((s) => s.hasScore);
  const mode = useAdapt((s) => s.mode);
  const setMode = useAdapt((s) => s.setMode);
  const close = useAdapt((s) => s.close);
  const recompute = useAdapt((s) => s.recompute);
  const refreshColours = useAdapt((s) => s.refreshColours);
  const profile = useProfile((s) => s.profile);
  const theme = useSettings((s) => s.theme);
  const first = useRef(true);

  // A change of profile or of theme reaches the piece that is already open.
  useEffect(() => {
    if (first.current) return;
    void recompute();
  }, [profile, recompute]);
  useEffect(() => {
    if (first.current) return undefined;
    const id = window.setTimeout(refreshColours, 0);
    return () => window.clearTimeout(id);
  }, [theme, refreshColours]);
  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    query.addEventListener('change', refreshColours);
    first.current = false;
    return () => query.removeEventListener('change', refreshColours);
  }, [refreshColours]);

  const showSheet = sheet !== null && (!hasScore || mode === 'sheet');
  return (
    <div className="page adapt">
      <header className="page-head no-print">
        <h1>{t('adapt.title')}</h1>
        <p className="muted">{t('adapt.intro')}</p>
      </header>
      {status === 'loading' ? (
        <p className="loading" role="status">
          {t('adapt.loading')}
        </p>
      ) : null}
      {status === 'error' && !hasScore && error ? (
        <Banner tone="danger" live>
          <p data-testid="adapt-error">{t(error)}</p>
          {source ? (
            <div className="row">
              <button type="button" className="btn" onClick={close}>
                {t('adapt.error.other')}
              </button>
            </div>
          ) : null}
        </Banner>
      ) : null}
      {status === 'empty' || (status === 'error' && !source) ? <ImportPanel /> : null}
      {status !== 'empty' && status !== 'loading' && source && sheet && hasScore ? (
        <div className="no-print">
          <Segmented
            legend={t('adapt.mode.label')}
            value={mode}
            options={[
              { value: 'score', label: t('adapt.mode.score') },
              { value: 'sheet', label: t('adapt.mode.sheet') },
            ]}
            onChange={setMode}
          />
        </div>
      ) : null}
      {source && showSheet && sheet && status !== 'loading' ? (
        <>
          {!hasScore ? (
            <div className="row no-print">
              <h2 className="grow">{source.title}</h2>
              <button type="button" className="btn btn-quiet" onClick={close} data-testid="piece-close">
                <Icon name="close" />
                {t('adapt.file.close')}
              </button>
            </div>
          ) : null}
          <ChordSheetView sheet={sheet} name={source.name} />
        </>
      ) : null}
      {source && hasScore && !showSheet ? <Workspace /> : null}
    </div>
  );
}
