// Tuner tab (docs/SPEC.md sections 4.3 and 7): input and its channel, instrument
// and tuning (provided, of the piece or custom), three modes, dial in cents, level
// meter, adjustable concert pitch.

import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { prefersFlats } from '../../audio/custom-tuning';
import { listAudioInputs, type AudioInput } from '../../audio/devices';
import { pluck } from '../../audio/pluck';
import { midiToFrequency, type TunerConfig, type TunerMode, type TuningState } from '../../audio/tuner-core';
import { pitchClassName } from '../../engine/chords';
import { defaultPreset, INSTRUMENT_IDS, presetsFor, type InstrumentId } from '../../engine/instruments';
import { useI18n, type MessageKey } from '../../i18n';
import { useProfile } from '../../state/profile';
import { useSession } from '../../state/session';
import { A4_MAX, A4_MIN, useSettings } from '../../state/settings';
import { Banner } from '../components/Banner';
import { Gauge } from '../components/Gauge';
import { Icon, type IconName } from '../components/Icon';
import { LevelMeter, levelZone, type LevelZone } from '../components/LevelMeter';
import { Segmented } from '../components/Segmented';
import { SelectField } from '../components/SelectField';
import { CustomTuningEditor } from './CustomTuningEditor';
import {
  CUSTOM_TUNING_ID,
  initialSelection,
  rememberSelection,
  resolveTuning,
  USER_TUNING_ID,
  withInstrument,
  withSongTuning,
  withTuning,
  type TunerSelection,
} from './selection';
import { useTuner, type TunerProblem } from './useTuner';
import './tuner.css';

const DEFAULT_A4 = 440;
/** A state is announced once it has lasted this long, so that a flicker stays silent. */
const ANNOUNCE_DELAY_MS = 600;
/** Pseudo devices of some browsers that repeat the default input. */
const ALIAS_INPUTS = ['default', 'communications'];

const STATE_TEXT: Record<TuningState, MessageKey> = {
  low: 'tuner.state.low',
  'in-tune': 'tuner.state.inTune',
  high: 'tuner.state.high',
};
const STATE_ADVICE: Record<TuningState, MessageKey> = {
  low: 'tuner.advice.low',
  'in-tune': 'tuner.advice.inTune',
  high: 'tuner.advice.high',
};
/** The arrow shows which way to turn the pitch: up when the string is too low. */
const STATE_ICON: Record<TuningState, IconName> = { low: 'arrow-up', 'in-tune': 'check', high: 'arrow-down' };

const LEVEL_TEXT: Record<LevelZone, MessageKey> = {
  off: 'tuner.level.off',
  none: 'tuner.level.none',
  low: 'tuner.level.low',
  good: 'tuner.level.good',
  high: 'tuner.level.high',
  clip: 'tuner.level.clip',
};

const PROBLEM_TEXT: Record<TunerProblem, MessageKey> = {
  unsupported: 'tuner.error.unsupported',
  denied: 'tuner.error.denied',
  'no-device': 'tuner.error.noDevice',
  failed: 'tuner.error.failed',
  ended: 'tuner.error.ended',
};

const MODE_HINT: Record<TunerMode, MessageKey> = {
  auto: 'tuner.mode.auto.hint',
  string: 'tuner.mode.string.hint',
  chromatic: 'tuner.mode.chromatic.hint',
};

/** Follows a text once it has stopped changing for a while. */
function useSettled(value: string, delayMs: number): string {
  const [settled, setSettled] = useState('');
  useEffect(() => {
    const id = window.setTimeout(() => setSettled(value), delayMs);
    return () => window.clearTimeout(id);
  }, [value, delayMs]);
  return settled;
}

/** Audio inputs of the device; `refreshKey` changes when the list may have changed. */
function useAudioInputs(refreshKey: string): AudioInput[] {
  const [inputs, setInputs] = useState<AudioInput[]>([]);
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      void listAudioInputs().then((list) => {
        if (alive) setInputs(list.filter((input) => !ALIAS_INPUTS.includes(input.id)));
      });
    };
    refresh();
    const devices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    devices?.addEventListener?.('devicechange', refresh);
    return () => {
      alive = false;
      devices?.removeEventListener?.('devicechange', refresh);
    };
  }, [refreshKey]);
  return inputs;
}

