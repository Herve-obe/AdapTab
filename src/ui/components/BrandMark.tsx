// The pick alone, for Sherwood backgrounds (docs/SPEC.md section 10.2).
// Path data copied as is from brand/mark.svg: the drawing is not redrawn here.

export function BrandMark({ className = 'brand-mark' }: { className?: string }) {
  return (
    <svg className={className} viewBox="200 150 624 740" aria-hidden="true" focusable="false">
      <path
        d="M512 850 C440 850 250 520 250 370 C250 250 360 190 512 190 C664 190 774 250 774 370 C774 520 584 850 512 850 Z"
        fill="#EFE8DC"
      />
      <circle cx="338" cy="440" r="46" fill="#1E4A3D" />
      <circle cx="454" cy="388" r="36" fill="none" stroke="#1E4A3D" strokeWidth="20" />
      <circle cx="570" cy="388" r="46" fill="#1E4A3D" />
      <circle cx="686" cy="440" r="46" fill="#1E4A3D" />
    </svg>
  );
}

/** Word mark: "Adap" in weight 500 and "Tab" in weight 700, one colour. */
export function BrandName() {
  return (
    <span className="brand-name">
      Adap<strong>Tab</strong>
    </span>
  );
}
