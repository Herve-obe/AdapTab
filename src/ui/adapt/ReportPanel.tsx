// Adaptation report (4.2, point 5) and legend of the marking (10.4). The
// report is also the text equivalent of the marking drawn on the score.

import { useMemo } from 'react';
import type { AdaptationResult, ChangeKind } from '../../engine/types';
import { useI18n } from '../../i18n';
import type { MessageKey } from '../../i18n';
import { Banner } from '../components/Banner';
import { getDocs, useAdapt } from './store';

const KINDS: ChangeKind[] = ['refingered', 'moved', 'octave', 'removed', 'legatoRemoved', 'unplayable'];

const KIND_LABEL: Record<ChangeKind, MessageKey> = {
  refingered: 'adapt.kind.refingered',
  moved: 'adapt.kind.moved',
  octave: 'adapt.kind.octave',
  removed: 'adapt.kind.removed',
  legatoRemoved: 'adapt.kind.legatoRemoved',
  unplayable: 'adapt.kind.unplayable',
};

const LEGEND: Record<ChangeKind, MessageKey> = {
  refingered: 'adapt.legend.refingered',
  moved: 'adapt.legend.moved',
  octave: 'adapt.legend.octave',
  removed: 'adapt.legend.removed',
  legatoRemoved: 'adapt.legend.legatoRemoved',
  unplayable: 'adapt.legend.unplayable',
};

function average(values: number[]): number {
  return values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length;
}

function barOf(tick: number, starts: number[]): number {
  let bar = 0;
  for (let i = 0; i < starts.length; i++) {
    if (starts[i] > tick) break;
    bar = i;
  }
  return bar;
}

/** Changes of every bar, for the text list. */
function changesByBar(result: AdaptationResult, starts: number[]): Array<{ bar: number; counts: Partial<Record<ChangeKind, number>> }> {
  const map = new Map<number, Partial<Record<ChangeKind, number>>>();
  const add = (tick: number, kind: ChangeKind): void => {
    const bar = barOf(tick, starts);
    const counts = map.get(bar) ?? {};
    counts[kind] = (counts[kind] ?? 0) + 1;
    map.set(bar, counts);
  };
  for (const note of result.notes) if (note.change) add(note.tick, note.change);
  for (const note of result.removed) add(note.tick, 'removed');
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([bar, counts]) => ({ bar, counts }));
}

export function Legend({ marks }: { marks: boolean }) {
  const { t } = useI18n();
  const hasLocks = useAdapt((s) => Object.keys(s.locks).length > 0);
  // Without the change marks, only the finger numbers are left to explain.
  if (!marks) {
    return (
      <section className="legend" aria-label={t('adapt.legend.title')} data-testid="legend">
        <p className="muted small">{t('adapt.legend.fingers')}</p>
        {hasLocks ? <p className="muted small">{t('adapt.legend.locked')}</p> : null}
      </section>
    );
  }
  return (
    <section className="legend" aria-labelledby="legend-title" data-testid="legend">
      <h3 id="legend-title">{t('adapt.legend.title')}</h3>
      <ul className="legend-list">
        {KINDS.map((kind) => (
          <li key={kind}>
            <span className={`legend-mark legend-${kind}`} aria-hidden="true">
              {kind === 'refingered' ? '1' : kind === 'moved' ? '5' : kind === 'octave' ? '8' : kind === 'removed' ? '−' : kind === 'legatoRemoved' ? '×' : '!'}
            </span>
            {t(LEGEND[kind])}
          </li>
        ))}
      </ul>
      <p className="muted small">{t('adapt.legend.fingers')}</p>
      {hasLocks ? <p className="muted small">{t('adapt.legend.locked')}</p> : null}
    </section>
  );
}

export function ReportPanel() {
  const { t, n } = useI18n();
  const result = useAdapt((s) => s.result);
  const goToBar = useAdapt((s) => s.goToBar);
  const revision = useAdapt((s) => s.revision);
  const byBar = useMemo(() => {
    const starts = getDocs()?.extract?.context.barStarts ?? [];
    return result ? changesByBar(result, starts) : [];
    // The bar starts change with the revision.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, revision]);
  if (!result) return null;
  const { counts } = result.report;
  const simplified = counts.octave + counts.removed + counts.legatoRemoved;
  const total = counts.refingered + counts.moved + simplified + counts.unplayable;
  const percent = (ratio: number): string => t('adapt.player.percent', { percent: Math.round(ratio * 100) });

  return (
    <section className="card stack report" aria-labelledby="report-title" data-testid="report">
      <h2 id="report-title">{t('adapt.report.title')}</h2>
      {counts.unplayable > 0 ? (
        <Banner tone="warning">{t('adapt.report.someUnplayable')}</Banner>
      ) : (
        <Banner tone="success">{total === 0 ? t('adapt.report.nothing') : t('adapt.report.allPlayable')}</Banner>
      )}
      <dl className="report-counts">
        <div>
          <dt>{t('adapt.report.refingered')}</dt>
          <dd className="mono" data-testid="count-refingered">{counts.refingered}</dd>
        </div>
        <div>
          <dt>{t('adapt.report.moved')}</dt>
          <dd className="mono" data-testid="count-moved">{counts.moved}</dd>
        </div>
        <div>
          <dt>{t('adapt.report.simplified')}</dt>
          <dd className="mono" data-testid="count-simplified">{simplified}</dd>
        </div>
        <div>
          <dt>{t('adapt.report.unplayable')}</dt>
          <dd className="mono" data-testid="count-unplayable">{counts.unplayable}</dd>
        </div>
      </dl>
      {simplified > 0 ? (
        <p className="muted small">{t('adapt.report.simplifiedDetail', { octave: counts.octave, removed: counts.removed, legato: counts.legatoRemoved })}</p>
      ) : null}
      <dl className="report-lines">
        <div>
          <dt>{t('adapt.report.difficulty')}</dt>
          <dd>
            {t('adapt.report.before')} : <span className="mono">{t('adapt.report.outOfTen', { value: n(average(result.report.difficultyByBarBefore), 1) })}</span>
            {' · '}
            {t('adapt.report.after')} : <span className="mono">{t('adapt.report.outOfTen', { value: n(average(result.report.difficultyByBar), 1) })}</span>
          </dd>
        </div>
        <div>
          <dt>{t('adapt.report.playable')}</dt>
          <dd>
            {t('adapt.report.before')} : <span className="mono">{percent(result.report.playableBarsBefore)}</span>
            {' · '}
            {t('adapt.report.after')} : <span className="mono">{percent(result.report.playableBarsAfter)}</span>
          </dd>
        </div>
      </dl>
      <div className="stack" style={{ gap: 'var(--space-2)' }}>
        <h3>{t('adapt.report.flagged')}</h3>
        {result.report.flaggedBars.length === 0 ? (
          <p className="muted">{t('adapt.report.flaggedNone')}</p>
        ) : (
          <ul className="flagged-list no-print">
            {result.report.flaggedBars.map((bar) => (
              <li key={bar}>
                <button type="button" className="btn btn-quiet" onClick={() => goToBar(bar)}>
                  {t('adapt.report.bar', { number: bar + 1 })}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {byBar.length > 0 ? (
        <details className="report-details">
          <summary>{t('adapt.report.byBar')}</summary>
          <ul>
            {byBar.map(({ bar, counts: c }) => (
              <li key={bar}>
                {t('adapt.report.bar', { number: bar + 1 })} :{' '}
                {KINDS.filter((k) => c[k])
                  .map((k) => `${c[k]} ${t(KIND_LABEL[k])}`)
                  .join(', ')}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
