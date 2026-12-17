// Input level meter in peak dBFS (docs/SPEC.md section 7.5): advised zone from
// -18 to -6 dBFS, clipping alert from -1 dBFS. The state is also given in words.
// Styles: the `.level-meter` rules of `src/ui/tuner/tuner.css`.

import { ADVISED_PEAK_MAX_DBFS, ADVISED_PEAK_MIN_DBFS, CLIP_DBFS } from '../../audio/tuner-core';

/** Ends of the scale. */
export const LEVEL_MIN_DBFS = -60;
export const LEVEL_MAX_DBFS = 0;

export type LevelZone = 'off' | 'none' | 'low' | 'good' | 'high' | 'clip';

/** Zone of a peak level; `clipping` lets the caller hold the alert for a moment. */
export function levelZone(peakDb: number | null, clipping = false): LevelZone {
  if (peakDb === null) return 'off';
  if (clipping || peakDb >= CLIP_DBFS) return 'clip';
  if (!Number.isFinite(peakDb) || peakDb <= LEVEL_MIN_DBFS) return 'none';
  if (peakDb < ADVISED_PEAK_MIN_DBFS) return 'low';
  if (peakDb <= ADVISED_PEAK_MAX_DBFS) return 'good';
  return 'high';
}

function position(db: number): number {
  const clamped = Math.max(LEVEL_MIN_DBFS, Math.min(LEVEL_MAX_DBFS, db));
  return ((clamped - LEVEL_MIN_DBFS) / (LEVEL_MAX_DBFS - LEVEL_MIN_DBFS)) * 100;
}

const SCALE = [LEVEL_MIN_DBFS, -40, ADVISED_PEAK_MIN_DBFS, ADVISED_PEAK_MAX_DBFS, LEVEL_MAX_DBFS];

export function LevelMeter({
  peakDb,
  clipping = false,
  label,
  valueText,
  zoneLabel,
}: {
  /** Peak level in dBFS; null when nothing is measured. */
  peakDb: number | null;
  /** Holds the clipping alert even when the current peak is lower. */
  clipping?: boolean;
  /** Name of the meter. */
  label: string;
  /** Level and state in words, shown next to the name and read by screen readers. */
  valueText: string;
  /** Text equivalent of the advised zone drawn on the scale. */
  zoneLabel: string;
}) {
  const zone = levelZone(peakDb, clipping);
  const shown = peakDb === null || !Number.isFinite(peakDb) ? LEVEL_MIN_DBFS : peakDb;
  const now = Math.max(LEVEL_MIN_DBFS, Math.min(LEVEL_MAX_DBFS, Math.round(shown)));
  return (
    <div className={`level-meter level-meter-is-${zone}`}>
      <div className="level-meter-head">
        <span className="field-label">{label}</span>
        <span className="level-meter-value">{valueText}</span>
      </div>
      <div
        className="level-meter-track"
        role="meter"
        aria-label={label}
        aria-valuemin={LEVEL_MIN_DBFS}
        aria-valuemax={LEVEL_MAX_DBFS}
        aria-valuenow={now}
        aria-valuetext={valueText}
      >
        <div className="level-meter-fill" style={{ width: `${position(shown)}%` }} />
        <div
          className="level-meter-zone"
          style={{
            left: `${position(ADVISED_PEAK_MIN_DBFS)}%`,
            width: `${position(ADVISED_PEAK_MAX_DBFS) - position(ADVISED_PEAK_MIN_DBFS)}%`,
          }}
        />
        <div className="level-meter-limit" style={{ left: `${position(CLIP_DBFS)}%` }} />
      </div>
      <div className="level-meter-scale" aria-hidden="true">
        {SCALE.map((db) => (
          <span key={db} style={{ left: `${position(db)}%` }}>
            {db < 0 ? `−${-db}` : db}
          </span>
        ))}
      </div>
      <span className="visually-hidden">{zoneLabel}</span>
    </div>
  );
}
