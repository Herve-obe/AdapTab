// Vertical chord diagram in inline SVG (docs/SPEC.md section 8.4): nut at the
// top, fret number when the position starts above fret 1, dots carrying the
// finger number, barre drawn as a rounded bar, "o" above an open string, "x"
// above a muted string, note names or degrees under the strings.
//
// Colours come from the CSS variables of the theme. The drawing is replaced
// for screen readers by `label`; the card that shows it adds the full text.

import type { CSSProperties } from 'react';
import type { Finger } from '../../engine/types';
import { useI18n } from '../../i18n';

export interface ChordDiagramProps {
  /** Fret of each string from the lowest to the highest; null = muted, 0 = open. */
  frets: Array<number | null>;
  /** Finger of each string, same order; null for an open or a muted string. */
  fingers: Array<Finger | null>;
  /** True for the strings held by a finger that holds several strings. */
  barre: boolean[];
  /** Text under each string (note name or degree), same order; empty for a muted string. */
  labels?: string[];
  /** A right fretting hand mirrors the diagram: highest string on the left (4.1). */
  frettingHand: 'left' | 'right';
  /** Short text equivalent, for example the chord name and the compact notation. */
  label: string;
  /** Greyed out drawing, for the standard shape the profile cannot play. */
  dimmed?: boolean;
  /** Fingers the hand profile cannot use: their dots are drawn as empty circles (10.2). */
  unavailable?: Finger[];
}

const ROWS = 5;
// Room for the fret number on the left, for half a dot and a label on the right.
const MARGIN_LEFT = 32;
const MARGIN_RIGHT = 18;
const TOP = 28;
const FRET_GAP = 28;
const BOTTOM = 30;
const DOT = 10.5;

const TEXT: CSSProperties = { fontSize: 13, fontWeight: 600 };

