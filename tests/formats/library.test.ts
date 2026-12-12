// Pure helpers of the list of recent files (docs/SPEC.md sections 4.2 and 9.3, priority 2).
import { describe, expect, it } from 'vitest';
import { LIBRARY_LIMIT, libraryId, overflowIds } from '../../src/state/library';

describe('recent files', () => {
  it('gives the same identifier to the same content, bytes or text', () => {
    const text = 'e|--0--3--|';
    expect(libraryId('a.txt', text)).toBe(libraryId('a.txt', new TextEncoder().encode(text)));
    expect(libraryId('a.txt', text)).not.toBe(libraryId('b.txt', text));
    expect(libraryId('a.txt', text)).not.toBe(libraryId('a.txt', 'e|--0--5--|'));
  });

  it('drops the oldest entries beyond the limit', () => {
    const entries = Array.from({ length: LIBRARY_LIMIT + 3 }, (_, i) => ({ id: `f${i}`, date: 1000 + i }));
    expect(overflowIds(entries).sort()).toEqual(['f0', 'f1', 'f2']);
    expect(overflowIds(entries.slice(0, LIBRARY_LIMIT))).toEqual([]);
  });
});
