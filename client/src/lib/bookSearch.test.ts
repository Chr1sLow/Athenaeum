import { describe, expect, it } from 'vitest';
import { collectionSummary, summary } from '../test/books.ts';
import { searchBooks, searchCollections } from './bookSearch.ts';

const lantern = summary({ id: 'b1', title: 'The Lantern Road', author: 'Mara Quill' });
const moons = summary({ id: 'b2', title: 'Paper Moons', author: null });
const miserables = summary({ id: 'b3', title: 'Les Misérables', author: 'Victor Hugo' });
const ender = summary({ id: 'b4', title: 'Ender’s Game', author: 'Orson Scott Card' });
const books = [lantern, moons, miserables, ender];

describe('searchBooks', () => {
  it.each([
    ['tern', 'letters from the middle of a title', [lantern]],
    ['PAPER m', 'any capitalization, across words', [moons]],
    ['quill', 'the author', [lantern]],
    ['  moons ', 'despite spaces around the search', [moons]],
    ['miserables', 'a title with an accent', [miserables]],
    ["ender's", 'a title with a curly apostrophe', [ender]],
    ['zzz', 'nothing', []],
  ])('%j matches %s', (query, _what, expected) => {
    expect(searchBooks(books, query)).toEqual(expected);
  });

  it('needs the letters in the order typed', () => {
    expect(searchBooks(books, 'moons paper')).toEqual([]);
  });

  it.each(['', '   '])('returns every book, in the same order, for a blank search (%j)', (query) => {
    expect(searchBooks(books, query)).toEqual(books);
  });
});

describe('searchCollections', () => {
  const favorites = collectionSummary({ id: 'c1', name: 'Favorites', bookIds: ['b1', 'b2'] });
  const someday = collectionSummary({ id: 'c2', name: 'Someday', bookIds: ['b2'] });
  const empty = collectionSummary({ id: 'c3', name: 'Moonlit', bookIds: [] });
  const collections = [favorites, someday, empty];

  it('finds a collection by part of its name', () => {
    expect(searchCollections(collections, books, 'vori')).toEqual([favorites]);
  });

  it('finds every collection holding a matching book, along with those whose name matches', () => {
    expect(searchCollections(collections, books, 'moon')).toEqual([favorites, someday, empty]);
    expect(searchCollections(collections, books, 'lantern')).toEqual([favorites]);
  });

  it('returns every collection for a blank search', () => {
    expect(searchCollections(collections, books, ' ')).toEqual(collections);
  });
});