export function ChordDiagram({
  frets,
  fingers,
  barre,
  labels,
  frettingHand,
  label,
  dimmed = false,
  unavailable = [],
}: ChordDiagramProps) {
  const { t } = useI18n();
  const strings = frets.length;
  const gap = strings > 6 ? 23 : 26;
  const mirrored = frettingHand === 'right';

  const fretted = frets.filter((f): f is number => f !== null && f > 0);
  const highest = fretted.length > 0 ? Math.max(...fretted) : 0;
  const lowest = fretted.length > 0 ? Math.min(...fretted) : 1;
  const start = highest <= ROWS ? 1 : lowest;
  const rows = Math.max(ROWS, highest - start + 1);

  const width = MARGIN_LEFT + MARGIN_RIGHT + gap * (strings - 1);
  const gridBottom = TOP + rows * FRET_GAP;
  const height = gridBottom + BOTTOM;
  const x = (index: number) => MARGIN_LEFT + gap * (mirrored ? strings - 1 - index : index);
  const y = (fret: number) => TOP + (fret - start + 0.5) * FRET_GAP;
  const left = MARGIN_LEFT;
  const right = MARGIN_LEFT + gap * (strings - 1);

  const ink = dimmed ? 'var(--text-muted)' : 'var(--text)';
  const line = dimmed ? 'var(--border)' : 'var(--border-strong)';
  const fingerText = (finger: Finger) => (finger === 0 ? t('finger.short.0') : String(finger));
  const isUnavailable = (finger: Finger | null) => finger !== null && unavailable.includes(finger);

  // One bar per finger that holds several strings.
  const bars: Array<{ finger: Finger; fret: number; from: number; to: number }> = [];
  frets.forEach((fret, i) => {
    const finger = fingers[i];
    if (fret === null || fret === 0 || finger === null || !barre[i]) return;
    const bar = bars.find((b) => b.finger === finger && b.fret === fret);
    if (bar) {
      bar.from = Math.min(bar.from, x(i));
      bar.to = Math.max(bar.to, x(i));
    } else {
      bars.push({ finger, fret, from: x(i), to: x(i) });
    }
  });

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      focusable="false"
      style={{ width: `${width / 16}rem`, maxWidth: '100%', height: 'auto', display: 'block' }}
    >
      {/* The drawing is read through `label`: its numbers and names are not announced one by one. */}
      <g aria-hidden="true">
        {/* Frets, then the nut or the top line. */}
        {Array.from({ length: rows }, (_, k) => (
          <line
            key={`f${k}`}
            x1={left}
            x2={right}
            y1={TOP + (k + 1) * FRET_GAP}
            y2={TOP + (k + 1) * FRET_GAP}
            style={{ stroke: line, strokeWidth: 1.25 }}
          />
        ))}
        {start === 1 ? (
          <line x1={left - 0.75} x2={right + 0.75} y1={TOP - 1.5} y2={TOP - 1.5} style={{ stroke: ink, strokeWidth: 4 }} />
        ) : (
          <>
            <line x1={left} x2={right} y1={TOP} y2={TOP} style={{ stroke: line, strokeWidth: 1.25 }} />
            <text
              x={left - DOT - 6}
              y={y(start)}
              textAnchor="end"
              dominantBaseline="central"
              style={{ ...TEXT, fill: 'var(--text-secondary)' }}
            >
              {start}
            </text>
          </>
        )}
        {frets.map((_, i) => (
          <line key={`s${i}`} x1={x(i)} x2={x(i)} y1={TOP} y2={gridBottom} style={{ stroke: line, strokeWidth: 1.25 }} />
        ))}

        {/* Open and muted strings, above the nut. */}
        {frets.map((fret, i) => {
          if (fret === 0) {
            return (
              <circle key={`o${i}`} cx={x(i)} cy={TOP - 14} r={4.5} style={{ fill: 'none', stroke: ink, strokeWidth: 1.5 }} />
            );
          }
          if (fret === null) {
            const cx = x(i);
            const cy = TOP - 14;
            return (
              <path
                key={`x${i}`}
                d={`M${cx - 4} ${cy - 4}L${cx + 4} ${cy + 4}M${cx + 4} ${cy - 4}L${cx - 4} ${cy + 4}`}
                style={{ fill: 'none', stroke: ink, strokeWidth: 1.5, strokeLinecap: 'round' }}
              />
            );
          }
          return null;
        })}

        {/* Barres. */}
        {bars.map((bar) => {
          const empty = isUnavailable(bar.finger);
          return (
            <rect
              key={`b${bar.finger}-${bar.fret}`}
              x={bar.from - DOT}
              y={y(bar.fret) - DOT}
              width={bar.to - bar.from + DOT * 2}
              height={DOT * 2}
              rx={DOT}
              style={
                empty
                  ? { fill: 'var(--surface)', stroke: 'var(--accent)', strokeWidth: 2.5 }
                  : { fill: ink, stroke: 'none' }
              }
            />
          );
        })}

        {/* Dots and finger numbers. */}
        {frets.map((fret, i) => {
          if (fret === null || fret === 0) return null;
          const finger = fingers[i];
          const empty = isUnavailable(finger);
          return (
            <g key={`d${i}`}>
              {barre[i] && finger !== null ? null : (
                <circle
                  cx={x(i)}
                  cy={y(fret)}
                  r={empty ? DOT - 1.25 : DOT}
                  style={
                    empty
                      ? { fill: 'var(--surface)', stroke: 'var(--accent)', strokeWidth: 2.5 }
                      : { fill: ink, stroke: 'none' }
                  }
                />
              )}
              {finger !== null ? (
                <text
                  x={x(i)}
                  y={y(fret)}
                  textAnchor="middle"
                  dominantBaseline="central"
                  style={{ ...TEXT, fill: empty ? 'var(--accent-text)' : 'var(--surface)' }}
                >
                  {fingerText(finger)}
                </text>
              ) : null}
            </g>
          );
        })}

        {/* Note names or degrees. */}
        {labels
          ? frets.map((fret, i) =>
              fret === null || !labels[i] ? null : (
                <text
                  key={`l${i}`}
                  x={x(i)}
                  y={gridBottom + 19}
                  textAnchor="middle"
                  style={{ fontSize: 13, fontWeight: 400, fill: 'var(--text-secondary)' }}
                >
                  {labels[i]}
                </text>
              ),
            )
          : null}
      </g>
    </svg>
  );
}
