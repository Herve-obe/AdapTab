// Channel of a multichannel audio interface (docs/SPEC.md section 7.1, point 2,
// priority 2). Pure logic: no Web Audio here, so that it runs under Node for the tests.
// Channels are counted from 0 here; the screen shows them from 1.

/** Largest number of outputs a ChannelSplitterNode accepts. */
export const MAX_INPUT_CHANNELS = 32;

function validCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 1;
  return Math.min(MAX_INPUT_CHANNELS, Math.max(1, Math.floor(value)));
}

/**
 * Channel remembered with the settings: an index from 0, or null for the default
 * behaviour (the single channel the browser delivers). Anything else gives null.
 */
export function sanitizeChannel(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) return null;
  return value >= 0 && value < MAX_INPUT_CHANNELS ? value : null;
}

export interface InputChannels {
  /** Channels really present in the open stream (track settings); 1 when the browser does not tell. */
  stream: number;
  /** Channels the input can deliver (track capabilities), never less than `stream`. */
  available: number;
}

/**
 * Channel counts of an open input.
 * @param settingsCount `channelCount` of the track settings
 * @param capabilityMax `channelCount.max` of the track capabilities
 */
export function countChannels(settingsCount: unknown, capabilityMax: unknown): InputChannels {
  const stream = validCount(settingsCount);
  return { stream, available: Math.max(stream, validCount(capabilityMax)) };
}

/**
 * Channel that feeds the analysis: the chosen one when the stream really has it,
 * null (default behaviour) for a mono stream, no choice or a channel that is absent.
 */
export function resolveChannel(chosen: number | null, streamChannels: number): number | null {
  if (chosen === null || !Number.isInteger(chosen)) return null;
  if (streamChannels < 2 || chosen < 0 || chosen >= streamChannels) return null;
  return chosen;
}
