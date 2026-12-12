// Settings tab (docs/SPEC.md section 4.5): hand profile, language, theme, note
// names, concert pitch, audio input, local data, and the Advice and About pages.
// The two pages live under `#settings/advice` and `#settings/about`.

import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { listAudioInputs, audioInputSupported, type AudioInput } from '../../audio/devices';
import { useI18n } from '../../i18n';
import { clearAllLocalData } from '../../state/clear';
import {
  A4_MAX,
  A4_MIN,
  DEFAULT_SETTINGS,
  useSettings,
  type LanguageSetting,
  type ThemeSetting,
} from '../../state/settings';
import { Banner } from '../components/Banner';
import { Icon } from '../components/Icon';
import { Segmented } from '../components/Segmented';
import { SelectField, type SelectOption } from '../components/SelectField';
import { AboutPage } from './AboutPage';
import { AdvicePage } from './AdvicePage';
import { NoteNamesField, ProfileEditor } from './ProfileEditor';
import './settings.css';

type SubPage = 'main' | 'advice' | 'about';

function subPageFromHash(): SubPage {
  const part = window.location.hash.replace(/^#/, '').split('/')[1];
  return part === 'advice' || part === 'about' ? part : 'main';
}

function useSubPage(): SubPage {
  const [page, setPage] = useState<SubPage>(subPageFromHash);
  useEffect(() => {
    const onChange = () => setPage(subPageFromHash());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return page;
}

export default function SettingsTab() {
  const page = useSubPage();
  const heading = useRef<HTMLHeadingElement>(null);
  const shownPage = useRef(page);

  // Going to a page or back: start at its top, with the focus on its heading.
  useEffect(() => {
    if (shownPage.current === page) return;
    shownPage.current = page;
    window.scrollTo(0, 0);
    heading.current?.focus();
  }, [page]);

  if (page === 'advice') return <AdvicePage headingRef={heading} />;
  if (page === 'about') return <AboutPage headingRef={heading} />;
  return <SettingsHome headingRef={heading} />;
}

function SettingsHome({ headingRef }: { headingRef: RefObject<HTMLHeadingElement | null> }) {
  const { t } = useI18n();
  const language = useSettings((s) => s.language);
  const theme = useSettings((s) => s.theme);
  const update = useSettings((s) => s.update);

  return (
    <div className="page settings">
      <header className="page-head">
        <h1 ref={headingRef} tabIndex={-1}>
          {t('settings.title')}
        </h1>
      </header>

      <div className="settings-grid">
        <section className="card settings-profile" aria-labelledby="settings-profile-title">
          <h2 id="settings-profile-title">{t('settings.profile.title')}</h2>
          <ProfileEditor summaryTestId="settings-profile-summary" />
        </section>

        <div className="settings-column">
          <section className="card" aria-labelledby="settings-display-title">
            <h2 id="settings-display-title">{t('settings.display.title')}</h2>
            <div data-testid="settings-language">
              <Segmented<LanguageSetting>
                legend={t('settings.language')}
                hint={t('settings.language.hint')}
                value={language}
                options={[
                  { value: 'auto', label: t('settings.language.auto') },
                  { value: 'fr', label: t('settings.language.fr') },
                  { value: 'en', label: t('settings.language.en') },
                ]}
                onChange={(value) => update({ language: value })}
              />
            </div>
            <div data-testid="settings-theme">
              <Segmented<ThemeSetting>
                legend={t('settings.theme')}
                value={theme}
                options={[
                  { value: 'system', label: t('settings.theme.system') },
                  { value: 'light', label: t('settings.theme.light') },
                  { value: 'dark', label: t('settings.theme.dark') },
                ]}
                onChange={(value) => update({ theme: value })}
              />
            </div>
            <NoteNamesField withAuto />
          </section>

          <section className="card" aria-labelledby="settings-audio-title">
            <h2 id="settings-audio-title">{t('settings.audio.title')}</h2>
            <PitchField />
            <AudioInputField />
          </section>

          <section className="card" aria-labelledby="settings-more-title">
            <h2 id="settings-more-title">{t('settings.more.title')}</h2>
            <ul className="settings-links">
              <li>
                <a className="settings-link" href="#settings/advice">
                  <span className="grow">
                    <strong>{t('settings.more.advice')}</strong>
                    <span>{t('settings.more.advice.desc')}</span>
                  </span>
                  <Icon name="arrow-right" />
                </a>
              </li>
              <li>
                <a className="settings-link" href="#settings/about">
                  <span className="grow">
                    <strong>{t('settings.more.about')}</strong>
                    <span>{t('settings.more.about.desc')}</span>
                  </span>
                  <Icon name="arrow-right" />
                </a>
              </li>
            </ul>
          </section>

          <EraseData />
        </div>
      </div>
    </div>
  );
}

/** Concert pitch: one tap per hertz, no drag and no long press. */
function PitchField() {
  const { t } = useI18n();
  const a4 = useSettings((s) => s.a4);
  const update = useSettings((s) => s.update);
  const label = useId();
  const atMin = a4 <= A4_MIN;
  const atMax = a4 >= A4_MAX;

  return (
    <div className="field" role="group" aria-labelledby={label}>
      <span className="field-label" id={label}>
        {t('settings.a4')}
      </span>
      <div className="pitch">
        {/* aria-disabled rather than disabled: the button keeps the focus at the end of the range. */}
        <button
          type="button"
          className="btn btn-icon"
          aria-label={t('settings.a4.down')}
          aria-disabled={atMin}
          onClick={() => (atMin ? undefined : update({ a4: a4 - 1 }))}
        >
          <Icon name="minus" />
        </button>
        <output className="pitch-value" aria-live="polite">
          {t('settings.a4.value', { hz: a4 })}
        </output>
        <button
          type="button"
          className="btn btn-icon"
          aria-label={t('settings.a4.up')}
          aria-disabled={atMax}
          onClick={() => (atMax ? undefined : update({ a4: a4 + 1 }))}
        >
          <Icon name="plus" />
        </button>
        <button
          type="button"
          className="btn btn-quiet pitch-reset"
          aria-disabled={a4 === DEFAULT_SETTINGS.a4}
          onClick={() => update({ a4: DEFAULT_SETTINGS.a4 })}
        >
          {t('settings.a4.reset')}
        </button>
      </div>
      <p className="field-hint">{t('settings.a4.hint', { min: A4_MIN, max: A4_MAX })}</p>
    </div>
  );
}

const DEFAULT_INPUT = '';

/** Audio input of the tuner. Names are only known once the microphone was allowed. */
function AudioInputField() {
  const { t } = useI18n();
  const audioInputId = useSettings((s) => s.audioInputId);
  const update = useSettings((s) => s.update);
  const [inputs, setInputs] = useState<AudioInput[]>([]);
  const supported = audioInputSupported();

  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    const refresh = () => {
      void listAudioInputs().then((list) => {
        if (!cancelled) setInputs(list);
      });
    };
    refresh();
    navigator.mediaDevices.addEventListener?.('devicechange', refresh);
    return () => {
      cancelled = true;
      navigator.mediaDevices.removeEventListener?.('devicechange', refresh);
    };
  }, [supported]);

  if (!supported) {
    return (
      <div className="field">
        <span className="field-label">{t('settings.input')}</span>
        <p>{t('settings.input.unsupported')}</p>
      </div>
    );
  }

  const named = inputs.filter((input) => input.id !== 'default' && input.id !== 'communications');
  const options: SelectOption[] = [
    { value: DEFAULT_INPUT, label: t('settings.input.default') },
    ...named.map((input, i) => ({
      value: input.id,
      label: input.label || t('settings.input.unnamed', { n: i + 1 }),
    })),
  ];
  // A chosen input that is unplugged stays in the list: the choice is not lost.
  if (audioInputId !== null && !options.some((o) => o.value === audioInputId)) {
    options.push({ value: audioInputId, label: t('settings.input.missing') });
  }
  const locked = inputs.length === 0 || inputs.some((input) => input.label === '');

  return (
    <SelectField
      label={t('settings.input')}
      value={audioInputId ?? DEFAULT_INPUT}
      options={options}
      // A channel belongs to its input: another input starts on the default behaviour.
      onChange={(value) => update({ audioInputId: value === DEFAULT_INPUT ? null : value, audioInputChannel: null })}
      hint={t(locked ? 'settings.input.hint.locked' : 'settings.input.hint')}
    />
  );
}

/** Erasing local data, with a confirmation shown in place (no system dialog). */
function EraseData() {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const eraseButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const confirmation = useRef<HTMLDivElement>(null);
  const wasAsking = useRef(false);

  // The focus follows the confirmation, then comes back to the button. The whole
  // confirmation is brought into view first, clear of the navigation bar.
  useEffect(() => {
    if (wasAsking.current === asking) return;
    wasAsking.current = asking;
    if (asking) {
      confirmation.current?.scrollIntoView({ block: 'nearest' });
      cancelButton.current?.focus({ preventScroll: true });
    } else {
      eraseButton.current?.focus();
    }
  }, [asking]);

  const erase = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      // The profile is reset last: the first launch assistant then takes the place of this screen.
      await clearAllLocalData();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <section className="card" aria-labelledby="settings-erase-title">
      <h2 id="settings-erase-title">{t('settings.erase.title')}</h2>
      <p className="muted">{t('settings.erase.body')}</p>
      {asking ? (
        <div className="erase-confirm" role="group" aria-labelledby="settings-erase-question" ref={confirmation}>
          <Banner tone="warning">
            <p id="settings-erase-question">{t('settings.erase.confirm.text')}</p>
          </Banner>
          <div className="row">
            <button type="button" className="btn" ref={cancelButton} onClick={() => setAsking(false)}>
              {t('action.cancel')}
            </button>
            <button
              type="button"
              className="btn btn-danger"
              data-testid="settings-erase-confirm"
              aria-disabled={busy}
              onClick={() => void erase()}
            >
              <Icon name="trash" />
              {t('settings.erase.confirm.button')}
            </button>
          </div>
        </div>
      ) : (
        <div>
          <button
            type="button"
            className="btn"
            data-testid="settings-erase"
            ref={eraseButton}
            onClick={() => {
              setFailed(false);
              setAsking(true);
            }}
          >
            <Icon name="trash" />
            {t('settings.erase.button')}
          </button>
        </div>
      )}
      {failed ? <Banner tone="danger" live>{t('settings.erase.error')}</Banner> : null}
    </section>
  );
}
