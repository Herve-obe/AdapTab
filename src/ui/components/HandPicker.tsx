// Choice of the unavailable fingers on a drawing of the fretting hand seen from
// the palm side (docs/SPEC.md sections 4.1 and 10.2). An unavailable finger shows
// the empty circle of the logo: this signature is not used anywhere else.
//
// Each finger is a real button placed under the drawing, so that keyboard, screen
// readers and one finger use work as is. The state is also written in text.

import { useState } from 'react';
import type { Finger, HandProfile } from '../../engine/types';
import { useI18n, type Lang, type MessageKey, type Translate } from '../../i18n';
import './hand-picker.css';

type PickableFinger = 1 | 2 | 3 | 4;

const FINGER_NAMES: Record<Finger, MessageKey> = {
  0: 'finger.0',
  1: 'finger.1',
  2: 'finger.2',
  3: 'finger.3',
  4: 'finger.4',
};

// Geometry of a left hand seen from the palm, fingers up: the thumb is on the left,
// then index, middle, ring and little finger, in the order of the logo.
// A right hand is the mirror image.
const WIDTH = 320;
const HEIGHT = 348;
const HALF = 24; // Half width of a finger.
const WEB = 192; // Height of the webbing between two fingers.
const TIP_R = 16; // Outer radius of a fingertip, filled or empty.
const RING_STROKE = 7; // The empty circle keeps the proportions of the logo.
const HIT_HALF = 28; // Half width of the touch target of a finger.

const FINGERS: Array<{ finger: PickableFinger; cx: number; top: number }> = [
  { finger: 1, cx: 118, top: 48 },
  { finger: 2, cx: 174, top: 24 },
  { finger: 3, cx: 230, top: 42 },
  { finger: 4, cx: 286, top: 88 },
];

const THUMB_TIP = { x: 40, y: 172 };

/** Outline of the whole hand, in one path, for a left hand. */
function outlinePath(): string {
  const parts: string[] = [`M ${FINGERS[0]!.cx - HALF} 200`];
  FINGERS.forEach((f, i) => {
    const left = f.cx - HALF;
    const right = f.cx + HALF;
    const cy = f.top + HALF;
    parts.push(`L ${left} ${cy}`, `A ${HALF} ${HALF} 0 0 1 ${right} ${cy}`);
    const next = FINGERS[i + 1];
    if (next) parts.push(`L ${right} ${WEB}`, `A 4 4 0 0 0 ${next.cx - HALF} ${WEB}`);
  });
  parts.push(
    // Little finger side of the palm, heel of the hand, then the thumb and its web.
    'L 310 252',
    'C 310 300 280 338 232 338',
    'L 172 338',
    'C 132 338 104 316 86 286',
    'C 68 256 36.7 215.1 19.1 183.8',
    'A 24 24 0 0 1 60.9 160.2',
    'L 75.6 186.3',
    'C 87.4 207.2 94 214 94 200',
    'Z',
  );
  return parts.join(' ');
}

const OUTLINE = outlinePath();

function fingerZonePath(cx: number, top: number): string {
  const cy = top + HALF;
  return `M ${cx - HALF} ${WEB + 4} L ${cx - HALF} ${cy} A ${HALF} ${HALF} 0 0 1 ${cx + HALF} ${cy} L ${cx + HALF} ${WEB + 4} Z`;
}

/** "majeur (2) et annulaire (3)": fingers named in words, for sentences. */
export function formatFingerList(t: Translate, lang: Lang, fingers: Finger[]): string {
  const items = [...fingers]
    .sort((a, b) => a - b)
    .map((f) => t('settings.profile.finger.item', { name: t(FINGER_NAMES[f]).toLocaleLowerCase(lang), number: f }));
  try {
    return new Intl.ListFormat(lang, { style: 'long', type: 'conjunction' }).format(items);
  } catch {
    return items.join(', ');
  }
}

/** One sentence that lists the unavailable fingers. */
export function unavailableSummary(t: Translate, lang: Lang, unavailable: Finger[]): string {
  if (unavailable.length === 0) return t('settings.profile.summary.none');
  const list = formatFingerList(t, lang, unavailable);
  return t(unavailable.length === 1 ? 'settings.profile.summary.one' : 'settings.profile.summary.many', { list });
}

