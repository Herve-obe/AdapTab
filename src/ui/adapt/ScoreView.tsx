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

/** Smallest size the automatic fit goes down to; a bar that still does not fit sends the score on one line. */
const FIT_MIN_SCALE = 0.75;
/** Smallest size of a printed score, which always keeps its lines. */
const PRINT_MIN_SCALE = 0.4;
/** Width of the printed score, in CSS pixels: an A4 or Letter sheet inside its margins. */
const PRINT_WIDTH = 680;
const BASE_STRETCH = 1.15;
/** Most that the spacing of the notes may grow to make room for the marks. */
const MAX_GROW = 1.5;
/** Room kept for the clef that opens every line, in pixels at size 1. */
const CLEF_ROOM = 34;

/**
 * How the score is drawn so that no number and no mark runs into its
 * neighbour. A first render in lines is checked. When a beat lacks room, a
 * render on one endless line gives the natural width of every bar: the notes
 * get more spacing if they need it, then the score gets smaller until its
 * widest bar fits a line. When it cannot, the score stays on one line that
 * scrolls sideways (the ribbon), where no bar is ever squeezed.
 */
interface Fit {
  /** Piece, track, layout and chosen size this fit belongs to. */
  key: string;
  scale: number;
  stretch: number;
  ribbon: boolean;
  /** Width of the frame when the fit was computed. */
  frame: number;
  /** Width a line offers to its bars. */
  line: number;
  /** Ratio the fit is expected to reach (under 1 when the spacing hit its limit). */
  expect: number;
  phase: 'page' | 'measure' | 'final' | 'done';
}

function freshFit(key: string, scale: number): Fit {
  return { key, scale, stretch: BASE_STRETCH, ribbon: false, frame: 0, line: 0, expect: 1, phase: 'page' };
}

/** What a render tells about the room of the beats. */
interface Room {
  /** Tightest ratio between the room a beat has and the room it needs (under 1: something overlaps). */
  ratio: number;
  /** Whether the tightest beat is in a bar alone on its line. */
  alone: boolean;
  /** Width the bars of a full line share. */
  line: number;
  /** Width of every bar, and the part of it before its first beat. */
  bars: Array<{ w: number; pre: number }>;
}

/** One note of a beat with the room its marks take. */
interface Mark {
  b: Box;
  cx: number;
  cy: number;
  kind: ChangeKind | undefined;
  finger: number;
  left: number;
  right: number;
}

/** Diamond around a run of notes on neighbouring strings; a single note gets a plain diamond. */
function diamond(cx: number, top: number, bottom: number, hw: number, hh: number): string {
  if (bottom - top < 0.5) return `M${cx} ${top - hh}L${cx + hw} ${top}L${cx} ${top + hh}L${cx - hw} ${top}Z`;
  return `M${cx} ${top - hh}L${cx + hw} ${top}L${cx + hw} ${bottom}L${cx} ${bottom + hh}L${cx - hw} ${bottom}L${cx - hw} ${top}Z`;
}

