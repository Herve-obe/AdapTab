// Tests of the channel choice of a multichannel input (docs/SPEC.md section 7.1,
// point 2, priority 2): what is remembered, what the input offers, what is analysed.

import { describe, expect, it } from 'vitest';
import { countChannels, MAX_INPUT_CHANNELS, resolveChannel, sanitizeChannel } from '../../src/audio/input-channel';

describe('input channel: remembered choice', () => {
  it('keeps a channel index and gives the default behaviour for anything else', () => {
    expect(sanitizeChannel(0)).toBe(0);
    expect(sanitizeChannel(1)).toBe(1);
    expect(sanitizeChannel(MAX_INPUT_CHANNELS - 1)).toBe(MAX_INPUT_CHANNELS - 1);
    expect(sanitizeChannel(MAX_INPUT_CHANNELS)).toBeNull();
    expect(sanitizeChannel(-1)).toBeNull();
    expect(sanitizeChannel(0.5)).toBeNull();
    expect(sanitizeChannel(Number.NaN)).toBeNull();
    expect(sanitizeChannel('1')).toBeNull();
    expect(sanitizeChannel(null)).toBeNull();
    expect(sanitizeChannel(undefined)).toBeNull();
  });
});

describe('input channel: channels of an open input', () => {
  it('reads the real count from the track settings', () => {
    expect(countChannels(1, undefined)).toEqual({ stream: 1, available: 1 });
    expect(countChannels(2, undefined)).toEqual({ stream: 2, available: 2 });
    expect(countChannels(4, 4)).toEqual({ stream: 4, available: 4 });
  });

  it('offers the channels of the capabilities when the stream was opened with one', () => {
    expect(countChannels(1, 2)).toEqual({ stream: 1, available: 2 });
    expect(countChannels(1, 8)).toEqual({ stream: 1, available: 8 });
    // Capabilities never hide a channel the stream really has.
    expect(countChannels(2, 1)).toEqual({ stream: 2, available: 2 });
  });

  it('treats an input as mono when the browser does not tell', () => {
    expect(countChannels(undefined, undefined)).toEqual({ stream: 1, available: 1 });
    expect(countChannels(Number.NaN, null)).toEqual({ stream: 1, available: 1 });
    expect(countChannels(0, 0)).toEqual({ stream: 1, available: 1 });
    expect(countChannels('2', '2')).toEqual({ stream: 1, available: 1 });
    expect(countChannels(undefined, 2)).toEqual({ stream: 1, available: 2 });
  });

  it('stays within what a channel splitter accepts', () => {
    expect(countChannels(64, 128)).toEqual({ stream: MAX_INPUT_CHANNELS, available: MAX_INPUT_CHANNELS });
    expect(countChannels(2.9, 2.9)).toEqual({ stream: 2, available: 2 });
  });
});

describe('input channel: channel that feeds the analysis', () => {
  it('uses the chosen channel when the stream has it', () => {
    expect(resolveChannel(0, 2)).toBe(0);
    expect(resolveChannel(1, 2)).toBe(1);
    expect(resolveChannel(3, 4)).toBe(3);
  });

  it('keeps the default behaviour without a choice', () => {
    expect(resolveChannel(null, 1)).toBeNull();
    expect(resolveChannel(null, 2)).toBeNull();
  });

  it('keeps the default behaviour on a mono stream, whatever was remembered', () => {
    expect(resolveChannel(0, 1)).toBeNull();
    expect(resolveChannel(1, 1)).toBeNull();
    expect(resolveChannel(0, 0)).toBeNull();
  });

  it('keeps the default behaviour for a channel the stream does not have', () => {
    expect(resolveChannel(2, 2)).toBeNull();
    expect(resolveChannel(7, 4)).toBeNull();
    expect(resolveChannel(-1, 2)).toBeNull();
    expect(resolveChannel(0.5, 2)).toBeNull();
  });
});
