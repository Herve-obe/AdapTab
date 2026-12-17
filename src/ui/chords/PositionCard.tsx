// One card per chord position (docs/SPEC.md section 8.4): diagram, difficulty,
// compact notation, listen button and text equivalent. The standard shape the
// profile cannot play is shown greyed out, next to the closest position.

import type { ChordSpec } from '../../engine/chords';
import type { Finger } from '../../engine/types';
import type { Voicing } from '../../engine/voicings';
import { useI18n } from '../../i18n';
import { ChordDiagram } from '../components/ChordDiagram';
import { Icon } from '../components/Icon';
import { compactNotation, describeVoicing, fingersUsed, stringLabels } from './notation';
import type { LabelMode } from './store';

interface SharedProps {
  voicing: Voicing;
  spec: ChordSpec;
  /** Chord name as shown in the title of the results. */
  chord: string;
  labelMode: LabelMode;
  frettingHand: 'left' | 'right';
  onListen: (pitches: number[]) => void;
}

function soundingPitches(voicing: Voicing): number[] {
  return voicing.pitches.filter((p): p is number => p !== null);
}

export function PositionCard({
  voicing,
  spec,
  chord,
  labelMode,
  frettingHand,
  onListen,
  current,
  closestToStandard,
  favourite,
  onToggleFavourite,
}: SharedProps & {
  /** False while the card still shows the answer to an earlier request. */
  current: boolean;
  closestToStandard: boolean;
  favourite: boolean;
  onToggleFavourite: () => void;
}) {
  const { t, lang, naming } = useI18n();
  const compact = compactNotation(voicing.frets);
  const name = t('chords.position', { chord, compact });

  return (
    <article
      className="card chord-card"
      data-testid={current ? 'chord-card' : undefined}
      data-fingers={fingersUsed(voicing.fingers)}
    >
      <div className="chord-card-head">
        <div className="chord-card-meta">
          <span className="chip">{t(`difficulty.${voicing.label}`)}</span>
          {voicing.inverted ? <span className="chip">{t('chords.inverted')}</span> : null}
        </div>
        <button
          type="button"
          className="btn btn-quiet btn-icon chord-star"
          aria-pressed={favourite}
          aria-label={t('chords.favourite.label', { name })}
          title={t('chords.favourite')}
          onClick={onToggleFavourite}
        >
          <Icon name="star" />
        </button>
      </div>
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
      <div className="chord-card-body">
        <p className="chord-compact" data-testid="chord-compact">
          {compact}
        </p>
        {closestToStandard ? <p className="chord-note">{t('chords.standard.closest')}</p> : null}
      </div>
      <div className="chord-card-actions">
        <button
          type="button"
          className="btn chord-listen"
          aria-label={t('chords.listen', { name })}
          onClick={() => onListen(soundingPitches(voicing))}
        >
          <Icon name="volume" />
          <span>{t('action.listen')}</span>
        </button>
      </div>
      <p className="visually-hidden" data-testid="chord-text">
        {describeVoicing(voicing, t, lang)}
      </p>
    </article>
  );
}

export function StandardCard({
  voicing,
  spec,
  chord,
  labelMode,
  frettingHand,
  onListen,
  unavailable,
}: SharedProps & {
  /** Fingers the hand profile cannot use. */
  unavailable: Finger[];
}) {
  const { t, lang, naming } = useI18n();
  const compact = compactNotation(voicing.frets);
  const name = t('chords.standard.label', { chord, compact });
  const usesUnavailable = voicing.fingers.some((f) => f !== null && unavailable.includes(f));

  return (
    <article className="card chord-card chord-card-standard" data-testid="chord-standard">
      <div className="chord-card-head">
        <p className="chord-standard-caption">{t('chords.standard.caption')}</p>
      </div>
      <div className="chord-card-diagram">
        <ChordDiagram
          frets={voicing.frets}
          fingers={voicing.fingers}
          barre={voicing.barre}
          labels={stringLabels(voicing.pitches, spec, labelMode, naming)}
          frettingHand={frettingHand}
          label={name}
          dimmed
          unavailable={unavailable}
        />
      </div>
      <div className="chord-card-body">
        <p className="chord-compact chord-compact-dimmed">{compact}</p>
        {usesUnavailable ? <p className="chord-note">{t('chords.standard.legend')}</p> : null}
      </div>
      <div className="chord-card-actions">
        <button
          type="button"
          className="btn chord-listen"
          aria-label={t('chords.listen', { name })}
          onClick={() => onListen(soundingPitches(voicing))}
        >
          <Icon name="volume" />
          <span>{t('action.listen')}</span>
        </button>
      </div>
      <p className="visually-hidden">{describeVoicing(voicing, t, lang, unavailable)}</p>
    </article>
  );
}
