// Guitar answer of the dictionary: a grid of position cards, from the easiest
// to the hardest, and the standard shape when the profile cannot play it
// (docs/SPEC.md section 8.2, last paragraph, and 8.4).

import type { VoicingResult } from '../../engine/voicings';
import { useI18n } from '../../i18n';
import { Banner } from '../components/Banner';
import { compactNotation } from './notation';
import { PositionCard, StandardCard } from './PositionCard';
import { favouriteKey, type Favourite, type LabelMode } from './store';
import type { ChordRequest } from './useChordResults';

export function GuitarResults({
  data,
  request,
  chord,
  labelMode,
  current,
  favouriteKeys,
  onToggleFavourite,
  onListen,
}: {
  data: VoicingResult;
  /** The request this answer belongs to. */
  request: ChordRequest;
  /** Chord name as shown in the title of the results. */
  chord: string;
  labelMode: LabelMode;
  /** False while the answer belongs to an earlier request. */
  current: boolean;
  favouriteKeys: Set<string>;
  onToggleFavourite: (favourite: Favourite) => void;
  onListen: (pitches: number[]) => void;
}) {
  const { t } = useI18n();
  const { positions } = data;
  const { spec, profile } = request;
  const standard = data.standard && !data.standard.playable ? data.standard : null;
  const shared = { spec, chord, labelMode, frettingHand: profile.frettingHand, onListen };
  const standardCard = standard ? (
    <StandardCard {...shared} voicing={standard.position} unavailable={profile.unavailable} />
  ) : null;

  return (
    <>
      {positions.length === 0 ? (
        <Banner tone="info">
          <p>{t('chords.empty')}</p>
          <p className="muted">
            {request.inversions || spec.bass !== undefined ? t('chords.empty.hint.tuning') : t('chords.empty.hint')}
          </p>
        </Banner>
      ) : null}
      <ul className="chord-grid">
        {positions.map((voicing, i) => {
          const favourite: Favourite = {
            tuning: request.tuningId,
            root: spec.root,
            type: spec.type,
            bass: spec.bass ?? null,
            inversions: voicing.inverted,
            frets: voicing.frets,
          };
          const paired = standard !== null && standard.closest === i;
          return (
            <li key={compactNotation(voicing.frets)} className={paired ? 'chord-cell chord-cell-pair' : 'chord-cell'}>
              <PositionCard
                {...shared}
                voicing={voicing}
                current={current}
                closestToStandard={paired}
                favourite={favouriteKeys.has(favouriteKey(favourite))}
                onToggleFavourite={() => onToggleFavourite(favourite)}
              />
              {paired ? standardCard : null}
            </li>
          );
        })}
        {positions.length === 0 && standardCard ? <li className="chord-cell">{standardCard}</li> : null}
      </ul>
    </>
  );
}
