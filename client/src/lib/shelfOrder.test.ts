import { describe, expect, it } from 'vitest';
import { arrange, byTitle, moveItem } from './shelfOrder.ts';

const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

describe('shelf order', () => {
  it('puts items in the given order, with ones it does not mention in front', () => {
    expect(arrange(items, ['c', 'a']).map((i) => i.id)).toEqual(['b', 'c', 'a']);
  });

  it('moves one item forwards or backwards without changing the original', () => {
    const list = ['a', 'b', 'c'];
    expect(moveItem(list, 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveItem(list, 2, 0)).toEqual(['c', 'a', 'b']);
    expect(list).toEqual(['a', 'b', 'c']);
  });

  it('sorts titles without minding capitals, and numbers by size', () => {
    const titles = ['Book 10', 'dune', 'Book 2', 'Austen'].map((title) => ({ title }));
    expect(titles.sort(byTitle).map((t) => t.title)).toEqual(['Austen', 'Book 2', 'Book 10', 'dune']);
  });
});