export default function TunerTab() {
  const { t, naming, n } = useI18n();
  const defaultInstrument = useProfile((s) => s.defaultInstrument);
  const a4 = useSettings((s) => s.a4);
  const audioInputId = useSettings((s) => s.audioInputId);
  const audioInputChannel = useSettings((s) => s.audioInputChannel);
  const customTunings = useSettings((s) => s.customTunings);
  const updateSettings = useSettings((s) => s.update);
  const songTuning = useSession((s) => s.songTuning);
  const requestTuner = useSession((s) => s.requestTuner);

  const [selection, setSelection] = useState<TunerSelection>(() => {
    const base = initialSelection(defaultInstrument);
    // The Adapt tab may have asked to open the tuner on the tuning of its piece.
    const request = useSession.getState().tunerRequest;
    return request ? withSongTuning(base, request.kind, request.tuning) : base;
  });
  useEffect(() => {
    if (useSession.getState().tunerRequest) requestTuner(null);
  }, [requestTuner]);
  useEffect(() => rememberSelection(selection), [selection]);

  // The custom tuning of the user lives with the settings, one per instrument.
  const standardTuning = defaultPreset(selection.instrument).tuning;
  const userTuning = customTunings[selection.instrument] ?? null;
  const editingCustom = selection.tuningId === USER_TUNING_ID;
  const { kind, tuning } = useMemo(() => resolveTuning(selection, userTuning), [selection, userTuning]);
  const stringIndex = Math.min(selection.stringIndex, tuning.length - 1);
  const config = useMemo<TunerConfig>(
    () => ({ kind, tuning, mode: selection.mode, stringIndex, a4 }),
    [kind, tuning, selection.mode, stringIndex, a4],
  );

  const tuner = useTuner(config);
  const { phase, frame, problem } = tuner;
  const running = phase === 'running';
  const pitch = frame?.pitch ?? null;
  const inputs = useAudioInputs(`${phase}:${tuner.activeDeviceId ?? ''}`);

  const preferFlats =
    selection.tuningId === 'guitar-half-down' || (editingCustom && prefersFlats(tuning, standardTuning));
  const noteName = useCallback((midi: number) => pitchClassName(midi, naming, preferFlats), [naming, preferFlats]);
  const stringNumber = (index: number) => index + 1;

  // Last note aimed at, for the reference note when nothing sounds. It is
  // forgotten when the tuning changes.
  const tuningKey = `${kind}:${tuning.join(',')}`;
  const [lastTarget, setLastTarget] = useState<{ key: string; midi: number } | null>(null);
  if (pitch && (lastTarget?.key !== tuningKey || lastTarget.midi !== pitch.midi)) {
    setLastTarget({ key: tuningKey, midi: pitch.midi });
  }
  const referenceMidi =
    selection.mode === 'string'
      ? tuning[stringIndex]
      : (pitch?.midi ?? (lastTarget?.key === tuningKey ? lastTarget.midi : tuning[tuning.length - 1]));
  const [outputMissing, setOutputMissing] = useState(false);
  const playReference = () => setOutputMissing(!pluck([referenceMidi], { a4, seconds: 3 }));

  // ---------- Texts of the display ----------

  const idleTarget = selection.mode === 'string' ? tuning[stringIndex] : null;
  const shownMidi = pitch?.midi ?? idleTarget;
  const shownString = pitch ? pitch.stringIndex : selection.mode === 'string' ? stringIndex : null;
  // Signed cents with one decimal, for example +1,2 or -0.4.
  const roundedCents = pitch ? Math.round(pitch.cents * 10) / 10 : 0;
  const centsText = pitch ? `${roundedCents < 0 ? '-' : '+'}${n(Math.abs(roundedCents), 1)}` : null;
  const stateText = pitch ? t(STATE_TEXT[pitch.state]) : null;

  let targetText = '';
  if (shownMidi !== null) {
    const hz = n(midiToFrequency(shownMidi, a4), 1);
    targetText =
      shownString !== null
        ? t('tuner.target.string', { n: stringNumber(shownString), hz })
        : t('tuner.target', { hz });
  }

  let status: { text: string; warning: boolean };
  if (phase === 'idle') status = { text: t('tuner.status.idle'), warning: false };
  else if (phase === 'starting' || !frame) status = { text: t('tuner.status.starting'), warning: false };
  else if (frame.input === 'clipping') status = { text: t('tuner.status.clipping'), warning: true };
  else if (pitch) status = { text: t(STATE_ADVICE[pitch.state]), warning: false };
  else if (frame.input === 'weak') status = { text: t('tuner.status.weak'), warning: true };
  else if (frame.input === 'none') status = { text: t('tuner.status.none'), warning: false };
  else status = { text: t('tuner.status.listening'), warning: false };

  const gaugeLabel =
    pitch && centsText && stateText
      ? t('tuner.gauge.value', { note: noteName(pitch.midi), cents: centsText, state: stateText })
      : t('tuner.gauge.empty');

  // One announcement per change of note or of state, never one per measure.
  let announcement = '';
  if (pitch && stateText) announcement = t('tuner.announce', { note: noteName(pitch.midi), state: stateText });
  else if (running && frame && (frame.input === 'weak' || frame.input === 'clipping')) announcement = status.text;
  const announced = useSettled(announcement, ANNOUNCE_DELAY_MS);

  const level = running && frame ? frame.levelDb : null;
  const zone = levelZone(level, frame?.input === 'clipping');
  const levelText =
    level !== null && Number.isFinite(level) && zone !== 'none'
      ? `${t('tuner.level.value', { value: `${level < -0.5 ? '−' : ''}${n(Math.abs(Math.round(level)))}` })} · ${t(LEVEL_TEXT[zone])}`
      : t(LEVEL_TEXT[zone]);

  // ---------- Actions ----------

  const toggle = () => {
    if (phase === 'idle') tuner.start(audioInputId, audioInputChannel);
    else tuner.stop();
  };

  const chooseInput = (value: string) => {
    const id = value === '' ? null : value;
    // A channel belongs to its input: another input starts on the default behaviour.
    updateSettings({ audioInputId: id, audioInputChannel: null });
    // Choosing an input is a user action: the tuner can restart on it at once.
    if (phase !== 'idle') tuner.start(id, null);
  };

  const chooseChannel = (value: string) => {
    const channel = value === '' ? null : Number(value);
    updateSettings({ audioInputChannel: channel });
    if (phase !== 'idle') tuner.start(audioInputId, channel);
  };

  /** Keeps the custom tuning of the current instrument; null goes back to the standard tuning. */
  const setUserTuning = (next: number[] | null) => {
    const tunings = { ...customTunings };
    if (next === null) delete tunings[selection.instrument];
    else tunings[selection.instrument] = next;
    updateSettings({ customTunings: tunings });
  };

  const setA4 = (value: number) => updateSettings({ a4: Math.min(A4_MAX, Math.max(A4_MIN, Math.round(value))) });

  const instrumentOptions = INSTRUMENT_IDS.map((id) => ({ value: id, label: t(`instrument.${id}`) }));
  const tuningOptions = presetsFor(selection.instrument).map((p) => ({
    value: p.id,
    label: t(`tuning.${p.id}` as MessageKey),
  }));
  if (selection.custom && selection.custom.instrument === selection.instrument) {
    tuningOptions.push({ value: CUSTOM_TUNING_ID, label: t('tuning.custom') });
  }
  tuningOptions.push({ value: USER_TUNING_ID, label: t('tuner.custom.option') });
  const inputOptions = [
    { value: '', label: t('tuner.input.default') },
    ...inputs.map((input, i) => ({ value: input.id, label: input.label || t('tuner.input.unnamed', { n: i + 1 }) })),
  ];
  const inputValue = audioInputId && inputs.some((input) => input.id === audioInputId) ? audioInputId : '';

  // The channel choice only exists for an open input with several channels.
  const channelCount = phase === 'idle' ? 1 : tuner.channelCount;
  const channelOptions = [
    { value: '', label: t('tuner.channel.default') },
    ...Array.from({ length: channelCount }, (_, i) => ({ value: String(i), label: t('tuner.channel.n', { n: i + 1 }) })),
  ];
  // While running the list shows the channel really analysed.
  const shownChannel = running ? tuner.activeChannel : audioInputChannel;
  const channelValue = shownChannel !== null && shownChannel < channelCount ? String(shownChannel) : '';
  const channelMissing = running && audioInputChannel !== null && tuner.activeChannel === null;

  const a4Id = useId();
  const displayId = useId();
  const settingsId = useId();

  // Strings are stored highest first; the row goes from the lowest to the highest.
  const stringOrder = tuning.map((_, i) => i).reverse();

  return (
    <div className="page tuner">
      <header className="page-head">
        <h1>{t('tuner.title')}</h1>
        <p className="page-intro">{t('tuner.intro')}</p>
      </header>

      {!tuner.supported ? <Banner tone="warning">{t('tuner.error.unsupported')}</Banner> : null}
      {tuner.supported && problem ? (
        <Banner tone={problem === 'denied' ? 'danger' : 'warning'} live>
          {problem === 'denied' ? <strong className="tuner-banner-title">{t('tuner.error.denied.title')} </strong> : null}
          {t(PROBLEM_TEXT[problem])}
        </Banner>
      ) : null}
      {running && tuner.usingFallbackInput ? <Banner tone="info">{t('tuner.input.fallback')}</Banner> : null}

      <div className="tuner-layout">
        <section className="card tuner-display" aria-labelledby={displayId}>
          <h2 id={displayId} className="visually-hidden">
            {t('tuner.display')}
          </h2>

          <button
            type="button"
            className="btn btn-primary tuner-start"
            data-testid="tuner-start"
            onClick={toggle}
            disabled={!tuner.supported}
            aria-busy={phase === 'starting' || undefined}
          >
            <Icon name={phase === 'idle' ? 'mic' : 'stop'} />
            {phase === 'idle' ? t('tuner.start') : t('tuner.stop')}
          </button>

          <div className={`tuner-readout${pitch ? '' : ' tuner-readout-idle'}${frame?.held ? ' tuner-readout-held' : ''}`}>
            <p className="tuner-note" data-testid="tuner-note">
              {shownMidi !== null ? (
                noteName(shownMidi)
              ) : (
                <>
                  <span aria-hidden="true">–</span>
                  <span className="visually-hidden">{t('tuner.note.none')}</span>
                </>
              )}
            </p>
            <p className="tuner-target">{targetText || ' '}</p>
          </div>

          <Gauge cents={pitch ? pitch.cents : null} state={pitch ? pitch.state : null} label={gaugeLabel} held={frame?.held} />

          <div className={`tuner-values${pitch ? ` tuner-values-${pitch.state}` : ' tuner-values-idle'}`}>
            <p className="tuner-state-line">
              {pitch ? <Icon name={STATE_ICON[pitch.state]} /> : null}
              <span className="tuner-state" data-testid="tuner-state">
                {stateText ?? '–'}
              </span>
            </p>
            <p className="tuner-numbers">
              <span className="tuner-cents" data-testid="tuner-cents">
                {t('tuner.cents', { value: centsText ?? '–' })}
              </span>
              <span className="tuner-hertz">{t('tuner.hertz', { value: pitch ? n(pitch.measured, 1) : '–' })}</span>
            </p>
          </div>

          <p className={`tuner-status${status.warning ? ' tuner-status-warning' : ''}`}>
            {status.warning ? <Icon name="alert" /> : null}
            <span>{status.text}</span>
          </p>
          <p className="visually-hidden" role="status" aria-live="polite">
            {announced}
          </p>

          <div className="tuner-strings-block">
            <div
              className={`tuner-strings${tuning.length > 6 ? ' tuner-strings-wide' : ''}`}
              role="group"
              aria-label={t('tuner.strings')}
            >
              {stringOrder.map((index) => {
                const chosen = selection.mode === 'string' && index === stringIndex;
                const heard = pitch !== null && pitch.stringIndex === index;
                return (
                  <button
                    key={index}
                    type="button"
                    className={`btn tuner-string${heard ? ' tuner-string-heard' : ''}`}
                    aria-pressed={chosen}
                    onClick={() => setSelection((s) => ({ ...s, mode: 'string', stringIndex: index }))}
                  >
                    <span className="tuner-string-note" aria-hidden="true">
                      {noteName(tuning[index])}
                    </span>
                    <span className="tuner-string-number" aria-hidden="true">
                      {stringNumber(index)}
                    </span>
                    <span className="visually-hidden">
                      {t('tuner.string.label', { n: stringNumber(index), note: noteName(tuning[index]) })}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="field-hint">{t('tuner.strings.hint')}</p>
          </div>

          <LevelMeter
            peakDb={level}
            clipping={frame?.input === 'clipping'}
            label={t('tuner.level')}
            valueText={levelText}
            zoneLabel={t('tuner.level.zone')}
          />

          <button type="button" className="btn tuner-reference" onClick={playReference}>
            <Icon name="volume" />
            {t('tuner.reference', { note: noteName(referenceMidi) })}
          </button>
          {outputMissing ? (
            <p className="tuner-status tuner-status-warning" role="status">
              <Icon name="alert" />
              <span>{t('tuner.reference.unavailable')}</span>
            </p>
          ) : null}
        </section>

        <div className="tuner-side">
          <section className="card" aria-labelledby={settingsId}>
            <h2 id={settingsId}>{t('tuner.settings')}</h2>

            <SelectField
              label={t('tuner.instrument')}
              value={selection.instrument}
              options={instrumentOptions}
              onChange={(value) => setSelection((s) => withInstrument(s, value as InstrumentId))}
            />
            <SelectField
              label={t('tuner.tuning')}
              value={selection.tuningId}
              options={tuningOptions}
              onChange={(value) => setSelection((s) => withTuning(s, value))}
            />
            {editingCustom ? (
              <CustomTuningEditor
                standard={standardTuning}
                tuning={tuning}
                onChange={setUserTuning}
                onReset={() => setUserTuning(null)}
              />
            ) : null}
            {songTuning ? (
              <div className="stack tuner-song">
                <button
                  type="button"
                  className="btn"
                  onClick={() => setSelection((s) => withSongTuning(s, songTuning.kind, songTuning.tuning))}
                >
                  {t('tuner.song')}
                </button>
                {songTuning.title ? <p className="field-hint">{songTuning.title}</p> : null}
              </div>
            ) : null}

            <Segmented<TunerMode>
              legend={t('tuner.mode')}
              value={selection.mode}
              options={[
                { value: 'auto', label: t('tuner.mode.auto') },
                { value: 'string', label: t('tuner.mode.string') },
                { value: 'chromatic', label: t('tuner.mode.chromatic') },
              ]}
              onChange={(mode) => setSelection((s) => ({ ...s, mode }))}
              hint={t(MODE_HINT[selection.mode])}
            />

            <div className="field">
              <div className="tuner-a4-head">
                <label htmlFor={a4Id}>{t('tuner.a4')}</label>
                <output htmlFor={a4Id} className="tuner-a4-value">
                  {t('tuner.a4.value', { value: n(a4) })}
                </output>
              </div>
              <div className="tuner-a4">
                <button
                  type="button"
                  className="btn btn-icon"
                  aria-label={t('tuner.a4.lower')}
                  disabled={a4 <= A4_MIN}
                  onClick={() => setA4(a4 - 1)}
                >
                  <Icon name="minus" />
                </button>
                <input
                  id={a4Id}
                  className="tuner-a4-range"
                  type="range"
                  min={A4_MIN}
                  max={A4_MAX}
                  step={1}
                  value={a4}
                  aria-valuetext={t('tuner.a4.value', { value: n(a4) })}
                  onChange={(e) => setA4(Number(e.target.value))}
                />
                <button
                  type="button"
                  className="btn btn-icon"
                  aria-label={t('tuner.a4.raise')}
                  disabled={a4 >= A4_MAX}
                  onClick={() => setA4(a4 + 1)}
                >
                  <Icon name="plus" />
                </button>
              </div>
              {a4 !== DEFAULT_A4 ? (
                <div>
                  <button type="button" className="btn btn-quiet tuner-a4-reset" onClick={() => setA4(DEFAULT_A4)}>
                    {t('tuner.a4.reset')}
                  </button>
                </div>
              ) : null}
            </div>

            <SelectField
              label={t('tuner.input')}
              value={inputValue}
              options={inputOptions}
              onChange={chooseInput}
              hint={inputs.length === 0 ? t('tuner.input.hint') : undefined}
            />
            {channelCount > 1 ? (
              <SelectField
                label={t('tuner.channel')}
                value={channelValue}
                options={channelOptions}
                onChange={chooseChannel}
                hint={t(channelMissing ? 'tuner.channel.unavailable' : 'tuner.channel.hint')}
              />
            ) : null}
          </section>

          <details className="card tuner-help">
            <summary>
              <span>{t('tuner.help.title')}</span>
              <Icon name="chevron-down" />
            </summary>
            <div className="stack tuner-help-body">
              <p>{t('tuner.help.peaks')}</p>
              <p>{t('tuner.help.clip')}</p>
              <p>{t('tuner.help.line')}</p>
              <p>{t('tuner.help.instrument')}</p>
              <p>{t('tuner.help.phone')}</p>
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}
