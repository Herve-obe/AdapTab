// Chords tab: the adapted chord dictionary (docs/SPEC.md sections 4.4 and 8).
// Positions are computed in the engine worker for the hand profile; this
// screen only chooses the chord and shows the answer.

import { useCallback, useId, useMemo, useState } from 'react';
import type { ChordSpec } from '../../engine/chords';
import {
  INSTRUMENT_IDS,
  defaultPreset,
  instrumentKind,
  makeInstrument,
  presetsFor,
  type InstrumentId,
} from '../../engine/instruments';
import { pluck } from '../../audio/pluck';
import { useI18n, type MessageKey } from '../../i18n';
import { useProfile } from '../../state/profile';
import { useSettings } from '../../state/settings';
import { Banner } from '../components/Banner';
import { Segmented } from '../components/Segmented';
import { SelectField } from '../components/SelectField';
import { Switch } from '../components/Switch';
import { BassView } from './BassView';
import { ChordChangeView } from './ChordChangeView';
import { ChordPicker } from './ChordPicker';
import { FavouritesList } from './FavouritesList';
import { displayChordName, rootOptionLabel } from './notation';
import { GuitarResults } from './GuitarResults';
import { favouriteKey, useChords, type LabelMode } from './store';
import { useChordChange, type ChangeRequest } from './useChordChange';
import { useChordResults, useLingering, type ChordRequest } from './useChordResults';
import './chords.css';

const PITCH_CLASSES = Array.from({ length: 12 }, (_, pc) => pc);

