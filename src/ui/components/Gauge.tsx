// Dial of the tuner, from -50 to +50 cents (docs/SPEC.md section 7.4). It is the
// one rich element of its screen. The drawing has a text equivalent (`label`) and
// never carries the state alone: the screen shows it in words next to it.
// Styles: the `.gauge` rules of `src/ui/tuner/tuner.css`.

export type GaugeState = 'low' | 'in-tune' | 'high';

const WIDTH = 320;
const HEIGHT = 186;
const CX = WIDTH / 2;
const CY = 172;
const RADIUS = 128;
/** Half opening of the dial, in degrees: -50 cents on the left, +50 on the right. */
const SWEEP = 62;
const RANGE = 50;
/** Half width of the in-tune zone, in cents (7.2). */
const IN_TUNE = 3;

function angleOf(cents: number): number {
  return (Math.max(-RANGE, Math.min(RANGE, cents)) / RANGE) * SWEEP;
}

function point(cents: number, radius: number): { x: number; y: number } {
  const radians = (angleOf(cents) * Math.PI) / 180;
  return { x: CX + radius * Math.sin(radians), y: CY - radius * Math.cos(radians) };
}

function arc(from: number, to: number, radius: number): string {
  const a = point(from, radius);
  const b = point(to, radius);
  return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${radius} ${radius} 0 0 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}

const TICKS = Array.from({ length: 21 }, (_, i) => -RANGE + i * 5);
const LABELS = [-50, -25, 0, 25, 50];

function tickLabel(cents: number): string {
  if (cents === 0) return '0';
  return cents < 0 ? `−${-cents}` : `+${cents}`;
}

export function Gauge({
  cents,
  state,
  label,
  held = false,
}: {
  /** Distance from the target in cents; null when there is no measure. The needle stops at ±50. */
  cents: number | null;
  state: GaugeState | null;
  /** Text equivalent of the dial. */
  label: string;
  /** True when the display is frozen on the last measure. */
  held?: boolean;
}) {
  const active = cents !== null;
  const className = ['gauge', active ? 'gauge-active' : '', held ? 'gauge-held' : '', state ? `gauge-${state}` : '']
    .filter(Boolean)
    .join(' ');
  return (
    <svg className={className} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={label} focusable="false">
      <path className="gauge-arc" d={arc(-RANGE, RANGE, RADIUS)} />
      {TICKS.map((c) => {
        const major = c % 10 === 0;
        const outer = point(c, RADIUS);
        const inner = point(c, RADIUS - (c === 0 ? 20 : major ? 14 : 8));
        return (
          <line
            key={c}
            className={major ? 'gauge-tick gauge-tick-major' : 'gauge-tick'}
            x1={outer.x.toFixed(2)}
            y1={outer.y.toFixed(2)}
            x2={inner.x.toFixed(2)}
            y2={inner.y.toFixed(2)}
          />
        );
      })}
      <path className="gauge-zone" d={arc(-IN_TUNE, IN_TUNE, RADIUS)} />
      {LABELS.map((c) => {
        const p = point(c, RADIUS + 18);
        return (
          <text key={c} className="gauge-label" x={p.x.toFixed(2)} y={p.y.toFixed(2)} textAnchor="middle" dominantBaseline="middle">
            {tickLabel(c)}
          </text>
        );
      })}
      <g className="gauge-needle" transform={`rotate(${angleOf(cents ?? 0).toFixed(2)} ${CX} ${CY})`}>
        <line x1={CX} y1={CY} x2={CX} y2={CY - RADIUS + 12} />
        <circle cx={CX} cy={CY} r="7" />
      </g>
    </svg>
  );
}
