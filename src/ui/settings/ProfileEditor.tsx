// Controls of the hand profile (docs/SPEC.md section 4.1), shared by the first
// launch assistant and by the Settings tab. Every change is saved at once by the store.

import { useId } from 'react';
import type { InstrumentId } from '../../engine/instruments';
import type { HandProfile } from '../../engine/types';
import { useI18n } from '../../i18n';
import { useProfile } from '../../state/profile';
import { useSettings, type NoteNamesSetting } from '../../state/settings';
import { HandPicker } from '../components/HandPicker';
import { Segmented } from '../components/Segmented';
import { Switch } from '../components/Switch';
import './settings.css';

/** Instruments offered as a default (section 4.1). */
const DEFAULT_INSTRUMENTS: InstrumentId[] = ['guitar6', 'bass4', 'bass5'];

/** Fretting hand and unavailable fingers. */
export function HandFields({ summaryTestId }: { summaryTestId?: string }) {
  const { t } = useI18n();
  const profile = useProfile((s) => s.profile);
  const setProfile = useProfile((s) => s.setProfile);
  const toggleFinger = useProfile((s) => s.toggleFinger);
  const fingersLabel = useId();

  return (
    <>
      <Segmented<HandProfile['frettingHand']>
        legend={t('settings.profile.hand')}
        hint={t('settings.profile.hand.hint')}
        value={profile.frettingHand}
        options={[
          { value: 'left', label: t('settings.profile.hand.left') },
          { value: 'right', label: t('settings.profile.hand.right') },
        ]}
        onChange={(frettingHand) => setProfile({ frettingHand })}
      />
      <div className="field" role="group" aria-labelledby={fingersLabel}>
        <span className="field-label" id={fingersLabel}>
          {t('settings.profile.fingers')}
        </span>
        <p className="field-hint">{t('settings.profile.fingers.hint')}</p>
        <HandPicker
          frettingHand={profile.frettingHand}
          unavailable={profile.unavailable}
          onToggle={toggleFinger}
          summaryTestId={summaryTestId}
        />
      </div>
    </>
  );
}

/** Thumb over the neck, hand size and default instrument. */
export function PlayingFields() {
  const { t } = useI18n();
  const profile = useProfile((s) => s.profile);
  const setProfile = useProfile((s) => s.setProfile);
  const defaultInstrument = useProfile((s) => s.defaultInstrument);
  const setDefaultInstrument = useProfile((s) => s.setDefaultInstrument);
  // A stored instrument that is not offered here stays selectable, so that it is never lost silently.
  const instruments = DEFAULT_INSTRUMENTS.includes(defaultInstrument)
    ? DEFAULT_INSTRUMENTS
    : [...DEFAULT_INSTRUMENTS, defaultInstrument];

  return (
    <>
      <Switch
        label={t('settings.profile.thumb')}
        hint={t('settings.profile.thumb.hint')}
        checked={profile.thumbOver}
        onChange={(thumbOver) => setProfile({ thumbOver })}
      />
      <Segmented<HandProfile['handSize']>
        legend={t('settings.profile.size')}
        hint={t('settings.profile.size.hint')}
        value={profile.handSize}
        options={[
          { value: 'S', label: t('settings.profile.size.S') },
          { value: 'M', label: t('settings.profile.size.M') },
          { value: 'L', label: t('settings.profile.size.L') },
        ]}
        onChange={(handSize) => setProfile({ handSize })}
      />
      <div className="options-stack">
        <Segmented<InstrumentId>
          legend={t('settings.profile.instrument')}
          value={defaultInstrument}
          options={instruments.map((id) => ({ value: id, label: t(`instrument.${id}`) }))}
          onChange={setDefaultInstrument}
        />
      </div>
    </>
  );
}

/**
 * Note names. In the assistant only the two notations are offered and the one
 * that follows the language is shown as chosen; Settings also offers "follow the language".
 */
export function NoteNamesField({ withAuto }: { withAuto: boolean }) {
  const { t, naming } = useI18n();
  const noteNames = useSettings((s) => s.noteNames);
  const update = useSettings((s) => s.update);
  const notations = [
    { value: 'latin' as const, label: t('settings.notes.latin') },
    { value: 'letters' as const, label: t('settings.notes.letters') },
  ];

  return (
    <Segmented<NoteNamesSetting>
      legend={t('settings.notes')}
      value={withAuto ? noteNames : naming}
      options={withAuto ? [{ value: 'auto', label: t('settings.notes.auto') }, ...notations] : notations}
      onChange={(value) => update({ noteNames: value })}
    />
  );
}

/** The whole hand profile, as shown in Settings. */
export function ProfileEditor({ summaryTestId }: { summaryTestId?: string }) {
  return (
    <div className="profile-editor">
      <div className="stack profile-editor-hand">
        <HandFields summaryTestId={summaryTestId} />
      </div>
      <div className="stack profile-editor-playing">
        <PlayingFields />
      </div>
    </div>
  );
}
