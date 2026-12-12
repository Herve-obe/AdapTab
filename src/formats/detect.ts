// Format detection (docs/SPEC.md section 6.1).
//
// A binary or XML file goes to alphaTab. A text file goes through the
// heuristics of the text tablature and chord sheet parsers; when it holds
// both, both views are offered.

import { looksLikeAsciiTab } from './ascii-tab';
import { looksLikeChordSheet } from './chord-sheet';

export type UnsupportedReason = 'powertab' | 'tabledit' | 'pdf' | 'image' | 'unknown';

export type Detection =
  | { kind: 'alphatab' }
  | { kind: 'alphatex'; text: string }
  | { kind: 'midi' }
  | { kind: 'text'; text: string; hasTab: boolean; hasChords: boolean }
  | { kind: 'unsupported'; reason: UnsupportedReason };

const ALPHATAB_EXTENSIONS = ['gp3', 'gp4', 'gp5', 'gpx', 'gp', 'musicxml', 'xml', 'mxl', 'capx'];
const ALPHATEX_EXTENSIONS = ['atex', 'alphatex'];
const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'tif', 'tiff', 'heic', 'svg'];

export const ACCEPTED_EXTENSIONS = [
  ...ALPHATAB_EXTENSIONS,
  ...ALPHATEX_EXTENSIONS,
  'mid',
  'midi',
  'txt',
  'tab',
  'cho',
  'chopro',
  'pro',
].map((e) => `.${e}`);

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : name.slice(dot + 1).toLowerCase();
}

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  return signature.every((b, i) => bytes[offset + i] === b);
}

function ascii(text: string): number[] {
  return Array.from(text, (c) => c.charCodeAt(0));
}

/** True when the bytes look like text: no NUL byte in the first kilobytes. */
function isText(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length, 4096);
  for (let i = 0; i < limit; i++) if (bytes[i] === 0) return false;
  return true;
}

export function decodeText(bytes: Uint8Array): string {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder('windows-1252').decode(bytes);
  }
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/** Classifies a pasted or decoded text. */
export function detectText(text: string): Detection {
  if (/^\s*<\?xml|^\s*<score-partwise|^\s*<score-timewise/.test(text)) return { kind: 'alphatab' };
  const hasTab = looksLikeAsciiTab(text);
  const hasChords = looksLikeChordSheet(text);
  if (!hasTab && !hasChords && /\\(title|tempo|track|staff|tuning)\b|^\s*:?\d+\s+\d+\.\d+/m.test(text)) return { kind: 'alphatex', text };
  return { kind: 'text', text, hasTab, hasChords };
}

/** Classifies a file from its name and its bytes. */
export function detectFile(name: string, bytes: Uint8Array): Detection {
  const ext = extensionOf(name);
  if (ext === 'ptb') return { kind: 'unsupported', reason: 'powertab' };
  if (ext === 'tef') return { kind: 'unsupported', reason: 'tabledit' };
  if (ext === 'pdf' || startsWith(bytes, ascii('%PDF'))) return { kind: 'unsupported', reason: 'pdf' };
  if (IMAGE_EXTENSIONS.includes(ext)) return { kind: 'unsupported', reason: 'image' };
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47]) || startsWith(bytes, [0xff, 0xd8, 0xff])) return { kind: 'unsupported', reason: 'image' };
  if (ext === 'mid' || ext === 'midi' || startsWith(bytes, ascii('MThd'))) return { kind: 'midi' };
  if (ALPHATEX_EXTENSIONS.includes(ext)) return { kind: 'alphatex', text: decodeText(bytes) };
  if (ALPHATAB_EXTENSIONS.includes(ext)) return { kind: 'alphatab' };
  if (!isText(bytes)) return { kind: 'alphatab' };
  return detectText(decodeText(bytes));
}

/** Name of an exported file: the original name followed by `adaptab`. */
export function exportName(original: string, extension: string): string {
  const dot = original.lastIndexOf('.');
  const base = (dot > 0 ? original.slice(0, dot) : original).trim() || 'tablature';
  return `${base}-adaptab.${extension}`;
}
