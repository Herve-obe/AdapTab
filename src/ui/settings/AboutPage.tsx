// About page (docs/SPEC.md sections 1, 4.5, 13.2 and 14): what AdapTab is, the
// licence of its code, the licences of its components and the sources of the research.

import type { RefObject } from 'react';
import { useI18n, type MessageKey } from '../../i18n';
import { APP_VERSION, CODE_LICENCE, COMPONENTS, SOURCES } from './about-data';
import { BackToSettings } from './BackToSettings';

const PRINCIPLES: MessageKey[] = [
  'settings.about.principles.free',
  'settings.about.principles.private',
  'settings.about.principles.local',
  'settings.about.principles.tabs',
];

export function AboutPage({ headingRef }: { headingRef: RefObject<HTMLHeadingElement | null> }) {
  const { t } = useI18n();
  return (
    <div className="page settings-doc">
      <BackToSettings />
      <header className="page-head">
        <h1 ref={headingRef} tabIndex={-1}>
          {t('settings.about.title')}
        </h1>
        <p className="page-intro">{t('settings.about.version', { version: APP_VERSION })}</p>
      </header>

      <section className="card" aria-labelledby="about-principles-title">
        <h2 id="about-principles-title">{t('settings.about.principles.title')}</h2>
        <p>{t('settings.about.what')}</p>
        <ul className="plain-list">
          {PRINCIPLES.map((key) => (
            <li key={key}>{t(key)}</li>
          ))}
        </ul>
      </section>

      <section className="card" aria-labelledby="about-licence-title">
        <h2 id="about-licence-title">{t('settings.about.licence.title')}</h2>
        <p>{t('settings.about.licence.body', { licence: CODE_LICENCE })}</p>
      </section>

      <section className="card" aria-labelledby="about-components-title">
        <h2 id="about-components-title">{t('settings.about.components.title')}</h2>
        <p className="muted">{t('settings.about.components.intro')}</p>
        <ul className="about-list">
          {COMPONENTS.map((component) => (
            <li key={component.name} className="about-component">
              <span className="grow">
                <strong>{t(component.name)}</strong>
                <span className="muted">{t(component.role)}</span>
              </span>
              <span className="about-licence">
                {t('settings.about.components.licence', { licence: component.licence })}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card" aria-labelledby="about-sources-title">
        <h2 id="about-sources-title">{t('settings.about.sources.title')}</h2>
        <p className="muted">{t('settings.about.sources.intro')}</p>
        <ul className="about-list">
          {SOURCES.map((source) => (
            <li key={source.subject} className="about-source">
              <strong>{t(source.subject)}</strong>
              <span className="muted">{t(source.by)}</span>
              {source.links.map((link) => (
                <span key={link.url} className="about-source-link">
                  <span>{t(link.title)}</span>
                  <a href={link.url} target="_blank" rel="noreferrer noopener">
                    {link.url}
                  </a>
                </span>
              ))}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
