// One alphaTab view of the piece, original or adapted, with the marking layer
// drawn over it (docs/SPEC.md section 10.4): alphaTab colours the changed
// notes, and shapes placed with its bounds table keep the marking readable
// without the colour. The finger numbers are drawn by the same layer.

import type * as alphaTab from '@coderline/alphatab';
import { useEffect, useRef } from 'react';
import type { ChangeKind } from '../../engine/types';
import { displaySettings, staveProfile, applyThemeColours } from './alphatab';
import { getDocs, useAdapt } from './store';

const SVG = 'http://www.w3.org/2000/svg';

function el(name: string, attrs: Record<string, string | number>, text?: string): SVGElement {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Shape of one change kind around a note. */
function changeShape(kind: ChangeKind, b: Box): SVGElement[] {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const r = Math.max(b.w, b.h) / 2 + 4;
  const cls = `mk mk-${kind}`;
  if (kind === 'moved') {
    return [el('path', { class: cls, d: `M${cx} ${cy - r - 2}L${cx + r + 2} ${cy}L${cx} ${cy + r + 2}L${cx - r - 2} ${cy}Z` })];
  }
  if (kind === 'octave') {
    return [el('text', { class: `${cls} mk-text`, x: b.x - 7, y: b.y + 1, 'text-anchor': 'middle' }, '8')];
  }
  if (kind === 'legatoRemoved') {
    const x = b.x - 8;
    return [el('path', { class: cls, d: `M${x - 3} ${cy - 3}L${x + 3} ${cy + 3}M${x + 3} ${cy - 3}L${x - 3} ${cy + 3}` })];
  }
  if (kind === 'unplayable') {
    const tx = b.x + b.w + 9;
    const ty = b.y - 3;
    return [
      el('rect', { class: cls, x: b.x - 3, y: b.y - 3, width: b.w + 6, height: b.h + 6, rx: 2 }),
      el('path', { class: cls, d: `M${tx} ${ty - 6}L${tx + 6} ${ty + 5}L${tx - 6} ${ty + 5}Z` }),
      el('path', { class: cls, d: `M${tx} ${ty - 2}L${tx} ${ty + 1.5}M${tx} ${ty + 3.3}L${tx} ${ty + 3.4}` }),
    ];
  }
  return [];
}

export function ScoreView({
  which,
  withPlayer,
  label,
  onApi,
}: {
  which: 'original' | 'adapted';
  withPlayer: boolean;
  label: string;
  onApi?: (api: alphaTab.AlphaTabApi | null) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<SVGSVGElement>(null);
  const apiRef = useRef<alphaTab.AlphaTabApi | null>(null);
  const revision = useAdapt((s) => s.revision);
  const layout = useAdapt((s) => s.layout);
  const marking = useAdapt((s) => s.marking);
  const focusBar = useAdapt((s) => s.focusBar);
  const locks = useAdapt((s) => s.locks);
  const selectedId = useAdapt((s) => s.selectedNote?.id ?? null);
  const stateRef = useRef({ which, marking, layout });
  stateRef.current = { which, marking, layout };

  // Draws fingers and change shapes from the bounds table of the last render.
  const draw = (): void => {
    const api = apiRef.current;
    const overlay = overlayRef.current;
    const host = hostRef.current;
    const docs = getDocs();
    if (!api || !overlay || !host || !docs) return;
    overlay.replaceChildren();
    const lookup = api.boundsLookup;
    if (!lookup) return;
    overlay.setAttribute('width', String(host.scrollWidth));
    overlay.setAttribute('height', String(host.scrollHeight));
    const adapted = stateRef.current.which === 'adapted';
    const showMarks = stateRef.current.marking;
    const changes = adapted ? docs.applied?.changes : undefined;
    const engineIds = adapted ? docs.applied?.engineIds : undefined;
    const { locks: locked, selectedNote } = useAdapt.getState();
    const nodes: SVGElement[] = [];
    const hits: SVGElement[] = [];
    for (const system of lookup.staffSystems) {
      for (const masterBar of system.bars) {
        masterBar.bars.forEach((bar, staffIndex) => {
          // With score and tablature together, fingers go on the tablature (the last staff).
          const fingersHere = staffIndex === masterBar.bars.length - 1;
          for (const beat of bar.beats) {
            const path = `${beat.beat.voice.bar.index}.${beat.beat.voice.index}.${beat.beat.index}`;
            if (adapted && showMarks && fingersHere && docs.removedBeats.has(path)) {
              const x = beat.onNotesX || beat.visualBounds.x + beat.visualBounds.w / 2;
              const y = bar.visualBounds.y - 6;
              nodes.push(el('path', { class: 'mk mk-removed', d: `M${x - 6} ${y}L${x + 6} ${y}` }));
            }
            for (const noteBounds of beat.notes ?? []) {
              const b = noteBounds.noteHeadBounds;
              const note = noteBounds.note;
              const kind = changes?.get(note.id);
              if (showMarks && kind) nodes.push(...changeShape(kind, b));
              if (showMarks && !adapted && docs.removedInOriginal.has(note.id)) {
                const y = b.y + b.h / 2;
                nodes.push(el('path', { class: 'mk mk-removed', d: `M${b.x - 4} ${y}L${b.x + b.w + 4} ${y}` }));
              }
              const engineId = engineIds?.get(note.id);
              if (engineId !== undefined && fingersHere) {
                const cx = b.x + b.w / 2;
                const cy = b.y + b.h / 2;
                if (selectedNote?.id === engineId) nodes.push(el('circle', { class: 'mk mk-selected', cx, cy, r: Math.max(b.w, b.h) / 2 + 7 }));
                if (locked[engineId]) {
                  // Small padlock under the note: a locked placement stays readable without colour.
                  const lx = cx - 4;
                  const ly = b.y + b.h + 5;
                  nodes.push(
                    el('rect', { class: 'mk mk-locked mk-locked-body', x: lx, y: ly, width: 8, height: 6, rx: 1 }),
                    el('path', { class: 'mk mk-locked', d: `M${lx + 1.5} ${ly}v-2a2.5 2.5 0 0 1 5 0v2` }),
                  );
                }
                // Touch target of the note (4.2, priority 2); the lists of the panel do the same with the keyboard.
                hits.push(el('rect', { class: 'mk-hit', x: cx - 12, y: cy - 12, width: 24, height: 24, 'data-note': engineId }));
              }
              const finger = note.leftHandFinger;
              if (fingersHere && finger >= 0 && finger <= 4) {
                const fx = b.x + b.w + 6;
                const fy = b.y + 2;
                if (showMarks && kind === 'refingered') nodes.push(el('circle', { class: 'mk mk-refingered', cx: fx, cy: fy - 4.5, r: 7.5 }));
                nodes.push(
                  el('text', { class: `mk-finger${showMarks && kind === 'refingered' ? ' mk-finger-changed' : ''}`, x: fx, y: fy, 'text-anchor': 'middle' }, finger === 0 ? 'T' : String(finger)),
                );
              }
            }
          }
        });
      }
    }
    overlay.append(...nodes, ...hits);
  };
  const drawRef = useRef(draw);
  drawRef.current = draw;

  // One alphaTab instance per view, created once.
  useEffect(() => {
    const host = hostRef.current;
    const docs = getDocs();
    if (!host || !docs) return undefined;
    const settings = displaySettings(docs.at, stateRef.current.layout, withPlayer, useAdapt.getState().source?.rhythmUnknown ?? false);
    const api = new docs.at.AlphaTabApi(host, settings);
    apiRef.current = api;
    const offRender = api.postRenderFinished.on(() => drawRef.current());
    onApi?.(api);
    return () => {
      offRender();
      onApi?.(null);
      apiRef.current = null;
      api.destroy();
    };
    // The instance lives as long as the component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Renders the score again when the piece, the track or the layout changes.
  useEffect(() => {
    const api = apiRef.current;
    const docs = getDocs();
    if (!api || !docs) return;
    const score = which === 'adapted' ? (docs.adapted ?? docs.original) : docs.original;
    api.settings.display.staveProfile = staveProfile(docs.at, layout);
    applyThemeColours(docs.at, api.settings);
    api.updateSettings();
    // The track of the last finished adaptation: a track just chosen is drawn
    // when its adaptation is ready, not before (it may have no tablature yet).
    api.renderScore(score, [docs.trackIndex]);
  }, [revision, layout, which]);

  useEffect(() => {
    drawRef.current();
  }, [marking, locks, selectedId]);

  // A touch on a note of the adapted score opens its other placements.
  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay || which !== 'adapted') return undefined;
    const onClick = (event: MouseEvent): void => {
      const target = event.target instanceof Element ? event.target.closest('[data-note]') : null;
      const id = target?.getAttribute('data-note');
      if (!id) return;
      event.stopPropagation();
      useAdapt.getState().selectNote(id, true);
    };
    overlay.addEventListener('click', onClick);
    return () => overlay.removeEventListener('click', onClick);
  }, [which]);

  // Scrolls to a bar picked in the report.
  useEffect(() => {
    const api = apiRef.current;
    const host = hostRef.current;
    if (!focusBar || !api || !host) return;
    const bounds = api.boundsLookup?.findMasterBarByIndex(focusBar.index);
    if (!bounds) return;
    const top = host.getBoundingClientRect().top + window.scrollY + bounds.visualBounds.y - 96;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' });
  }, [focusBar]);

  return (
    <div className="score-frame" role="img" aria-label={label} data-testid={`score-${which}`}>
      <div className="score-host" ref={hostRef} />
      <svg className="score-overlay" ref={overlayRef} aria-hidden="true" focusable="false" />
    </div>
  );
}