export function ScoreView({
  which,
  withPlayer,
  label,
  follow = false,
  onApi,
}: {
  which: 'original' | 'adapted';
  withPlayer: boolean;
  label: string;
  /** Keeps the played beat on screen (reading mode). */
  follow?: boolean;
  onApi?: (api: alphaTab.AlphaTabApi | null) => void;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<SVGSVGElement>(null);
  const apiRef = useRef<alphaTab.AlphaTabApi | null>(null);
  const fitRef = useRef<Fit>(freshFit('', 1));
  const revision = useAdapt((s) => s.revision);
  const layout = useAdapt((s) => s.layout);
  const marking = useAdapt((s) => s.marking);
  const zoom = useAdapt((s) => s.zoom);
  const focusBar = useAdapt((s) => s.focusBar);
  const locks = useAdapt((s) => s.locks);
  const selectedId = useAdapt((s) => s.selectedNote?.id ?? null);
  const printing = useAdapt((s) => s.printing);
  const stateRef = useRef({ which, marking, layout, zoom, withPlayer, follow, printing });
  stateRef.current = { which, marking, layout, zoom, withPlayer, follow, printing };

  /**
   * Draws fingers and change shapes from the bounds table of the last render.
   * Every mark stays on the line of its note and scales with the score.
   * Returns the room the beats have.
   */
  const draw = (): Room => {
    const room: Room = { ratio: 1, alone: false, line: 0, bars: [] };
    const api = apiRef.current;
    const overlay = overlayRef.current;
    const host = hostRef.current;
    const docs = getDocs();
    if (!api || !overlay || !host || !docs) return room;
    overlay.replaceChildren();
    const lookup = api.boundsLookup;
    if (!lookup) return room;
    overlay.setAttribute('width', String(host.scrollWidth));
    overlay.setAttribute('height', String(host.scrollHeight));
    const k = api.settings.display.scale;
    const adapted = stateRef.current.which === 'adapted';
    const showMarks = stateRef.current.marking;
    const showFingers = showMarks || !adapted;
    const changes = adapted ? docs.applied?.changes : undefined;
    const engineIds = adapted ? docs.applied?.engineIds : undefined;
    const { locks: locked, selectedNote } = useAdapt.getState();
    const nodes: SVGElement[] = [];
    const hits: SVGElement[] = [];
    const systems = lookup.staffSystems;
    systems.forEach((system, systemIndex) => {
      // The last line is not filled: it does not tell the width of a line.
      if (systemIndex === systems.length - 1 && systems.length > 1) return;
      const total = system.bars.reduce((sum, item) => sum + item.visualBounds.w, 0);
      room.line = room.line === 0 ? total : Math.min(room.line, total);
    });
    for (const system of systems) {
      const alone = system.bars.length === 1;
      for (const masterBar of system.bars) {
        masterBar.bars.forEach((bar, staffIndex) => {
          // With score and tablature together, fingers go on the tablature (the last staff).
          const fingersHere = staffIndex === masterBar.bars.length - 1;
          const spans: Array<{ at: number; left: number; right: number }> = [];
          for (const beat of bar.beats) {
            const path = `${beat.beat.voice.bar.index}.${beat.beat.voice.index}.${beat.beat.index}`;
            if (adapted && showMarks && fingersHere && docs.removedBeats.has(path)) {
              const x = beat.onNotesX || beat.visualBounds.x + beat.visualBounds.w / 2;
              const y = bar.visualBounds.y - 6 * k;
              nodes.push(el('path', { class: 'mk mk-removed', d: `M${x - 6 * k} ${y}L${x + 6 * k} ${y}` }));
            }
            const marks: Mark[] = [];
            for (const noteBounds of beat.notes ?? []) {
              const b = noteBounds.noteHeadBounds;
              const note = noteBounds.note;
              const cx = b.x + b.w / 2;
              const cy = b.y + b.h / 2;
              const kind = showMarks ? changes?.get(note.id) : undefined;
              const engineId = fingersHere ? engineIds?.get(note.id) : undefined;
              // The adapted tablature alone is bare: no finger number, no change mark.
              const finger = fingersHere && showFingers && note.leftHandFinger >= 0 && note.leftHandFinger <= 4 ? note.leftHandFinger : -1;
              const mark: Mark = { b, cx, cy, kind, finger, left: b.x, right: b.x + b.w };
              if (kind === 'moved') {
                const hw = b.w / 2 + 5.5 * k;
                mark.left = cx - hw;
                mark.right = cx + hw;
              } else if (kind === 'octave') {
                mark.left = b.x - 9 * k;
                nodes.push(el('text', { class: 'mk mk-octave mk-text', x: b.x - 5 * k, y: cy + 3.3 * k, 'font-size': 9 * k, 'text-anchor': 'middle' }, '8'));
              } else if (kind === 'legatoRemoved') {
                const x = b.x - 6 * k;
                const d = 2.6 * k;
                mark.left = x - d - k;
                nodes.push(el('path', { class: 'mk mk-legatoRemoved', d: `M${x - d} ${cy - d}L${x + d} ${cy + d}M${x + d} ${cy - d}L${x - d} ${cy + d}` }));
              } else if (kind === 'unplayable') {
                const tx = b.x + b.w + 10 * k;
                mark.left = b.x - 2.5 * k;
                mark.right = tx + 6 * k;
                nodes.push(
                  el('rect', { class: 'mk mk-unplayable', x: b.x - 2.5 * k, y: cy - 6 * k, width: b.w + 5 * k, height: 12 * k, rx: 2 * k }),
                  el('path', { class: 'mk mk-unplayable', d: `M${tx} ${cy - 5.5 * k}L${tx + 5.5 * k} ${cy + 4.5 * k}L${tx - 5.5 * k} ${cy + 4.5 * k}Z` }),
                  el('path', { class: 'mk mk-unplayable', d: `M${tx} ${cy - 2 * k}L${tx} ${cy + 1.2 * k}M${tx} ${cy + 2.9 * k}L${tx} ${cy + 3 * k}` }),
                );
              }
              if (showMarks && !adapted && docs.removedInOriginal.has(note.id)) {
                nodes.push(el('path', { class: 'mk mk-removed', d: `M${b.x - 4 * k} ${cy}L${b.x + b.w + 4 * k} ${cy}` }));
              }
              if (engineId !== undefined) {
                if (selectedNote?.id === engineId) nodes.push(el('circle', { class: 'mk mk-selected', cx, cy, r: Math.max(b.w, b.h) / 2 + 5 * k }));
                if (locked[engineId]) {
                  // Small padlock before the note, on its line: a locked placement stays readable without colour.
                  const lx = mark.left - 9 * k;
                  nodes.push(
                    el('rect', { class: 'mk mk-locked mk-locked-body', x: lx, y: cy - k, width: 7 * k, height: 5.5 * k, rx: k }),
                    el('path', { class: 'mk mk-locked', d: `M${lx + 1.4 * k} ${cy - k}v${-1.8 * k}a${2.1 * k} ${2.1 * k} 0 0 1 ${4.2 * k} 0v${1.8 * k}` }),
                  );
                  mark.left = lx - k;
                }
                // Touch target of the note (4.2, priority 2); the lists of the panel do the same with the keyboard.
                hits.push(el('rect', { class: 'mk-hit', x: cx - 12, y: cy - 12, width: 24, height: 24, 'data-note': engineId }));
              }
              marks.push(mark);
            }
            if (marks.length === 0) continue;
            marks.sort((a, b) => a.cy - b.cy);
            // One diamond around each run of moved notes on neighbouring strings.
            for (let i = 0; i < marks.length; ) {
              if (marks[i].kind !== 'moved') {
                i++;
                continue;
              }
              let j = i;
              while (j + 1 < marks.length && marks[j + 1].kind === 'moved' && marks[j + 1].cy - marks[j].cy < 17 * k) j++;
              const run = marks.slice(i, j + 1);
              const hw = Math.max(...run.map((m) => m.b.w)) / 2 + 5.5 * k;
              const cx = run.reduce((sum, m) => sum + m.cx, 0) / run.length;
              nodes.push(el('path', { class: 'mk mk-moved', d: diamond(cx, run[0].cy, run[run.length - 1].cy, hw, 7.6 * k) }));
              i = j + 1;
            }
            // Finger numbers in one column after the notes of the beat, each on the line of its note.
            const left = Math.min(...marks.map((m) => m.left));
            let right = Math.max(...marks.map((m) => m.right));
            const fingered = marks.filter((m) => m.finger >= 0);
            if (fingered.length > 0) {
              const circled = fingered.some((m) => m.kind === 'refingered');
              const half = (circled ? 6.2 : 3.9) * k;
              const fx = right + 1.2 * k + half;
              for (const m of fingered) {
                const changed = m.kind === 'refingered';
                // Smaller and raised like an exponent: a finger is never read as a digit of the fret.
                const fy = m.cy - 3 * k;
                if (changed) nodes.push(el('circle', { class: 'mk mk-refingered', cx: fx, cy: fy, r: 5.9 * k }));
                nodes.push(
                  el(
                    'text',
                    { class: `mk-finger${changed ? ' mk-finger-changed' : ''}`, x: fx, y: fy + 3.9 * k, 'font-size': 11 * k, 'stroke-width': 2 * k, 'text-anchor': 'middle' },
                    m.finger === 0 ? 'T' : String(m.finger),
                  ),
                );
              }
              right = fx + half;
            }
            // Two voices on the same beat share their room.
            const at = marks.reduce((sum, m) => sum + m.cx, 0) / marks.length;
            const same = spans.find((span) => Math.abs(span.at - at) < 3 * k);
            if (same) {
              same.left = Math.min(same.left, left);
              same.right = Math.max(same.right, right);
            } else {
              spans.push({ at, left, right });
            }
          }
          // Room between two beats, against the room their numbers and marks need.
          spans.sort((a, b) => a.at - b.at);
          for (let i = 0; i + 1 < spans.length; i++) {
            const have = spans[i + 1].at - spans[i].at;
            const need = spans[i].right - spans[i].at + (spans[i + 1].at - spans[i + 1].left) + 1.5 * k;
            if (have > 0 && have / need < room.ratio) {
              room.ratio = have / need;
              room.alone = alone;
            }
          }
          if (fingersHere) {
            const box = masterBar.visualBounds;
            room.bars.push({ w: box.w, pre: spans.length > 0 ? Math.max(0, spans[0].at - box.x) : box.w });
          }
        });
      }
    }
    overlay.append(...nodes, ...hits);
    return room;
  };
  const drawRef = useRef(draw);
  drawRef.current = draw;

  /** Draws the score with the current fit. */
  const render = (): void => {
    const api = apiRef.current;
    const host = hostRef.current;
    const docs = getDocs();
    if (!api || !host || !docs) return;
    const fit = fitRef.current;
    const state = stateRef.current;
    const measuring = fit.phase === 'measure';
    // The render that only measures is not shown.
    host.style.visibility = measuring ? 'hidden' : '';
    // For the printer the score is laid out for the width of a sheet, whatever the screen.
    host.style.width = state.printing ? `${PRINT_WIDTH}px` : '';
    if (frameRef.current) frameRef.current.dataset.phase = 'busy';
    const score = state.which === 'adapted' ? (docs.adapted ?? docs.original) : docs.original;
    api.settings.display.layoutMode = measuring || fit.ribbon ? docs.at.LayoutMode.Horizontal : docs.at.LayoutMode.Page;
    api.settings.display.scale = fit.scale;
    api.settings.display.stretchForce = fit.stretch;
    api.settings.display.staveProfile = staveProfile(docs.at, state.layout);
    applyThemeColours(docs.at, api.settings);
    api.updateSettings();
    // The track of the last finished adaptation: a track just chosen is drawn
    // when its adaptation is ready, not before (it may have no tablature yet).
    api.renderScore(score, [docs.trackIndex]);
  };
  const renderRef = useRef(render);
  renderRef.current = render;

  /** After a render: checks the room of the beats and draws again when one lacks some. */
  const settle = (): void => {
    const frame = frameRef.current;
    const host = hostRef.current;
    if (!frame || !host) return;
    const fit = fitRef.current;
    const state = stateRef.current;
    const again = (phase: Fit['phase']): void => {
      fit.phase = phase;
      renderRef.current();
    };
    // A render nobody asked for here (alphaTab follows the width of its frame) is checked like a first one.
    if (fit.phase === 'done') fit.phase = 'page';
    fit.frame = frame.clientWidth;
    const room = drawRef.current();
    const lacking = room.ratio < 0.97 * fit.expect;
    if (fit.phase === 'page' && !fit.ribbon && lacking) {
      fit.line = room.line;
      again('measure');
      return;
    }
    if (fit.phase === 'measure') {
      // More spacing when the notes are too close on their natural width.
      const grow = room.ratio < 0.97 ? Math.max(1, Math.min((BASE_STRETCH * MAX_GROW) / fit.stretch, 1.04 / room.ratio)) : 1;
      fit.expect = Math.min(1, room.ratio * grow);
      fit.stretch *= grow;
      const need = Math.max(0, ...room.bars.map((bar) => bar.w + (grow - 1) * (bar.w - bar.pre))) + CLEF_ROOM * fit.scale;
      const floor = state.printing ? PRINT_MIN_SCALE : state.zoom === null ? FIT_MIN_SCALE : fit.scale;
      const scale = Math.min(fit.scale, Math.floor(((fit.scale * fit.line) / need) * 100) / 100);
      if (scale >= floor) fit.scale = scale;
      else if (state.printing) fit.scale = floor;
      else fit.ribbon = true;
      // The measuring render is already the ribbon when nothing else changed.
      if (!fit.ribbon || grow > 1) {
        again('final');
        return;
      }
      host.style.visibility = '';
    } else if (fit.phase === 'final' && !fit.ribbon && !state.printing && lacking && room.alone) {
      // The estimate was short and a bar is still squeezed: one line.
      fit.ribbon = true;
      again('final');
      return;
    }
    fit.phase = 'done';
    frame.dataset.phase = 'done';
    frame.dataset.printing = String(state.printing);
    frame.dataset.scale = fit.scale.toFixed(2);
    frame.dataset.fit = room.ratio.toFixed(2);
    frame.dataset.ribbon = String(fit.ribbon);
    if (state.withPlayer) useAdapt.getState().setFitted(fit.scale, fit.ribbon);
  };
  const settleRef = useRef(settle);
  settleRef.current = settle;

  /** Starts the fit again from the chosen size. */
  const refit = (): void => {
    const fit = fitRef.current;
    fit.scale = stateRef.current.zoom ?? 1;
    fit.ribbon = false;
    fit.phase = 'page';
    renderRef.current();
  };
  const refitRef = useRef(refit);
  refitRef.current = refit;

  // One alphaTab instance per view, created once.
  useEffect(() => {
    const host = hostRef.current;
    const docs = getDocs();
    if (!host || !docs) return undefined;
    const settings = displaySettings(docs.at, stateRef.current.layout, withPlayer, useAdapt.getState().source?.rhythmUnknown ?? false);
    const api = new docs.at.AlphaTabApi(host, settings);
    apiRef.current = api;
    const offRender = api.postRenderFinished.on(() => settleRef.current());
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

  // Renders the score again when the piece, the track, the layout or the size changes.
  useEffect(() => {
    const docs = getDocs();
    if (!docs) return;
    const fit = fitRef.current;
    const key = `${useAdapt.getState().source?.name ?? ''}|${docs.trackIndex}|${layout}|${zoom ?? 'fit'}|${printing}|${marking}`;
    // The spacing found for a piece is kept from one adaptation to the next.
    if (fit.key !== key) fitRef.current = freshFit(key, zoom ?? 1);
    else fit.phase = 'page';
    renderRef.current();
  }, [revision, layout, which, zoom, printing, marking]);

  // A score made smaller or put on one line for a narrow frame is fitted again when the frame changes
  // (rotation, reading mode). In lines at its chosen size, alphaTab follows the width by itself.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => {
      const fit = fitRef.current;
      if (fit.phase !== 'done' || Math.abs(frame.clientWidth - fit.frame) <= 8) return;
      if (fit.ribbon || fit.scale !== (stateRef.current.zoom ?? 1)) refitRef.current();
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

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

  // Keeps the played beat on screen: sideways when the score is wider than its frame,
  // and from line to line in the full screen view.
  useEffect(() => {
    const api = apiRef.current;
    if (!api || !withPlayer) return undefined;
    return api.playedBeatChanged.on((beat) => {
      const frame = frameRef.current;
      const host = hostRef.current;
      const bounds = api.boundsLookup?.findBeat(beat);
      if (!frame || !host || !bounds) return;
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      const x = bounds.visualBounds.x;
      if (frame.scrollWidth > frame.clientWidth + 1 && (x < frame.scrollLeft + 16 || x > frame.scrollLeft + frame.clientWidth * 0.8)) {
        frame.scrollTo({ left: Math.max(0, x - frame.clientWidth * 0.15), behavior });
      }
      if (!stateRef.current.follow) return;
      const scroller = frame.closest('.reading');
      if (!scroller) return;
      const line = bounds.barBounds.masterBarBounds.staffSystemBounds?.visualBounds ?? bounds.barBounds.visualBounds;
      const top = host.getBoundingClientRect().top - scroller.getBoundingClientRect().top + line.y;
      const head = scroller.querySelector('.score-tools')?.getBoundingClientRect().height ?? 0;
      if (top < head + 8 || top + line.h > scroller.clientHeight - 8) scroller.scrollTo({ top: Math.max(0, scroller.scrollTop + top - head - 16), behavior });
    });
  }, [withPlayer]);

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
    <div className="score-frame" role="img" aria-label={label} data-testid={`score-${which}`} ref={frameRef}>
      <div className="score-host" ref={hostRef} />
      <svg className="score-overlay" ref={overlayRef} aria-hidden="true" focusable="false" />
    </div>
  );
}
