// On/off switch built on a native checkbox.

export function Switch({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: string;
}) {
  return (
    <div className="stack" style={{ gap: 0 }}>
      <label className="switch">
        <span>{label}</span>
        <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      </label>
      {hint ? <p className="field-hint">{hint}</p> : null}
    </div>
  );
}