export function HandPicker({
  frettingHand,
  unavailable,
  onToggle,
  summaryTestId,
}: {
  frettingHand: HandProfile['frettingHand'];
  unavailable: Finger[];
  onToggle: (finger: Finger) => void;
  /** Stable attribute for the sentence that lists the unavailable fingers. */
  summaryTestId?: string;
}) {
  const { t, lang } = useI18n();
  const [refused, setRefused] = useState(false);
  const mirrored = frettingHand === 'right';
  const mx = (x: number) => (mirrored ? WIDTH - x : x);

  const toggle = (finger: PickableFinger) => {
    const makesLastUnavailable = !unavailable.includes(finger) && unavailable.length >= 3;
    setRefused(makesLastUnavailable);
    if (!makesLastUnavailable) onToggle(finger);
  };

  return (
    <div className="hand-picker">
      <div className="hand-picker-drawing">
        {FINGERS.map(({ finger, cx, top }) => {
          const off = unavailable.includes(finger);
          return (
            <button
              key={finger}
              type="button"
              className={`hand-picker-finger hand-picker-finger-${finger}`}
              data-testid={`finger-${finger}`}
              aria-pressed={off}
              aria-label={t(off ? 'settings.profile.finger.unavailable' : 'settings.profile.finger.available', {
                name: t(FINGER_NAMES[finger]),
                number: finger,
              })}
              style={{
                left: `${((mx(cx) - HIT_HALF) / WIDTH) * 100}%`,
                width: `${((2 * HIT_HALF) / WIDTH) * 100}%`,
                top: `${((top - 6) / HEIGHT) * 100}%`,
                height: `${((WEB + 10 - (top - 6)) / HEIGHT) * 100}%`,
              }}
              onClick={() => toggle(finger)}
            />
          );
        })}
        <svg className="hand-picker-svg" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true" focusable="false">
          {FINGERS.map(({ finger, cx, top }) => (
            <path
              key={finger}
              className={`hand-picker-zone hand-picker-zone-${finger}`}
              data-off={unavailable.includes(finger) ? 'true' : undefined}
              d={fingerZonePath(mx(cx), top)}
            />
          ))}
          <g transform={mirrored ? `matrix(-1 0 0 1 ${WIDTH} 0)` : undefined}>
            <path className="hand-picker-outline" d={OUTLINE} />
            <path className="hand-picker-crease" d="M 298 252 C 250 232 196 232 156 250" />
            <path className="hand-picker-crease" d="M 106 238 C 150 246 172 288 152 332" />
          </g>
          {FINGERS.map(({ finger, cx, top }) => {
            const x = mx(cx);
            const y = top + HALF;
            return (
              <g key={finger}>
                {unavailable.includes(finger) ? (
                  <circle
                    className="hand-picker-tip-empty"
                    cx={x}
                    cy={y}
                    r={TIP_R - RING_STROKE / 2}
                    strokeWidth={RING_STROKE}
                  />
                ) : (
                  <circle className="hand-picker-tip" cx={x} cy={y} r={TIP_R} />
                )}
                <text className="hand-picker-number" x={x} y={y + 38} textAnchor="middle" dominantBaseline="central">
                  {finger}
                </text>
              </g>
            );
          })}
          <text
            className="hand-picker-number"
            x={mx(THUMB_TIP.x)}
            y={THUMB_TIP.y}
            textAnchor="middle"
            dominantBaseline="central"
          >
            {t('finger.short.0')}
          </text>
        </svg>
      </div>
      <p className="hand-picker-caption">
        {t(mirrored ? 'settings.profile.picker.right' : 'settings.profile.picker.left')}
      </p>
      <p className="hand-picker-summary" data-testid={summaryTestId}>
        {unavailableSummary(t, lang, unavailable)}
      </p>
      <p className="hand-picker-message" role="status">
        {refused ? t('settings.profile.lastFinger') : ''}
      </p>
    </div>
  );
}
