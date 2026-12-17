// Search of the best chain of hand shapes (docs/SPEC.md section 5.8).
//
// One layer per slice, one node per candidate shape. The best cost of a shape is
// its comfort cost plus the cheapest way to reach it from the previous slice.
// A held note keeps its placement: the candidates of a slice are generated for
// each way the previous slice placed the notes that still sound.

import { reduceSlice, type FallbackNote, type KeptNote } from './fallbacks';
import { generateShapes, placementOptions, unplayableShape, type NoteSpec, type Shape } from './shapes';
import { buildSlices, buildTimeline, type Slice, type Timeline } from './slices';
import { legatoPossible, slidePossible, transitionCost, type TransitionContext } from './transitions';
import type {
  AdaptContext,
  AdaptLevel,
  HandProfile,
  Instrument,
  NoteEvent,
  Placement,
  ProgressCallback,
} from './types';
import { WEIGHTS } from './weights';

const EPS = 1e-9;

export interface SolveResult {
  timeline: Timeline;
  /** Final placement of each note, by index in the sorted note list; null when removed. */
  placements: Array<Placement | null>;
  /** Final pitch of each note (changed by an octave move). */
  pitches: number[];
  removed: boolean[];
  unplayable: boolean[];
  octave: boolean[];
  legatoRemoved: boolean[];
  /** Per slice: bar index, cost (comfort plus transition), and whether nobody can play it. */
  sliceBar: number[];
  sliceCost: number[];
  sliceUnplayable: boolean[];
  /** Per slice: true when the original placements have a valid fingering for the profile. */
  sliceOriginalPlayable: boolean[];
}

interface Node {
  shape: Shape;
  /** Notes of the slice, aligned with the placements of the shape. */
  members: number[];
  total: number;
  step: number;
  prev: number;
  position: number | null;
  changed: number;
  legatoBroken: number[];
}

function compareNodes(a: Node, b: Node): number {
  if (Math.abs(a.total - b.total) > EPS) return a.total - b.total;
  const pa = a.position ?? 0;
  const pb = b.position ?? 0;
  if (pa !== pb) return pa - pb;
  if (a.changed !== b.changed) return a.changed - b.changed;
  return a.shape.key < b.shape.key ? -1 : a.shape.key > b.shape.key ? 1 : 0;
}

/**
 * Solves a track. `notes` must be sorted by tick. Fallbacks (removing or
 * transposing notes) are only used at the "playable first" level.
 */
