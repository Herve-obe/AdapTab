// Short list of the favourite positions, at the top of the chords tab
// (docs/SPEC.md section 8.4, priority 2). A favourite brings its chord, its
// instrument and its tuning back; the star of its card is then pressed.

import { useId } from 'react';
import type { ChordSpec } from '../../engine/chords';
import { TUNING_PRESETS, defaultPreset } from '../../engine/instruments';
import { useI18n, type MessageKey } from '../../i18n';
import { Icon } from '../components/Icon';
import { compactNotation, displayChordName } from './notation';
import { favouriteKey, type Favourite } from './store';

export function FavouritesList({
  favourites,
  onShow,
  onRemove,
}: {
  favourites: Favourite[];
  onShow: (favourite: Favourite) => void;
  onRemove: (key: string) => void;
}) {
  const { t, naming } = useI18n();
  const titleId = useId();
  if (favourites.length === 0) return null;

  return (
    <section className="chords-favourites" aria-labelledby={titleId}>
      <h2 id={titleId}>{t('chords.favourites.title')}</h2>
      <ul className="favourites-list">
        {favourites.map((favourite) => {
          const key = favouriteKey(favourite);
          const spec: ChordSpec =
            favourite.bass === null
              ? { root: favourite.root, type: favourite.type }
              : { root: favourite.root, type: favourite.type, bass: favourite.bass };
          const chord = displayChordName(spec, naming, t('chords.type.major'));
          const compact = compactNotation(favourite.frets);
          const tuning = TUNING_PRESETS.find((p) => p.id === favourite.tuning);
          return (
            <li key={key} className="favourite" data-testid="chord-favourite">
              <button type="button" className="btn favourite-show" onClick={() => onShow(favourite)}>
                <span className="visually-hidden">{t('chords.favourites.show')} </span>
                <span>{chord} </span>
                <span className="favourite-compact">{compact} </span>
                {tuning && tuning.id !== defaultPreset(tuning.instrument).id ? (
                  <span className="favourite-tuning">{t(`tuning.${tuning.id}` as MessageKey)}</span>
                ) : null}
              </button>
              <button
                type="button"
                className="btn btn-quiet btn-icon"
                aria-label={t('chords.favourites.remove', { name: t('chords.position', { chord, compact }) })}
                onClick={() => onRemove(key)}
              >
                <Icon name="close" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
