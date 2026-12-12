// Horizontal fretboard in inline SVG, for the bass (docs/SPEC.md section 8.5):
// strings as horizontal lines with the lowest at the bottom, as in tablature,
// frets as vertical lines, dots carrying the finger number, with the playing
// order next to each dot when the notes are played one after the other.
//
// Colours come from the CSS variables of the theme. The drawing is replaced
// for screen readers by `label`; the screen that shows it adds the full text.

import type { CSSProperties } from 'react';
import type { Finger } from '../../engine/types';
import { useI18n } from '../../i18n';

export interface FretboardNote {
  /** String number, 1 = highest. */
  string: number;
  /** 0 = open string. */
  fret: number;
  /** null for an open string, or when no finger of the profile can play the note. */
  finger: Finger | null;
  /** Playing order, from 1. Left out for notes played together. */
  order?: number;
}

export interface FretboardDiagramProps {
  /** Number of strings of the instrument. */
  strings: number;
  notes: FretboardNote[];
  /** A right fretting hand mirrors the fretboard: nut on the right (4.1). */
  frettingHand: 'left' | 'right';
  /** Short text equivalent. */
  label: string;
  /** Greyed out drawing, for a shape the profile cannot play. */
  dimmed?: boolean;
  /** Smallest number of frets shown. */
  minFrets?: number;
}

const OPEN_AREA = 30;
const END = 10;
const TOP = 26;
const STRING_GAP = 30;
const FRET_WIDTH = 50;
const BOTTOM = 36;
const DOT = 11;

const TEXT: CSSProperties = { fontSize: 13, fontWeight: 600 };

export function FretboardDiagram({
  strings,
  notes,
  frettingHand,
  label,
  dimmed = false,
  minFrets = 5,
}: FretboardDiagramProps) {
  const { t } = useI18n();
  const mirrored = frettingHand === 'right';

  const fretted = notes.filter((n) => n.fret > 0).map((n) => n.fret);
  const highest = fretted.length > 0 ? Math.max(...fretted) : 0;
  const lowest = fretted.length > 0 ? Math.min(...fretted) : 1;
  const start = highest <= minFrets ? 1 : lowest;
  const count = Math.max(minFrets, highest - start + 1);

  const width = OPEN_AREA + count * FRET_WIDTH + END;
  const boardBottom = TOP + (strings - 1) * STRING_GAP;
  const height = boardBottom + BOTTOM;
  const flip = (value: number) => (mirrored ? width - value : value);
  const fretLine = (k: number) => flip(OPEN_AREA + k * FRET_WIDTH);
  const noteX = (fret: number) => flip(fret === 0 ? OPEN_AREA - 15 : OPEN_AREA + (fret - start + 0.5) * FRET_WIDTH);
  const stringY = (string: number) => TOP + (string - 1) * STRING_GAP;

  const ink = dimmed ? 'var(--text-muted)' : 'var(--text)';
  const line = dimmed ? 'var(--border)' : 'var(--border-strong)';
  const fingerText = (finger: Finger) => (finger === 0 ? t('finger.short.0') : String(finger));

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
        {/* Frets: the nut when the window starts at fret 1, a plain line otherwise. */}
        {Array.from({ length: count + 1 }, (_, k) => {
          const nut = k === 0 && start === 1;
          return (
            <line
              key={`f${k}`}
              x1={fretLine(k)}
              x2={fretLine(k)}
              y1={TOP - (nut ? 0.75 : 0)}
              y2={boardBottom + (nut ? 0.75 : 0)}
              style={{ stroke: nut ? ink : line, strokeWidth: nut ? 4 : 1.25 }}
            />
          );
        })}
        {/* Strings: slightly thicker towards the lowest. */}
        {Array.from({ length: strings }, (_, s) => (
          <line
            key={`s${s}`}
            x1={fretLine(0)}
            x2={fretLine(count)}
            y1={stringY(s + 1)}
            y2={stringY(s + 1)}
            style={{ stroke: line, strokeWidth: 1.25 + s * 0.3 }}
          />
        ))}
        {/* Fret numbers under the fretboard. */}
        {Array.from({ length: count }, (_, k) => (
          <text
            key={`n${k}`}
            x={flip(OPEN_AREA + (k + 0.5) * FRET_WIDTH)}
            y={boardBottom + 27}
            textAnchor="middle"
            style={{ fontSize: 13, fontWeight: 400, fill: 'var(--text-muted)' }}
          >
            {start + k}
          </text>
        ))}

        {notes.map((note, i) => {
          const cx = noteX(note.fret);
          const cy = stringY(note.string);
          const radius = note.fret === 0 ? 6 : DOT;
          return (
            <g key={`d${i}`}>
              {note.fret === 0 ? (
                <circle cx={cx} cy={cy} r={radius} style={{ fill: 'var(--surface)', stroke: ink, strokeWidth: 1.5 }} />
              ) : (
                <circle cx={cx} cy={cy} r={radius} style={{ fill: ink, stroke: 'none' }} />
              )}
              {note.fret > 0 && note.finger !== null ? (
                <text
                  x={cx}
                  y={cy}
                  textAnchor="middle"
                  dominantBaseline="central"
                  style={{ ...TEXT, fill: 'var(--surface)' }}
                >
                  {fingerText(note.finger)}
                </text>
              ) : null}
              {note.order === undefined ? null : note.fret === 0 ? (
                // Above the ring of an open string, clear of the nut.
                <text x={cx} y={cy - radius - 5} textAnchor="middle" style={{ ...TEXT, fill: 'var(--text-secondary)' }}>
                  {note.order}
                </text>
              ) : (
                // Beside the dot, on the side away from the nut.
                <text
                  x={cx + (mirrored ? -1 : 1) * (radius * 0.7 + 3)}
                  y={cy - radius * 0.7 - 2}
                  textAnchor={mirrored ? 'end' : 'start'}
                  style={{ ...TEXT, fill: 'var(--text-secondary)' }}
                >
                  {note.order}
                </text>
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