export default function ChordsTab() {
  const { t, naming } = useI18n();
  const profile = useProfile((s) => s.profile);
  const defaultInstrument = useProfile((s) => s.defaultInstrument);
  const a4 = useSettings((s) => s.a4);
  const state = useChords();
  const titleId = useId();
  const [audioFailed, setAudioFailed] = useState(false);

  const instrumentId: InstrumentId = state.instrument ?? defaultInstrument;
  const kind = instrumentKind(instrumentId);
  const presets = presetsFor(instrumentId);
  const preset = presets.find((p) => p.id === state.tuning) ?? defaultPreset(instrumentId);
  const major = t('chords.type.major');

  const { root, type, bass, inversions } = state;
  const request = useMemo<ChordRequest>(() => {
    // An imposed bass and inversions are options of the guitar positions (8.2).
    const spec: ChordSpec = kind === 'guitar' && bass !== null && bass !== root ? { root, type, bass } : { root, type };
    return {
      spec,
      instrument: makeInstrument(kind, preset.tuning),
      tuningId: preset.id,
      profile,
      inversions: kind === 'guitar' && inversions,
    };
  }, [root, type, bass, inversions, kind, preset, profile]);

  const { outcome, busy, retry } = useChordResults(request);
  const slow = useLingering(busy, 180);

  // Change to a second chord (8.4, priority 2): asked for on demand, guitar only.
  const { changeOn, secondRoot, secondType } = state;
  const changeRequest = useMemo<ChangeRequest | null>(() => {
    if (!changeOn || request.instrument.kind !== 'guitar') return null;
    return {
      first: request.spec,
      second: { root: secondRoot, type: secondType },
      instrument: request.instrument,
      profile: request.profile,
    };
  }, [changeOn, secondRoot, secondType, request]);
  const change = useChordChange(changeRequest);

  const listen = useCallback(
    (pitches: number[], melody = false) => {
      const played = pluck(pitches, melody ? { a4, strumMs: 280 } : { a4 });
      setAudioFailed(!played);
    },
    [a4],
  );

  const favouriteKeys = useMemo(() => new Set(state.favourites.map(favouriteKey)), [state.favourites]);
  // Everything below the selectors is drawn from the last answer, so that the
  // title, the diagrams and their texts always describe the same chord.
  const shown = outcome?.request ?? request;
  const chord = displayChordName(shown.spec, naming, major);

  let status = '';
  if (outcome === null || (busy && slow)) status = t('chords.loading');
  else if (outcome.kind === 'guitar' && outcome.data.positions.length > 0) {
    const n = outcome.data.positions.length;
    status = n === 1 ? t('chords.count.one') : t('chords.count.many', { n });
  }

  return (
    <div className="page chords">
      <header className="page-head">
        <h1>{t('chords.title')}</h1>
        <p className="page-intro">{t('chords.intro')}</p>
      </header>

      <FavouritesList favourites={state.favourites} onShow={state.showFavourite} onRemove={state.removeFavourite} />

      <section className="card chords-controls" aria-label={t('chords.controls')}>
        <div className="chords-fields">
          <ChordPicker
            root={root}
            type={type}
            onRoot={(value) => state.set({ root: value })}
            onType={(value) => state.set({ type: value })}
            rootTestId="chord-root"
            typeTestId="chord-type"
          />
          <SelectField
            label={t('chords.instrument')}
            value={instrumentId}
            options={INSTRUMENT_IDS.map((id) => ({ value: id, label: t(`instrument.${id}`) }))}
            onChange={(value) => {
              const id = INSTRUMENT_IDS.find((x) => x === value);
              if (id) state.setInstrument(id);
            }}
          />
          <SelectField
            label={t('chords.tuning')}
            value={preset.id}
            options={presets.map((p) => ({ value: p.id, label: t(`tuning.${p.id}` as MessageKey) }))}
            onChange={(value) => state.setTuning(value)}
          />
          {kind === 'guitar' ? (
            <SelectField
              label={t('chords.bassNote')}
              value={bass === null ? '' : String(bass)}
              options={[
                { value: '', label: t('chords.bassNote.none') },
                ...PITCH_CLASSES.map((pc) => ({ value: String(pc), label: rootOptionLabel(pc, naming) })),
              ]}
              onChange={(value) => state.set({ bass: value === '' ? null : Number(value) })}
            />
          ) : null}
        </div>
        {kind === 'guitar' ? (
          <div className="chords-options">
            <Segmented<LabelMode>
              legend={t('chords.labels')}
              options={[
                { value: 'notes', label: t('chords.labels.notes') },
                { value: 'degrees', label: t('chords.labels.degrees') },
              ]}
              value={state.labels}
              onChange={(labels) => state.set({ labels })}
            />
            <Switch
              label={t('chords.inversions')}
              hint={t('chords.inversions.hint')}
              checked={inversions}
              onChange={(value) => state.set({ inversions: value })}
            />
          </div>
        ) : null}
        {kind === 'guitar' ? (
          <div className="chords-second">
            <Switch
              label={t('chords.change.switch')}
              hint={t('chords.change.switch.hint')}
              checked={changeOn}
              onChange={(value) => state.set({ changeOn: value })}
            />
            {changeOn ? (
              <fieldset className="chords-second-fields">
                <legend>{t('chords.change.second')}</legend>
                <div className="chords-fields">
                  <ChordPicker
                    root={secondRoot}
                    type={secondType}
                    onRoot={(value) => state.set({ secondRoot: value })}
                    onType={(value) => state.set({ secondType: value })}
                    rootTestId="chord-second-root"
                    typeTestId="chord-second-type"
                  />
                </div>
              </fieldset>
            ) : null}
          </div>
        ) : null}
      </section>

      {changeRequest ? (
        <ChordChangeView request={changeRequest} results={change} labelMode={state.labels} onListen={listen} />
      ) : null}

      <section className="chords-results" aria-labelledby={titleId}>
        <div className="chords-results-head">
          <h2 id={titleId} data-testid="chord-name">
            {chord}
          </h2>
          <p className="chords-status" role="status">
            {status}
          </p>
        </div>

        {audioFailed ? (
          <Banner tone="warning" live>
            {t('chords.audio.unavailable')}
          </Banner>
        ) : null}

        {outcome === null ? null : (
          <div className={busy ? 'chords-answer is-stale' : 'chords-answer'} aria-busy={busy} inert={busy}>
            {outcome.kind === 'error' ? (
              <Banner tone="danger" live>
                <div className="stack">
                  <p>{t('chords.error')}</p>
                  <div>
                    <button type="button" className="btn" onClick={retry}>
                      {t('action.retry')}
                    </button>
                  </div>
                </div>
              </Banner>
            ) : null}

            {outcome.kind === 'bass' ? (
              <BassView
                data={outcome.data}
                spec={shown.spec}
                chord={chord}
                strings={shown.instrument.tuning.length}
                frettingHand={shown.profile.frettingHand}
                onListen={listen}
              />
            ) : null}

            {outcome.kind === 'guitar' ? (
              <GuitarResults
                data={outcome.data}
                request={shown}
                chord={chord}
                labelMode={state.labels}
                current={!busy}
                favouriteKeys={favouriteKeys}
                onToggleFavourite={state.toggleFavourite}
                onListen={listen}
              />
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}
