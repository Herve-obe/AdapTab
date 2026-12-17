// The hand profile written in words, shown before the assistant is finished.

import { useI18n } from '../../i18n';
import { useProfile } from '../../state/profile';
import { formatFingerList } from '../components/HandPicker';

export function ProfileRecap() {
  const { t, lang, naming } = useI18n();
  const profile = useProfile((s) => s.profile);
  const defaultInstrument = useProfile((s) => s.defaultInstrument);
  const fingers =
    profile.unavailable.length === 0
      ? t('onboarding.recap.fingers.none')
      : formatFingerList(t, lang, profile.unavailable);

  const rows: Array<[string, string]> = [
    [
      t('onboarding.recap.hand'),
      t(profile.frettingHand === 'left' ? 'onboarding.recap.hand.left' : 'onboarding.recap.hand.right'),
    ],
    [t('onboarding.recap.fingers'), fingers.charAt(0).toLocaleUpperCase(lang) + fingers.slice(1)],
    [t('onboarding.recap.thumb'), t(profile.thumbOver ? 'onboarding.recap.yes' : 'onboarding.recap.no')],
    [t('onboarding.recap.size'), t(`settings.profile.size.${profile.handSize}`)],
    [t('onboarding.recap.instrument'), t(`instrument.${defaultInstrument}`)],
    [t('onboarding.recap.notes'), t(naming === 'latin' ? 'settings.notes.latin' : 'settings.notes.letters')],
  ];

  return (
    <dl className="recap">
      {rows.map(([label, value]) => (
        <div key={label} className="recap-row">
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
