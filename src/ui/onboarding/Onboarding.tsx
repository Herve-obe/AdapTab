import { useI18n } from '../../i18n';
import { useProfile } from '../../state/profile';

export default function Onboarding() {
  const { t } = useI18n();
  const complete = useProfile((s) => s.completeOnboarding);
  return (
    <div className="page">
      <button type="button" className="btn btn-primary" onClick={complete}>
        {t('action.done')}
      </button>
    </div>
  );
}
