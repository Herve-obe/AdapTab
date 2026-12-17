// Advice page (docs/SPEC.md sections 2, 4.5 and 13.3): instrument set-up and
// playing techniques reported by the research, with the medical warning first.

import type { RefObject } from 'react';
import { useI18n, type MessageKey } from '../../i18n';
import { Banner } from '../components/Banner';
import { BackToSettings } from './BackToSettings';

interface Advice {
  title: MessageKey;
  body: MessageKey;
}

const INSTRUMENT: Advice[] = [
  { title: 'settings.advice.strings.title', body: 'settings.advice.strings.body' },
  { title: 'settings.advice.action.title', body: 'settings.advice.action.body' },
  { title: 'settings.advice.lowered.title', body: 'settings.advice.lowered.body' },
  { title: 'settings.advice.capo.title', body: 'settings.advice.capo.body' },
];

const PLAYING: Advice[] = [
  { title: 'settings.advice.short.title', body: 'settings.advice.short.body' },
  { title: 'settings.advice.power.title', body: 'settings.advice.power.body' },
  { title: 'settings.advice.thumb.title', body: 'settings.advice.thumb.body' },
  { title: 'settings.advice.open.title', body: 'settings.advice.open.body' },
  { title: 'settings.advice.slide.title', body: 'settings.advice.slide.body' },
];

const LIMITS: MessageKey[] = [
  'settings.advice.limits.model',
  'settings.advice.limits.stiff',
  'settings.advice.limits.text',
  'settings.advice.limits.reduced',
  'settings.advice.limits.tuner',
  'settings.advice.limits.tested',
  'settings.advice.limits.medical',
];

function AdviceGroup({ id, title, items }: { id: string; title: string; items: Advice[] }) {
  const { t } = useI18n();
  return (
    <section className="card" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <div className="advice-list">
        {items.map((item) => (
          <div key={item.title} className="advice-item">
            <h3>{t(item.title)}</h3>
            <p>{t(item.body)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function AdvicePage({ headingRef }: { headingRef: RefObject<HTMLHeadingElement | null> }) {
  const { t } = useI18n();
  return (
    <div className="page settings-doc">
      <BackToSettings />
      <header className="page-head">
        <h1 ref={headingRef} tabIndex={-1}>
          {t('settings.advice.title')}
        </h1>
        <p className="page-intro">{t('settings.advice.intro')}</p>
      </header>

      <section className="advice-warning" aria-labelledby="advice-warning-title">
        <Banner tone="warning">
          <h2 id="advice-warning-title">{t('settings.advice.warning.title')}</h2>
          <p>{t('settings.advice.warning.body')}</p>
        </Banner>
      </section>

      <AdviceGroup id="advice-instrument-title" title={t('settings.advice.instrument.title')} items={INSTRUMENT} />
      <AdviceGroup id="advice-playing-title" title={t('settings.advice.playing.title')} items={PLAYING} />

      <section className="card" aria-labelledby="advice-limits-title">
        <h2 id="advice-limits-title">{t('settings.advice.limits.title')}</h2>
        <ul className="plain-list">
          {LIMITS.map((key) => (
            <li key={key}>{t(key)}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
