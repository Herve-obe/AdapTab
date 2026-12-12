import { useI18n } from '../../i18n';

export default function SettingsTab() {
  const { t } = useI18n();
  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('nav.settings')}</h1>
      </header>
    </div>
  );
}
