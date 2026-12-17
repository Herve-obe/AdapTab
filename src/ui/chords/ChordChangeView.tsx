// Change between two chords (docs/SPEC.md section 8.4, priority 2): the best
// pair of positions for the hand profile, side by side, with the transition
// cost of the engine (5.6), its level and what moves. The pair and the cost
// come from the engine worker; this view only words them.

import { useId } from 'react';
import type { ChordChange, FingerMoveKind } from '../../engine/chord-change';
import type { ChordSpec } from '../../engine/chords';
import type { Voicing } from '../../engine/voicings';
import { WEIGHTS } from '../../engine/weights';
import { useI18n, type MessageKey } from '../../i18n';
import { Banner } from '../components/Banner';
import { ChordDiagram } from '../components/ChordDiagram';
import { Icon } from '../components/Icon';
import { compactNotation, describeVoicing, displayChordName, fingersUsed, stringLabels } from './notation';
import type { LabelMode } from './store';
import type { ChangeRequest, ChangeResults } from './useChordChange';
import { useLingering } from './useChordResults';

/** Rows of the list of moves, in the order a player reads them. */
const KINDS: FingerMoveKind[] = ['kept', 'slide', 'roll', 'jump', 'placed', 'lifted'];

function Step({
  index,
  voicing,
  spec,
  chord,
  labelMode,
  frettingHand,
  onListen,
}: {
  index: number;
  voicing: Voicing;
  spec: ChordSpec;
  chord: string;
  labelMode: LabelMode;
  frettingHand: 'left' | 'right';
  onListen: (pitches: number[]) => void;
}) {
  const { t, lang, naming } = useI18n();
  const compact = compactNotation(voicing.frets);
  const name = t('chords.position', { chord, compact });

  return (
    <li className="change-step" data-testid="change-step" data-fingers={fingersUsed(voicing.fingers)}>
      <h3 className="change-step-title">{t('chords.change.step', { n: index + 1, chord })}</h3>
      <div className="chord-card-diagram">
        <ChordDiagram
          frets={voicing.frets}
          fingers={voicing.fingers}
          barre={voicing.barre}
          labels={stringLabels(voicing.pitches, spec, labelMode, naming)}
          frettingHand={frettingHand}
          label={name}
        />
      </div>
      <p className="chord-compact" data-testid="change-compact">
        {compact}
      </p>
      <button
        type="button"
        className="btn chord-listen"
        aria-label={t('chords.listen', { name })}
        onClick={() => onListen(voicing.pitches.filter((p): p is number => p !== null))}
      >
        <Icon name="volume" />
        <span>{t('action.listen')}</span>
      </button>
      <p className="visually-hidden" data-testid="change-text">
        {describeVoicing(voicing, t, lang)}
      </p>
    </li>
  );
}

function Summary({ change }: { change: ChordChange }) {
  const { t, lang, n } = useI18n();
  const shift = Math.abs(change.shiftFrets);
  let hand: string;
  if (shift === 0) hand = t('chords.change.hand.stays');
  else {
    const way = change.shiftFrets > 0 ? 'up' : 'down';
    hand = shift === 1 ? t(`chords.change.hand.${way}.one`) : t(`chords.change.hand.${way}.many`, { n: shift });
  }
  const fingersOf = (kind: FingerMoveKind): string =>
    change.fingers
      .filter((m) => m.kind === kind)
      .map((m) => t(`finger.${m.finger}`).toLocaleLowerCase(lang))
      .join(', ');

  return (
    <div className="change-summary">
      <p className="change-cost" data-testid="change-cost" data-level={change.label}>
        <span className="change-cost-label">{t('chords.change.cost')}</span>
        <strong className="change-cost-value">{n(change.cost, 1)}</strong>
        <span className="chip">{t(`difficulty.${change.label}`)}</span>
      </p>
      <div className="change-moves-block">
        <h3 className="change-moves-title">
          {t('chords.change.moves')}
        </h3>
        <dl className="change-moves" data-testid="change-moves">
          <div>
            <dt>{t('chords.change.hand')}</dt>
            <dd>{hand}</dd>
          </div>
          {KINDS.map((kind) => {
            const fingers = fingersOf(kind);
            // The fingers that stay are always told, even when there is none.
            if (fingers === '' && kind !== 'kept') return null;
            return (
              <div key={kind}>
                <dt>{t(`chords.change.kind.${kind}` as MessageKey)}</dt>
                <dd>{fingers === '' ? t('chords.change.kind.kept.none') : fingers}</dd>
              </div>
            );
          })}
        </dl>
      </div>
      <p className="field-hint">
        {t('chords.change.scale', {
          easy: n(WEIGHTS.chordChangeEasyBelow),
          hard: n(WEIGHTS.chordChangeHardAbove),
        })}
      </p>
    </div>
  );
}

export function ChordChangeView({
  request,
  results,
  labelMode,
  onListen,
}: {
  /** The change the selectors ask for. */
  request: ChangeRequest;
  results: ChangeResults;
  labelMode: LabelMode;
  onListen: (pitches: number[]) => void;
}) {
  const { t, naming } = useI18n();
  const titleId = useId();
  const { outcome, busy, retry } = results;
  const slow = useLingering(busy, 180);
  // Title, diagrams and cost are drawn from the last answer, so that they
  // always describe the same two chords.
  const shown = outcome?.request ?? request;
  const major = t('chords.type.major');
  const first = displayChordName(shown.first, naming, major);
  const second = displayChordName(shown.second, naming, major);
  const data = outcome?.kind === 'done' ? outcome.data : null;

  return (
    <section className="chords-change" aria-labelledby={titleId} data-testid="chord-change">
      <div className="chords-results-head">
        <h2 id={titleId}>{t('chords.change.title', { from: first, to: second })}</h2>
        <p className="chords-status" role="status">
          {outcome === null || (busy && slow) ? t('chords.change.loading') : t('chords.change.intro')}
        </p>
      </div>

      {outcome === null ? null : (
        <div className={busy ? 'chords-answer is-stale' : 'chords-answer'} aria-busy={busy} inert={busy}>
          {outcome.kind === 'error' ? (
            <Banner tone="danger" live>
              <div className="stack">
                <p>{t('chords.change.error')}</p>
                <div>
                  <button type="button" className="btn" onClick={retry}>
                    {t('action.retry')}
                  </button>
                </div>
              </div>
            </Banner>
          ) : null}

          {data && (!data.from || !data.to || !data.change) ? (
            <Banner tone="info">
              <p>{t('chords.change.empty', { chord: data.from ? second : first })}</p>
            </Banner>
          ) : null}

          {data && data.from && data.to && data.change ? (
            <div className="card change-card">
              <div className="change-layout">
                <ol className="change-pair">
                  <Step
                    index={0}
                    voicing={data.from}
                    spec={shown.first}
                    chord={first}
                    labelMode={labelMode}
                    frettingHand={shown.profile.frettingHand}
                    onListen={onListen}
                  />
                  <Step
                    index={1}
                    voicing={data.to}
                    spec={shown.second}
                    chord={second}
                    labelMode={labelMode}
                    frettingHand={shown.profile.frettingHand}
                    onListen={onListen}
                  />
                </ol>
                <Summary change={data.change} />
              </div>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
