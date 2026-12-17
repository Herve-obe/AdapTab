// Editor of the custom tuning (docs/SPEC.md section 7.3, priority 2): one note per
// string, one press per semitone, and a way back to the standard tuning.

import { useId } from 'react';
import {
  canStepCustomString,
  CUSTOM_STEPS_DOWN,
  CUSTOM_STEPS_UP,
  isStandardTuning,
  prefersFlats,
  semitonesFromStandard,
  stepCustomString,
} from '../../audio/custom-tuning';
import { midiNoteName } from '../../engine/chords';
import { useI18n } from '../../i18n';
import { Icon } from '../components/Icon';

export function CustomTuningEditor({
  standard,
  tuning,
  onChange,
  onReset,
}: {
  /** Standard tuning of the instrument, string 1 (highest) first. */
  standard: number[];
  /** Tuning being edited, string 1 first. */
  tuning: number[];
  onChange: (tuning: number[]) => void;
  onReset: () => void;
}) {
  const { t, naming } = useI18n();
  const id = useId();
  const flats = prefersFlats(tuning, standard);
  const unchanged = isStandardTuning(tuning, standard);

  const offsetText = (offset: number): string => {
    if (offset === 0) return t('tuner.custom.offset.none');
    const value = `${offset < 0 ? '−' : '+'}${Math.abs(offset)}`;
    return t(Math.abs(offset) === 1 ? 'tuner.custom.offset.one' : 'tuner.custom.offset.many', { value });
  };

  const step = (index: number, delta: number) => {
    // At the end of the range the button stays focusable and does nothing.
    if (canStepCustomString(tuning, standard, index, delta)) onChange(stepCustomString(tuning, standard, index, delta));
  };

  // Strings are stored highest first; the list goes from the lowest to the highest, as the row of strings.
  const order = standard.map((_, i) => i).reverse();

  return (
    <fieldset className="tuner-custom">
      <legend>{t('tuner.custom.title')}</legend>
      <div className="tuner-custom-rows">
        {order.map((index) => {
          const number = index + 1;
          const labelId = `${id}-${number}`;
          return (
            <div key={index} className="tuner-custom-row" role="group" aria-labelledby={labelId}>
              <span id={labelId} className="tuner-custom-string">
                {t('tuner.custom.string', { n: number })}
              </span>
              <button
                type="button"
                className="btn btn-icon"
                aria-label={t('tuner.custom.lower', { n: number })}
                aria-disabled={!canStepCustomString(tuning, standard, index, -1)}
                onClick={() => step(index, -1)}
              >
                <Icon name="minus" />
              </button>
              <output className="tuner-custom-value" aria-live="polite">
                <span className="tuner-custom-note">{midiNoteName(tuning[index], naming, flats)}</span>
                <span className="tuner-custom-offset">{offsetText(semitonesFromStandard(tuning, standard, index))}</span>
              </output>
              <button
                type="button"
                className="btn btn-icon"
                aria-label={t('tuner.custom.raise', { n: number })}
                aria-disabled={!canStepCustomString(tuning, standard, index, 1)}
                onClick={() => step(index, 1)}
              >
                <Icon name="plus" />
              </button>
            </div>
          );
        })}
      </div>
      <p className="field-hint">{t('tuner.custom.hint', { down: CUSTOM_STEPS_DOWN, up: CUSTOM_STEPS_UP })}</p>
      <div>
        <button
          type="button"
          className="btn btn-quiet tuner-custom-reset"
          aria-disabled={unchanged}
          onClick={() => (unchanged ? undefined : onReset())}
        >
          {t('tuner.custom.reset')}
        </button>
      </div>
    </fieldset>
  );
}
