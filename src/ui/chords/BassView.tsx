// Bass view of the dictionary (docs/SPEC.md section 8.5): the arpeggio of the
// chord in one position on a horizontal fretboard, then two double stops.

import { pitchClassName, type ChordSpec } from '../../engine/chords';
import type { AdaptedNote } from '../../engine/types';
import { useI18n } from '../../i18n';
import type { BassResult } from '../../workers/protocol';
import { Banner } from '../components/Banner';
import { FretboardDiagram, type FretboardNote } from '../components/FretboardDiagram';
import { Icon } from '../components/Icon';
import { intervalRole, placeDetail, prefersFlats } from './notation';

function isUnplayable(note: AdaptedNote): boolean {
  return note.change === 'unplayable' || (note.placement.fret > 0 && note.placement.finger === null);
}

export function BassView({
  data,
  spec,
  chord,
  strings,
  frettingHand,
  onListen,
}: {
  data: BassResult;
  spec: ChordSpec;
  /** Chord name as shown in the title of the results. */
  chord: string;
  strings: number;
  frettingHand: 'left' | 'right';
  onListen: (pitches: number[], melody: boolean) => void;
}) {
  const { t, lang, naming } = useI18n();
  const flats = prefersFlats(spec);

  /** "Fa, fondamentale : corde 4, case 1, index". */
  const describe = (note: AdaptedNote, rootPitch: number, flag: boolean): string => {
    const { string, fret, finger } = note.placement;
    const text = t('chords.bass.note', {
      note: pitchClassName(note.pitch, naming, flats),
      role: t(`chords.role.${intervalRole(note.pitch - rootPitch)}`),
      place: t('chords.bass.place', {
        string: t('string.n', { n: string }).toLocaleLowerCase(lang),
        detail: placeDetail(fret, finger, false, t, lang),
      }),
    });
    return flag && isUnplayable(note) ? `${text} (${t('chords.text.unplayable')})` : text;
  };
  const toDot = (note: AdaptedNote, order?: number): FretboardNote => ({
    string: note.placement.string,
    fret: note.placement.fret,
    finger: note.placement.finger,
    order,
  });

  const arpeggio = data.arpeggio.slice().sort((a, b) => a.tick - b.tick);
  if (arpeggio.length === 0) return <Banner tone="info">{t('chords.bass.empty')}</Banner>;
  const arpeggioRoot = arpeggio[0].pitch;

  return (
    <div className="bass-view">
      <section className="card bass-card" aria-labelledby="bass-arpeggio-title">
        <div className="bass-card-head">
          <h3 id="bass-arpeggio-title">{t('chords.bass.arpeggio')}</h3>
          <p className="chord-note">{t('chords.bass.arpeggio.intro')}</p>
        </div>
        <div className="bass-card-body">
          <div className="bass-diagram">
            <FretboardDiagram
              strings={strings}
              notes={arpeggio.map((n, i) => toDot(n, i + 1))}
              frettingHand={frettingHand}
              label={t('chords.bass.arpeggio.label', { chord })}
            />
          </div>
          <ol className="bass-steps" data-testid="bass-text">
            {arpeggio.map((n) => (
              <li key={n.id}>{describe(n, arpeggioRoot, true)}</li>
            ))}
          </ol>
        </div>
        {arpeggio.some(isUnplayable) ? <Banner tone="warning">{t('chords.bass.arpeggio.unplayable')}</Banner> : null}
        <div className="chord-card-actions">
          <button
            type="button"
            className="btn chord-listen"
            aria-label={t('chords.listen', { name: t('chords.bass.arpeggio.label', { chord }) })}
            onClick={() =>
              onListen(
                arpeggio.map((n) => n.pitch),
                true,
              )
            }
          >
            <Icon name="volume" />
            <span>{t('action.listen')}</span>
          </button>
        </div>
      </section>

      <section className="bass-stops" aria-labelledby="bass-stops-title">
        <h3 id="bass-stops-title">{t('chords.bass.doubleStops')}</h3>
        <ul className="bass-stops-grid">
          {data.doubleStops.map((stop) => {
            const notes = stop.notes.slice().sort((a, b) => a.pitch - b.pitch);
            const title = t(`chords.bass.${stop.kind}`);
            const label = t('chords.bass.doubleStop.label', { title, chord });
            return (
              <li key={stop.kind} className="card bass-card" data-testid="bass-double-stop">
                <h4 className="bass-stop-title">{title}</h4>
                <div className="bass-diagram">
                  <FretboardDiagram
                    strings={strings}
                    notes={notes.map((n) => toDot(n))}
                    frettingHand={frettingHand}
                    label={label}
                    dimmed={!stop.playable}
                    minFrets={4}
                  />
                </div>
                <ul className="bass-steps bass-steps-plain">
                  {notes.map((n) => (
                    <li key={n.id}>{describe(n, notes[0].pitch, false)}</li>
                  ))}
                </ul>
                {stop.playable ? null : <Banner tone="warning">{t('chords.bass.unplayable')}</Banner>}
                <div className="chord-card-actions">
                  <button
                    type="button"
                    className="btn chord-listen"
                    aria-label={t('chords.listen', { name: label })}
                    onClick={() =>
                      onListen(
                        notes.map((n) => n.pitch),
                        false,
                      )
                    }
                  >
                    <Icon name="volume" />
                    <span>{t('action.listen')}</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
