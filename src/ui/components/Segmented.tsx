// Segmented control built on native radio buttons: keyboard, screen readers and
// one finger use work without extra code (docs/SPEC.md section 10.6).

import { useId } from 'react';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export function Segmented<T extends string>({
  legend,
  options,
  value,
  onChange,
  hideLegend = false,
  hint,
}: {
  legend: string;
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  hideLegend?: boolean;
  hint?: string;
}) {
  const name = useId();
  return (
    <fieldset className="segmented">
      <legend className={hideLegend ? 'visually-hidden' : undefined}>{legend}</legend>
      <div className="segmented-options">
        {options.map((o) => (
          <label key={o.value} className="segmented-option">
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={o.value === value}
              disabled={o.disabled}
              onChange={() => onChange(o.value)}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
      {hint ? <p className="field-hint">{hint}</p> : null}
    </fieldset>
  );
}
