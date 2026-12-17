// Exports of the Adapt tab (docs/SPEC.md section 6.5).

import {
  applyAdaptation,
  barTexts,
  ensureTablature,
  exportAlphaTex,
  exportGuitarPro,
  exportMidi,
  loadAlphaTex,
  loadScore,
} from '../../formats/alphatab-adapter';
import { exportAsciiTab } from '../../formats/ascii-export';
import type { AsciiExportLabels } from '../../formats/ascii-export';
import { exportName } from '../../formats/detect';
import { getDocs, useAdapt } from './store';

export type ExportKind = 'gp' | 'atex' | 'midi' | 'txt';

export interface ExportedFile {
  name: string;
  type: string;
  data: Uint8Array | string;
}

const TYPES: Record<ExportKind, { extension: string; type: string }> = {
  gp: { extension: 'gp', type: 'application/octet-stream' },
  atex: { extension: 'atex', type: 'text/plain' },
  midi: { extension: 'mid', type: 'audio/midi' },
  txt: { extension: 'txt', type: 'text/plain' },
};

/** Builds an export of the adapted piece. Throws when nothing is open. */
export function buildExport(kind: ExportKind, labels: AsciiExportLabels): ExportedFile {
  const docs = getDocs();
  const state = useAdapt.getState();
  const source = state.source;
  if (!docs || !source || !state.result || !docs.extract) throw new Error('nothing to export');
  const meta = TYPES[kind];
  const name = exportName(source.name, meta.extension);
  if (kind === 'txt') {
    const data = exportAsciiTab(state.result.notes, docs.extract.instrument, {
      title: `${source.title} (AdapTab)`,
      barStarts: docs.extract.context.barStarts,
      barTexts: barTexts(docs.original, state.trackIndex),
      labels,
    });
    return { name, type: meta.type, data };
  }
  // A fresh copy without the display colours: the adapted track with its
  // fingerings, the other tracks untouched.
  const { at, settings } = docs;
  const score = source.kind === 'binary' && source.bytes ? loadScore(at, source.bytes, settings) : loadAlphaTex(at, source.tex ?? '', settings);
  if (!state.hasTablature) ensureTablature(score, state.trackIndex, docs.extract.instrument, settings);
  applyAdaptation(score, state.trackIndex, state.result, settings);
  if (!score.title) score.title = source.title;
  let data: Uint8Array | string;
  if (kind === 'gp') data = exportGuitarPro(at, score, settings);
  else if (kind === 'atex') data = exportAlphaTex(at, score, settings);
  else data = exportMidi(at, score, settings);
  return { name, type: meta.type, data };
}

function toBlob(file: ExportedFile): Blob {
  const part: BlobPart = typeof file.data === 'string' ? file.data : new Uint8Array(file.data);
  return new Blob([part], { type: file.type });
}

/** Saves a file through a download link. */
export function download(file: ExportedFile): void {
  const url = URL.createObjectURL(toBlob(file));
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function asFile(file: ExportedFile): File {
  return new File([toBlob(file)], file.name, { type: file.type });
}

/** True when the system can share a file (mobile share sheet). */
export function canShare(): boolean {
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false;
  try {
    return navigator.canShare({ files: [new File(['x'], 'x.gp', { type: 'application/octet-stream' })] });
  } catch {
    return false;
  }
}

export async function share(file: ExportedFile): Promise<void> {
  await navigator.share({ files: [asFile(file)], title: file.name });
}
