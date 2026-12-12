// Application shell: four tabs driven by the state and by the URL fragment
// (docs/SPEC.md sections 4 and 9.2). No routing library.

import { lazy, Suspense, useEffect, useState } from 'react';
import { useI18n, type MessageKey } from '../../i18n';
import { useProfile } from '../../state/profile';
import { useSettings } from '../../state/settings';
import { BrandMark, BrandName } from '../components/BrandMark';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { Icon, type IconName } from '../components/Icon';

const AdaptTab = lazy(() => import('../adapt/AdaptTab'));
const TunerTab = lazy(() => import('../tuner/TunerTab'));
const ChordsTab = lazy(() => import('../chords/ChordsTab'));
const SettingsTab = lazy(() => import('../settings/SettingsTab'));
const Onboarding = lazy(() => import('../onboarding/Onboarding'));

export type TabId = 'adapt' | 'tuner' | 'chords' | 'settings';

const TABS: Array<{ id: TabId; icon: IconName; label: MessageKey }> = [
  { id: 'adapt', icon: 'adapt', label: 'nav.adapt' },
  { id: 'tuner', icon: 'tuner', label: 'nav.tuner' },
  { id: 'chords', icon: 'chords', label: 'nav.chords' },
  { id: 'settings', icon: 'settings', label: 'nav.settings' },
];

function tabFromHash(): TabId {
  const id = window.location.hash.replace(/^#/, '').split('/')[0];
  return TABS.some((t) => t.id === id) ? (id as TabId) : 'adapt';
}

export function useTab(): TabId {
  const [tab, setTab] = useState<TabId>(tabFromHash);
  useEffect(() => {
    const onChange = () => setTab(tabFromHash());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return tab;
}

export function App() {
  const { t, lang } = useI18n();
  const theme = useSettings((s) => s.theme);
  const onboarded = useProfile((s) => s.onboarded);
  const tab = useTab();

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    if (theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    document.title = onboarded ? `${t(TABS.find((x) => x.id === tab)!.label)} · AdapTab` : 'AdapTab';
  }, [tab, t, onboarded]);

  const fallback = (
    <p className="loading" role="status">
      {t('app.loading')}
    </p>
  );
  const boundary = { title: t('app.error.title'), body: t('app.error.body'), retry: t('app.error.retry') };

  if (!onboarded) {
    return (
      <div className="app app-onboarding">
        <main className="app-main" id="main">
          <ErrorBoundary {...boundary}>
            <Suspense fallback={fallback}>
              <Onboarding />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
    );
  }

  return (
    <div className="app">
      <a className="skip-link" href="#main" onClick={() => document.getElementById('main')?.focus()}>
        {t('app.skip')}
      </a>
      <header className="app-header">
        <span className="brand">
          <BrandMark />
          <BrandName />
        </span>
      </header>
      <nav className="app-nav" aria-label={t('nav.label')}>
        <div className="nav-brand">
          <span className="brand">
            <BrandMark />
            <BrandName />
          </span>
          <span className="brand-tagline">{t('app.tagline')}</span>
        </div>
        {TABS.map((item) => (
          <a key={item.id} href={`#${item.id}`} aria-current={item.id === tab ? 'page' : undefined}>
            <Icon name={item.icon} />
            <span>{t(item.label)}</span>
          </a>
        ))}
      </nav>
      <main className="app-main" id="main" tabIndex={-1}>
        <ErrorBoundary key={tab} {...boundary}>
          <Suspense fallback={fallback}>
            {tab === 'adapt' ? <AdaptTab /> : null}
            {tab === 'tuner' ? <TunerTab /> : null}
            {tab === 'chords' ? <ChordsTab /> : null}
            {tab === 'settings' ? <SettingsTab /> : null}
          </Suspense>
        </ErrorBoundary>
      </main>
    </div>
  );
}
