// First launch assistant: three steps that create the hand profile
// (docs/SPEC.md section 4.1). The profile is saved as the user goes.

import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { useI18n, type MessageKey } from '../../i18n';
import { useProfile } from '../../state/profile';
import { BrandMark, BrandName } from '../components/BrandMark';
import { Icon } from '../components/Icon';
import { HandFields, NoteNamesField, PlayingFields } from '../settings/ProfileEditor';
import { ProfileRecap } from './ProfileRecap';
import './onboarding.css';

const STEPS: Array<{ title: MessageKey; intro: MessageKey }> = [
  { title: 'onboarding.step1.title', intro: 'onboarding.step1.intro' },
  { title: 'onboarding.step2.title', intro: 'onboarding.step2.intro' },
  { title: 'onboarding.step3.title', intro: 'onboarding.step3.intro' },
];

export default function Onboarding() {
  const { t } = useI18n();
  const complete = useProfile((s) => s.completeOnboarding);
  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(step);
  const current = STEPS[step]!;
  const last = step === STEPS.length - 1;

  // When the step changes, the focus goes to its heading: keyboard and screen
  // reader users start at the top of the new step.
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    window.scrollTo(0, 0);
    heading.current?.focus();
  }, [step]);

  // The finishing button takes the place of the Next button: the second tap of a
  // double tap on Next must not close the assistant before the last step is seen.
  const finish = (event: MouseEvent<HTMLButtonElement>) => {
    if (event.detail > 1) return;
    complete();
  };

  return (
    <div className="onboarding" data-testid="onboarding">
      <header className="onboarding-brand">
        <span className="brand">
          <BrandMark />
          <BrandName />
        </span>
        <span className="brand-tagline">{t('app.tagline')}</span>
      </header>

      <div className="onboarding-body">
        <div className="page-head">
          <h1>{t('onboarding.title')}</h1>
          <p className="page-intro">{t('onboarding.intro')}</p>
        </div>

        <section className="card onboarding-step" aria-labelledby="onboarding-step-title">
          <div className="onboarding-progress">
            <p className="onboarding-count">{t('onboarding.step', { current: step + 1, total: STEPS.length })}</p>
            <div className="onboarding-bar" aria-hidden="true">
              {STEPS.map((s, i) => (
                <span key={s.title} data-done={i <= step ? 'true' : undefined} />
              ))}
            </div>
          </div>
          <div className="page-head">
            <h2 id="onboarding-step-title" ref={heading} tabIndex={-1}>
              {t(current.title)}
            </h2>
            <p className="page-intro">{t(current.intro)}</p>
          </div>

          {step === 0 ? <HandFields /> : null}
          {step === 1 ? <PlayingFields /> : null}
          {step === 2 ? (
            <>
              <NoteNamesField withAuto={false} />
              <div className="stack">
                <h3>{t('onboarding.recap.title')}</h3>
                <ProfileRecap />
                <p className="field-hint">{t('onboarding.recap.saved')}</p>
              </div>
            </>
          ) : null}
        </section>

        <div className="onboarding-actions">
          {step > 0 ? (
            <button type="button" className="btn" data-testid="onboarding-back" onClick={() => setStep(step - 1)}>
              <Icon name="arrow-left" />
              {t('action.back')}
            </button>
          ) : null}
          {last ? (
            <button type="button" className="btn btn-primary" data-testid="onboarding-finish" onClick={finish}>
              <Icon name="check" />
              {t('action.done')}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              data-testid="onboarding-next"
              onClick={() => setStep(step + 1)}
            >
              {t('action.next')}
              <Icon name="arrow-right" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
