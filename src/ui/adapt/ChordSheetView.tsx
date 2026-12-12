// Chord sheet view (docs/SPEC.md section 6.4): lyrics with their chords, and
// the list of the chords of the piece with the best playable position, chosen
// to keep the moves from one chord to the next small.

import { useEffect, useMemo, useState } from 'react';
import { defaultPreset, instrumentKind, makeInstrument } from '../../engine/instruments';
import type { Voicing } from '../../engine/voicings';
import { exportChordSheet } from '../../formats/chord-sheet';
import type { ChordSheet, SheetChord } from '../../formats/chord-sheet';
import { exportName } from '../../formats/detect';
import { useI18n } from '../../i18n';
import { useProfile } from '../../state/profile';
import { engine } from '../../workers/client';
import { compactNotation, displayChordName, fingersUsed } from '../chords/notation';
import { ChordDiagram } from '../components/ChordDiagram';
import { Icon } from '../components/Icon';
import { download } from './exports';

function keyOf(chord: SheetChord): string {
  return `${chord.spec.root}|${chord.spec.type}|${chord.spec.bass ?? ''}`;
}

export function ChordSheetView({ sheet, name }: { sheet: ChordSheet; name: string }) {
  const { t, naming } = useI18n();
  const profile = useProfile((s) => s.profile);
  const defaultInstrument = useProfile((s) => s.defaultInstrument);
  const [positions, setPositions] = useState<Map<string, Voicing | null> | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  // Chord diagrams are drawn for a guitar: a bass profile falls back to the six string guitar.
  const instrument = useMemo(() => {
    const id = instrumentKind(defaultInstrument) === 'guitar' ? defaultInstrument : 'guitar6';
    return makeInstrument('guitar', defaultPreset(id).tuning, 0);
  }, [defaultInstrument]);

  useEffect(() => {
    let cancelled = false;
    setPositions(null);
    engine
      .chordPath({ chords: sheet.sequence.map((c) => c.spec), instrument, profile })
      .then((path) => {
        if (cancelled) return;
        // The first position found for each chord is the one shown.
        const map = new Map<string, Voicing | null>();
        sheet.sequence.forEach((chord, i) => {
          const key = keyOf(chord);
          if (!map.has(key) || (map.get(key) === null && path[i])) map.set(key, path[i] ?? null);
        });
        setPositions(map);
      })
      .catch(() => {
        if (!cancelled) setPositions(new Map());
      });
    return () => {
      cancelled = true;
    };
  }, [sheet, instrument, profile]);

  const nameOf = (chord: SheetChord): string => displayChordName(chord.spec, naming, t('adapt.sheet.major'));
  const shortName = (chord: SheetChord): string => (chord.spec.type === '' ? nameOf(chord).replace(` ${t('adapt.sheet.major')}`, '') : nameOf(chord));
  const positionOf = (chord: SheetChord): string | null => {
    const voicing = positions?.get(keyOf(chord));
    return voicing ? compactNotation(voicing.frets) : null;
  };

  const exportText = (): void => {
    download({ name: exportName(name, 'txt'), type: 'text/plain', data: exportChordSheet(sheet, shortName, positionOf, t('adapt.sheet.none')) });
  };

  return (
    <div className="stack sheet" data-testid="chord-sheet">
      <section className="card stack" aria-labelledby="sheet-chords">
        <h2 id="sheet-chords">{t('adapt.sheet.chords')}</h2>
        <p className="muted small">{t('adapt.sheet.hint')}</p>
        {positions === null ? (
          <p className="loading" role="status">
            {t('adapt.sheet.searching')}
          </p>
        ) : (
          <ul className="sheet-chords">
            {sheet.unique.map((chord) => {
              const key = keyOf(chord);
              const voicing = positions.get(key) ?? null;
              const compact = voicing ? compactNotation(voicing.frets) : t('adapt.sheet.none');
              const label = voicing
                ? t('adapt.sheet.position', { name: nameOf(chord), position: compact, fingers: fingersUsed(voicing.fingers) || '0' })
                : `${nameOf(chord)}, ${t('adapt.sheet.none')}`;
              return (
                <li key={key} className={`sheet-chord${open === key ? ' sheet-chord-open' : ''}`} id={`chord-${key}`} data-testid="sheet-chord">
                  <h3>{shortName(chord)}</h3>
                  {voicing ? (
                    <ChordDiagram
                      frets={voicing.frets}
                      fingers={voicing.fingers}
                      barre={voicing.barre}
                      frettingHand={profile.frettingHand}
                      label={label}
                      unavailable={profile.unavailable}
                    />
                  ) : null}
                  <p className="mono" data-testid="sheet-chord-position">{compact}</p>
                </li>
              );
            })}
          </ul>
        )}
        <div className="row no-print">
          <button type="button" className="btn" onClick={exportText} disabled={positions === null} data-testid="sheet-export">
            <Icon name="download" />
            {t('adapt.sheet.export')}
          </button>
          <button type="button" className="btn" onClick={() => window.print()}>
            <Icon name="print" />
            {t('adapt.sheet.print')}
          </button>
        </div>
      </section>
      <section className="card stack" aria-labelledby="sheet-lyrics">
        <h2 id="sheet-lyrics">{sheet.title || t('adapt.sheet.lyrics')}</h2>
        {sheet.artist ? <p className="muted">{sheet.artist}</p> : null}
        <div className="sheet-lines">
          {sheet.lines.map((line, index) => {
            if (line.kind === 'empty') return <div key={index} className="sheet-gap" />;
            if (line.kind === 'section') return <h3 key={index}>{line.text}</h3>;
            // Each chord sits over its syllable: the lyrics are cut at the chord columns.
            const cuts = line.chords.map((c) => Math.min(c.column, line.text.length));
            const lead = line.text.slice(0, cuts[0] ?? line.text.length);
            return (
              <p key={index} className="sheet-line">
                {lead ? <span className="sheet-seg"><span className="sheet-seg-chord" /> <span>{lead}</span></span> : null}
                {line.chords.map((chord, i) => (
                  <span key={i} className="sheet-seg">
                    <button
                      type="button"
                      className="sheet-seg-chord"
                      aria-label={t('adapt.sheet.show', { name: nameOf(chord) })}
                      onClick={() => {
                        const key = keyOf(chord);
                        setOpen(key);
                        document.getElementById(`chord-${key}`)?.scrollIntoView({ block: 'center' });
                      }}
                    >
                      {shortName(chord)}
                    </button>
                    <span>{line.text.slice(cuts[i], cuts[i + 1] ?? line.text.length) || ' '}</span>
                  </span>
                ))}
              </p>
            );
          })}
        </div>
      </section>
    </div>
  );
}
