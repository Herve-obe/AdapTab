// Other placements of one note (docs/SPEC.md section 4.2, priority 2): the
// user picks a note, in the score or in the two lists below, sees every string
// and fret that sounds it, chooses one with a finger, and the engine computes
// the rest of the piece again around that locked placement.

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { alternativePlacements, availableFingers, midiNoteName } from '../../engine';
import type { AdaptedNote, Finger } from '../../engine/types';
import { useI18n } from '../../i18n';
import type { MessageKey } from '../../i18n';
import { useProfile } from '../../state/profile';
import { Icon } from '../components/Icon';
import { SelectField } from '../components/SelectField';
import { getDocs, useAdapt } from './store';

const FINGER_NAME: Record<Finger, MessageKey> = {
  0: 'finger.0',
  1: 'finger.1',
  2: 'finger.2',
  3: 'finger.3',
  4: 'finger.4',
};

/** Bar index of an engine note identifier (`bar.voice.beat.note`). */
export function barOfNoteId(id: string): number {
  return Number(id.slice(0, id.indexOf('.'))) || 0;
}

function placementKey(string: number, fret: number): string {
  return `${string}:${fret}`;
}

export function PlacementPanel() {
  const { t, naming } = useI18n();
  const result = useAdapt((s) => s.result);
  const revision = useAdapt((s) => s.revision);
  const locks = useAdapt((s) => s.locks);
  const selected = useAdapt((s) => s.selectedNote);
  const computing = useAdapt((s) => s.computing);
  const selectNote = useAdapt((s) => s.selectNote);
  const lockNote = useAdapt((s) => s.lockNote);
  const unlockNote = useAdapt((s) => s.unlockNote);
  const clearLocks = useAdapt((s) => s.clearLocks);
  const profile = useProfile((s) => s.profile);
  const groupName = useId();
  const sectionRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Notes of the adapted piece, by bar, in playing order.
  const byBar = useMemo(() => {
    const map = new Map<number, AdaptedNote[]>();
    for (const note of result?.notes ?? []) {
      const bar = barOfNoteId(note.id);
      const list = map.get(bar);
      if (list) list.push(note);
      else map.set(bar, [note]);
    }
    for (const list of map.values()) list.sort((a, b) => a.tick - b.tick || a.placement.string - b.placement.string);
    return map;
  }, [result]);
  const bars = useMemo(() => [...byBar.keys()].sort((a, b) => a - b), [byBar]);

  const note = selected ? (result?.notes.find((n) => n.id === selected.id) ?? null) : null;
  const [bar, setBar] = useState<number>(bars[0] ?? 0);
  const shownBar = note ? barOfNoteId(note.id) : bars.includes(bar) ? bar : (bars[0] ?? 0);

  // The pitch asked by the file: an octave change of the engine does not move the choices.
  const options = useMemo(() => {
    const docs = getDocs();
    if (!note || !docs?.extract) return [];
    const source = docs.extract.notes.find((n) => n.id === note.id) ?? note;
    return alternativePlacements(source, docs.extract.instrument);
    // The extract changes with the revision.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note, revision]);

  const lock = note ? locks[note.id] : undefined;
  const currentKey = note ? placementKey(note.placement.string, note.placement.fret) : '';
  const [choice, setChoice] = useState(currentKey);
  const [finger, setFinger] = useState<'auto' | `${Finger}`>('auto');
  useEffect(() => {
    setChoice(currentKey);
    setFinger(lock && lock.finger !== null ? (String(lock.finger) as `${Finger}`) : 'auto');
    // A new note, or a new result for the same note, resets the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id, currentKey]);

  // A note picked in the score brings the panel into view and takes the focus.
  useEffect(() => {
    if (!selected?.fromScore) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    sectionRef.current?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    headingRef.current?.focus({ preventScroll: true });
  }, [selected?.nonce, selected?.fromScore]);

  if (!result || bars.length === 0) return null;

  const fingers = availableFingers(profile);
  const chosen = options.find((o) => placementKey(o.string, o.fret) === choice) ?? null;
  const lockCount = Object.keys(locks).length;
  const noteLabel = (n: AdaptedNote, index: number): string =>
    t('adapt.place.noteOption', {
      index: index + 1,
      name: midiNoteName(n.pitch, naming),
      string: n.placement.string,
      fret: n.placement.fret,
    }) + (locks[n.id] ? ` (${t('adapt.place.lockedShort')})` : '');

  const original = note ? getDocs()?.extract?.notes.find((n) => n.id === note.id) : undefined;
  const optionLabel = (string: number, fret: number): string => {
    const tags: string[] = [];
    if (note && note.placement.string === string && note.placement.fret === fret) tags.push(t('adapt.place.current'));
    if (original && original.string === string && original.fret === fret) tags.push(t('adapt.place.original'));
    const base = fret === 0 ? t('adapt.place.open', { string }) : t('adapt.place.option', { string, fret });
    return tags.length > 0 ? `${base} (${tags.join(', ')})` : base;
  };

  return (
    <section className="card stack placement no-print" aria-labelledby="placement-title" ref={sectionRef} data-testid="placement">
      <h2 id="placement-title" ref={headingRef} tabIndex={-1}>
        {t('adapt.place.title')}
      </h2>
      <p className="muted">{t('adapt.place.intro')}</p>
      <div className="row placement-pick">
        <SelectField
          label={t('adapt.place.bar')}
          value={String(shownBar)}
          options={bars.map((index) => ({ value: String(index), label: t('adapt.report.bar', { number: index + 1 }) }))}
          onChange={(value) => {
            setBar(Number(value));
            selectNote(null);
          }}
        />
        <SelectField
          label={t('adapt.place.note')}
          value={note ? note.id : ''}
          options={[
            { value: '', label: t('adapt.place.none') },
            ...(byBar.get(shownBar) ?? []).map((n, index) => ({ value: n.id, label: noteLabel(n, index) })),
          ]}
          onChange={(value) => selectNote(value === '' ? null : value)}
        />
      </div>

      {note ? (
        <>
          <fieldset className="placement-options">
            <legend>{t('adapt.place.options')}</legend>
            {options.map((o) => {
              const key = placementKey(o.string, o.fret);
              return (
                <label key={key} className="placement-option">
                  <input
                    type="radio"
                    name={groupName}
                    value={key}
                    checked={choice === key}
                    onChange={() => setChoice(key)}
                    data-testid="placement-option"
                  />
                  <span>{optionLabel(o.string, o.fret)}</span>
                </label>
              );
            })}
          </fieldset>
          {options.length <= 1 ? <p className="muted">{t('adapt.place.single')}</p> : null}
          {chosen && chosen.fret > 0 ? (
            <SelectField
              label={t('adapt.place.finger')}
              value={finger}
              options={[
                { value: 'auto', label: t('adapt.place.finger.auto') },
                ...fingers.map((f) => ({ value: String(f), label: `${f}, ${t(FINGER_NAME[f])}` })),
              ]}
              onChange={(value) => setFinger(value as 'auto' | `${Finger}`)}
            />
          ) : null}
          <div className="row">
            <button
              type="button"
              className="btn btn-primary"
              disabled={!chosen || computing}
              data-testid="placement-lock"
              onClick={() => {
                if (!chosen) return;
                lockNote(note.id, {
                  string: chosen.string,
                  fret: chosen.fret,
                  finger: chosen.fret === 0 || finger === 'auto' ? null : (Number(finger) as Finger),
                  barre: false,
                });
              }}
            >
              <Icon name="lock" />
              {t('adapt.place.lock')}
            </button>
            {lock ? (
              <button type="button" className="btn" disabled={computing} onClick={() => unlockNote(note.id)} data-testid="placement-unlock">
                <Icon name="unlock" />
                {t('adapt.place.unlock')}
              </button>
            ) : null}
          </div>
        </>
      ) : null}

      <p role="status" className="muted" data-testid="placement-count">
        {lockCount > 0 ? t('adapt.place.count', { count: lockCount }) : t('adapt.place.countNone')}
      </p>
      {lockCount > 0 ? (
        <div className="row">
          <button type="button" className="btn btn-quiet" disabled={computing} onClick={clearLocks}>
            <Icon name="unlock" />
            {t('adapt.place.clear')}
          </button>
        </div>
      ) : null}
    </section>
  );
}
