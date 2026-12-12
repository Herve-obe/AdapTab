import { useI18n } from '../../i18n';

export default function ChordsTab() {
  const { t } = useI18n();
  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('nav.chords')}</h1>
      </header>
    </div>
  );
}
