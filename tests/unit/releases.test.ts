import { expect, test } from 'vitest';
import { RELEASES, countNew } from '../../src/releases';

test('every release says something, newest first, under a name of its own', () => {
  expect(new Set(RELEASES.map((r) => r.id)).size).toBe(RELEASES.length);
  const dates = RELEASES.map((r) => r.date);
  expect(dates).toEqual([...dates].sort().reverse());
  for (const r of RELEASES) {
    expect(new Date(`${r.date}T00:00`).getTime(), r.id).not.toBeNaN();
    expect(r.title && r.notes.length, r.id).toBeTruthy();
  }
});

test('only what came out since the last visit is new', () => {
  const all = [{ id: 'c' }, { id: 'b' }, { id: 'a' }];
  expect(countNew('c', all)).toBe(0);
  expect(countNew('a', all)).toBe(2);
  expect(countNew(null, all)).toBe(1);
  expect(countNew('gone', all)).toBe(1);
});
