// Link from the Advice and About pages back to the Settings tab.

import { useI18n } from '../../i18n';
import { Icon } from '../components/Icon';

export function BackToSettings() {
  const { t } = useI18n();
  return (
    <div>
      <a className="btn btn-quiet settings-back" href="#settings">
        <Icon name="arrow-left" />
        {t('settings.back')}
      </a>
    </div>
  );
}