export function solve(
  notes: NoteEvent[],
  instrument: Instrument,
  profile: HandProfile,
  level: AdaptLevel,
  locks: Record<string, Placement>,
  context: AdaptContext | undefined,
  onProgress?: ProgressCallback,
): SolveResult {
  const timeline = buildTimeline(notes, context);
  const model = buildSlices(notes, timeline);
  const { slices } = model;
  const uniformSpeed = context?.uniformSpeed === true;
  const chordRoots = (context?.chordRoots ?? []).slice().sort((a, b) => a.tick - b.tick);

  const pitches = notes.map((n) => n.pitch);
  const removed = notes.map(() => false);
  const unplayable = notes.map(() => false);
  const octave = notes.map(() => false);
  const legatoRemoved = notes.map(() => false);
  const placements: Array<Placement | null> = notes.map(() => null);

  const isFixed = (n: NoteEvent): boolean => n.fx.dead === true || n.fx.harmonic === true || n.fx.tapped === true;

  /** Spec of an attacked note: where it may go (5.7, point 1). */
  const attackedSpec = (index: number): NoteSpec => {
    const n = notes[index];
    const original = { string: n.string, fret: n.fret };
    const spec: NoteSpec = {
      options: [original],
      origString: n.string,
      origFret: n.fret,
      attacked: true,
      ignored: n.fx.tapped === true,
      bend: n.fx.bend === true,
    };
    if (n.originalFinger !== undefined) spec.originalFinger = n.originalFinger;
    const lock = locks[n.id];
    if (lock) {
      spec.options = [{ string: lock.string, fret: lock.fret }];
      if (lock.finger !== null && lock.fret > 0) spec.fixedFinger = lock.finger;
      return spec;
    }
    if (spec.ignored) {
      spec.fixedFinger = null;
      return spec;
    }
    if (level === 'fingeringOnly' || isFixed(n)) return spec;
    const options = placementOptions(pitches[index], instrument);
    if (options.length === 0) return spec;
    // Original placement first, then the others from string 1 down.
    const rest = options.filter((o) => o.string !== n.string || o.fret !== n.fret);
    spec.options = rest.length === options.length ? options : [original, ...rest];
    return spec;
  };

  /** Spec of a held note: it keeps the placement and the finger it has (5.2). */
  const heldSpec = (index: number, p: Placement): NoteSpec => ({
    options: [{ string: p.string, fret: p.fret }],
    origString: p.string,
    origFret: p.fret,
    fixedFinger: p.finger,
    attacked: false,
    ignored: notes[index].fx.tapped === true || (p.fret > 0 && p.finger === null),
    bend: false,
  });

  const rootAt = (tick: number): number | null => {
    let root: number | null = null;
    for (const c of chordRoots) {
      if (c.tick > tick) break;
      root = ((c.root % 12) + 12) % 12;
    }
    return root;
  };

  const layers: Node[][] = [];
  const sliceOriginalPlayable: boolean[] = [];
  const start: Node = {
    shape: { placements: [], cost: 0, position: null, hasOpen: false, moved: 0, key: '', unplayable: false },
    members: [],
    total: 0,
    step: 0,
    prev: -1,
    position: null,
    changed: 0,
    legatoBroken: [],
  };

  for (let t = 0; t < slices.length; t++) {
    const slice: Slice = slices[t];
    const previous: Node[] = t === 0 ? [start] : layers[t - 1];
    const held = slice.held.filter((k) => !removed[k]);
    let attacked = slice.attacked.slice();

    // Were the original placements playable with this profile? (5.11)
    {
      const specs: NoteSpec[] = [...slice.attacked, ...held].map((k) => ({
        options: [{ string: notes[k].string, fret: notes[k].fret }],
        origString: notes[k].string,
        origFret: notes[k].fret,
        attacked: true,
        ignored: notes[k].fx.tapped === true,
        bend: false,
      }));
      sliceOriginalPlayable.push(generateShapes(specs, instrument, profile, 1).length > 0);
    }

    // Group the previous nodes by the way they place the notes that still sound.
    const groups = new Map<string, { nodes: number[]; heldPlacements: Placement[] }>();
    previous.forEach((node, i) => {
      const heldPlacements = held.map((k) => node.shape.placements[node.members.indexOf(k)]);
      const signature = heldPlacements.map((p) => `${p.string}:${p.fret}:${p.finger ?? '-'}`).join(' ');
      const group = groups.get(signature);
      if (group) group.nodes.push(i);
      else groups.set(signature, { nodes: [i], heldPlacements });
    });

    const specsFor = (heldPlacements: Placement[], kept: number[]): NoteSpec[] => [
      ...kept.map(attackedSpec),
      ...held.map((k, i) => heldSpec(k, heldPlacements[i])),
    ];
    const candidatesFor = (kept: number[]): Map<string, Shape[]> => {
      const out = new Map<string, Shape[]>();
      for (const [signature, group] of groups) {
        const shapes = generateShapes(specsFor(group.heldPlacements, kept), instrument, profile);
        if (shapes.length > 0) out.set(signature, shapes);
      }
      return out;
    };

    let candidates = candidatesFor(attacked);
    let sliceIsUnplayable = false;

    if (candidates.size === 0) {
      // 5.9: nothing fits.
      let solved = false;
      if (level === 'playableFirst') {
        const fallbackNotes: FallbackNote[] = attacked
          .filter((k) => notes[k].fx.tapped !== true)
          .map((k) => ({
            index: k,
            pitch: pitches[k],
            locked: locks[notes[k].id] !== undefined,
            fixedPitch: isFixed(notes[k]),
            dead: notes[k].fx.dead === true,
          }));
        const tapped = attacked.filter((k) => notes[k].fx.tapped === true);
        const heldPitches = held.map((k) => pitches[k]);
        const saved = pitches.slice();
        const tryNotes = (keptNotes: KeptNote[]): boolean => {
          for (const kn of keptNotes) pitches[kn.index] = kn.pitch;
          const ok = candidatesFor([...keptNotes.map((kn) => kn.index), ...tapped]).size > 0;
          for (const kn of keptNotes) pitches[kn.index] = saved[kn.index];
          return ok;
        };
        const outcome = reduceSlice(fallbackNotes, heldPitches, rootAt(slice.tick), tryNotes);
        if (outcome) {
          for (const k of outcome.removed) removed[k] = true;
          for (const kn of outcome.kept) pitches[kn.index] = kn.pitch;
          for (const k of outcome.octave) octave[k] = true;
          attacked = [...outcome.kept.map((kn) => kn.index), ...tapped].sort((a, b) => a - b);
          candidates = candidatesFor(attacked);
          solved = candidates.size > 0;
        } else if (!attacked.some((k) => locks[notes[k].id] !== undefined)) {
          // Last resort: the hand keeps what it holds and the attacked notes go.
          const stay = candidatesFor([]);
          if (stay.size > 0) {
            for (const k of attacked) removed[k] = true;
            attacked = [];
            candidates = stay;
            solved = true;
          }
        }
      }
      if (!solved) {
        sliceIsUnplayable = true;
        candidates = new Map();
        for (const [signature, group] of groups) {
          candidates.set(signature, [unplayableShape(specsFor(group.heldPlacements, attacked))]);
        }
      }
    }

    const members = [...attacked, ...held];
    const attackedFlags = members.map((_, i) => i < attacked.length);
    const ctx: TransitionContext = {
      instrument,
      profile,
      ms: slice.msFromPrev,
      uniformSpeed,
      restTicks: slice.restTicks,
      ticksPerQuarter: timeline.ticksPerQuarter,
      barTicks: timeline.barLength(slice.tick),
    };

    // Legato notes of this slice whose origin is in the previous slice.
    const legato: Array<{ at: number; origin: number; hammer: boolean; slide: boolean }> = [];
    if (t > 0 && !sliceIsUnplayable) {
      attacked.forEach((k, at) => {
        const origin = model.legatoOrigin.get(k);
        if (origin === undefined || removed[origin]) return;
        legato.push({ at, origin, hammer: notes[k].fx.hammerOrPull === true, slide: notes[k].fx.slide === true });
      });
    }

    interface Edge {
      shape: Shape;
      prev: number;
      cost: number;
      broken: number[];
    }
    const edges: Edge[] = [];
    let anyClean = false;
    for (const [signature, shapes] of candidates) {
      const group = groups.get(signature) as { nodes: number[] };
      for (const shape of shapes) {
        for (const pi of group.nodes) {
          const p = previous[pi];
          const cost =
            t === 0
              ? 0
              : transitionCost(
                  { placements: p.shape.placements, position: p.position, hasOpen: p.shape.hasOpen, unplayable: p.shape.unplayable },
                  {
                    placements: shape.placements,
                    position: shape.position,
                    hasOpen: shape.hasOpen,
                    unplayable: shape.unplayable,
                    attacked: attackedFlags,
                  },
                  ctx,
                );
          const broken: number[] = [];
          if (!p.shape.unplayable) {
            for (const l of legato) {
              const oi = p.members.indexOf(l.origin);
              if (oi < 0) continue;
              const from = p.shape.placements[oi];
              const to = shape.placements[l.at];
              const ok =
                (!l.hammer || legatoPossible(from, to, instrument, profile)) && (!l.slide || slidePossible(from, to));
              if (!ok) broken.push(attacked[l.at]);
            }
          }
          if (broken.length === 0) anyClean = true;
          edges.push({ shape, prev: pi, cost, broken });
        }
      }
    }

    // Technique constraints are hard: an edge that breaks one is only used when
    // no candidate respects it; the legato is then removed (5.6).
    const byShape = new Map<Shape, Node>();
    for (const e of edges) {
      if (anyClean && e.broken.length > 0) continue;
      const p = previous[e.prev];
      const node: Node = {
        shape: e.shape,
        members,
        total: p.total + e.cost + e.shape.cost + e.broken.length * WEIGHTS.legatoBreak,
        step: e.cost + e.shape.cost,
        prev: e.prev,
        position: e.shape.position ?? p.position,
        changed: p.changed + e.shape.moved,
        legatoBroken: e.broken,
      };
      const current = byShape.get(e.shape);
      if (!current || compareNodes(node, current) < 0) byShape.set(e.shape, node);
    }

    const layer = [...byShape.values()].sort(compareNodes);
    if (layer.length > WEIGHTS.beamWidth) layer.length = WEIGHTS.beamWidth;
    layers.push(layer);

    if (onProgress && (t % 64 === 63 || t === slices.length - 1)) onProgress((t + 1) / slices.length);
  }

  // Backtrack.
  const sliceCost: number[] = new Array<number>(slices.length).fill(0);
  const sliceUnplayable: boolean[] = new Array<boolean>(slices.length).fill(false);
  let at = 0;
  for (let t = slices.length - 1; t >= 0; t--) {
    const node = layers[t][at];
    sliceCost[t] = node.step;
    sliceUnplayable[t] = node.shape.unplayable;
    node.members.forEach((k, i) => {
      // Only the slice where a note is attacked decides its placement.
      if (notes[k].tick !== slices[t].tick) return;
      placements[k] = node.shape.placements[i];
      if (node.shape.unplayable && notes[k].fx.tapped !== true) unplayable[k] = true;
    });
    for (const k of node.legatoBroken) legatoRemoved[k] = true;
    at = node.prev;
  }

  // Tied notes follow the note they prolong.
  for (const [k, origin] of model.tieOrigin) {
    removed[k] = removed[origin];
    unplayable[k] = unplayable[origin];
    octave[k] = octave[origin];
    pitches[k] = pitches[origin];
    const p = placements[origin];
    placements[k] = p ? { ...p } : null;
  }
  // Removed notes have no placement.
  removed.forEach((r, k) => {
    if (r) placements[k] = null;
  });

  if (onProgress && slices.length === 0) onProgress(1);

  return {
    timeline,
    placements,
    pitches,
    removed,
    unplayable,
    octave,
    legatoRemoved,
    sliceBar: slices.map((s) => s.bar),
    sliceCost,
    sliceUnplayable,
    sliceOriginalPlayable,
  };
}
