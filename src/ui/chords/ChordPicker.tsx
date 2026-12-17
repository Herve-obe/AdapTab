// Root and type selectors of a chord (docs/SPEC.md section 8.4). The first
// chord and the second chord of a change share them.

import { useId } from 'react';
import { CHORD_TYPES, type ChordType } from '../../engine/chords';
import { useI18n } from '../../i18n';
import { rootOptionLabel } from './notation';

const FAMILIES: Array<ChordType['family']> = ['triads', 'suspended', 'sixths', 'sevenths', 'extended', 'altered'];
const PITCH_CLASSES = Array.from({ length: 12 }, (_, pc) => pc);

/** Two fields, without a wrapper: the caller lays them out. */
export function ChordPicker({
  root,
  type,
  onRoot,
  onType,
  rootTestId,
  typeTestId,
}: {
  root: number;
  type: string;
  onRoot: (root: number) => void;
  onType: (type: string) => void;
  rootTestId: string;
  typeTestId: string;
}) {
  const { t, naming } = useI18n();
  const rootId = useId();
  const typeId = useId();
  const major = t('chords.type.major');

  return (
    <>
      <div className="field">
        <label htmlFor={rootId}>{t('chords.root')}</label>
        <select
          id={rootId}
          className="select"
          data-testid={rootTestId}
          value={String(root)}
          onChange={(e) => onRoot(Number(e.target.value))}
        >
          {PITCH_CLASSES.map((pc) => (
            <option key={pc} value={String(pc)}>
              {rootOptionLabel(pc, naming)}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor={typeId}>{t('chords.type')}</label>
        <select
          id={typeId}
          className="select"
          data-testid={typeTestId}
          value={type}
          onChange={(e) => onType(e.target.value)}
        >
          {FAMILIES.map((family) => (
            <optgroup key={family} label={t(`chords.family.${family}`)}>
              {CHORD_TYPES.filter((c) => c.family === family).map((c) => (
                <option key={c.symbol} value={c.symbol}>
                  {c.symbol === '' ? major : c.symbol}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
    </>
  );
}
