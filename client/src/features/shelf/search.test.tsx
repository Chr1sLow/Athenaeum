import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { collectionSummary, summary } from '../../test/books.ts';
import { mockSignedIn, renderApp } from '../../test/render.tsx';

const books = [
  summary({ id: 'b1', title: 'The Lantern Road', author: 'Mara Quill' }),
  summary({ id: 'b2', title: 'Paper Moons', author: 'Ines Vale' }),
  summary({ id: 'b3', title: 'Salt and Ember', author: 'Ines Vale', pinned: true }),
];

const collections = [
  // Salt and Ember is in here but not among the previewed covers.
  collectionSummary({ id: 'c1', name: 'Favorites', bookCount: 2, bookIds: ['b1', 'b3'], previewBooks: [] }),
  collectionSummary({ id: 'c2', name: 'Rainy days', bookCount: 1, bookIds: ['b2'], previewBooks: [] }),
];

function shelfApi() {
  return mockSignedIn({
    'GET /books': { status: 200, body: books },
    'GET /collections': { status: 200, body: collections },
  });
}

const searchBox = () => screen.findByRole('searchbox', { name: 'Search your shelf' });
const bookTitles = () => screen.queryAllByRole('article').map((card) => within(card).getByRole('heading').textContent);
const collectionLinks = () =>
  within(screen.getByRole('tabpanel', { name: /^Collections/ }))
    .queryAllByRole('link')
    .map((link) => link.getAttribute('href'));

describe('searching the shelf', () => {
  it('filters the books with every letter typed, and brings them back when cleared', async () => {
    shelfApi();
    renderApp('/');
    await screen.findAllByRole('article');
    const box = await searchBox();

    await userEvent.type(box, 'a');
    await waitFor(() => expect(bookTitles()).toEqual(['Salt and Ember', 'The Lantern Road', 'Paper Moons']));
    await userEvent.type(box, 'n');
    await waitFor(() => expect(bookTitles()).toEqual(['Salt and Ember', 'The Lantern Road']));
    await userEvent.type(box, 't');
    await waitFor(() => expect(bookTitles()).toEqual(['The Lantern Road']));

    await userEvent.clear(box);
    await waitFor(() => expect(bookTitles()).toHaveLength(3));
  });

  it('finds books by author', async () => {
    shelfApi();
    renderApp('/');
    await userEvent.type(await searchBox(), 'ines');
    await waitFor(() => expect(bookTitles()).toEqual(['Salt and Ember', 'Paper Moons']));
  });

  it('says so when no book matches', async () => {
    shelfApi();
    renderApp('/');
    await userEvent.type(await searchBox(), 'zzz');
    expect(await screen.findByText('No books match “zzz”.')).toBeInTheDocument();
    expect(bookTitles()).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    await waitFor(() => expect(bookTitles()).toHaveLength(3));
    expect(await searchBox()).toHaveValue('');
  });

  it('filters collections by name', async () => {
    shelfApi();
    renderApp('/?tab=collections');
    await userEvent.type(await searchBox(), 'rainy');
    await waitFor(() => expect(collectionLinks()).toEqual(['/collections/c2']));
  });

  it('filters collections by the books in them, including ones not shown on the cover', async () => {
    shelfApi();
    renderApp('/?tab=collections');
    await userEvent.type(await searchBox(), 'ember');
    await waitFor(() => expect(collectionLinks()).toEqual(['/collections/c1']));
  });

  it('says so when no collection matches', async () => {
    shelfApi();
    renderApp('/?tab=collections&q=zzz');
    expect(await screen.findByText('No collections match “zzz”, by name or by the books in them.')).toBeInTheDocument();
    expect(screen.queryByText('No collections yet')).not.toBeInTheDocument();
  });

  it('keeps the search when you switch tabs, and counts the matches on both', async () => {
    shelfApi();
    renderApp('/');
    await userEvent.type(await searchBox(), 'paper');
    expect(await screen.findByRole('tab', { name: 'Books 1' })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('tab', { name: 'Collections 1' }));
    await waitFor(() => expect(collectionLinks()).toEqual(['/collections/c2']));
    expect(await searchBox()).toHaveValue('paper');
  });

  it('keeps the search in the address, so a reload or Back shows the same results', async () => {
    shelfApi();
    const { router } = renderApp('/?q=moons');
    await waitFor(() => expect(bookTitles()).toEqual(['Paper Moons']));
    const box = await searchBox();
    expect(box).toHaveValue('moons');

    await userEvent.clear(box);
    await userEvent.type(box, 'salt');
    await waitFor(() => expect(router.state.location.search).toBe('?q=salt'));
    await userEvent.clear(box);
    await waitFor(() => expect(router.state.location.search).toBe(''));
  });

  it('lets you fix a letter in the middle without losing your place', async () => {
    shelfApi();
    renderApp('/?q=mons');
    const box = await searchBox();
    await userEvent.type(box, 'o', { initialSelectionStart: 1, initialSelectionEnd: 1 });
    await userEvent.keyboard('X');
    expect(box).toHaveValue('moXons');
  });

  it('clears the box when you go back to the whole shelf with the logo', async () => {
    shelfApi();
    renderApp('/');
    await userEvent.type(await searchBox(), 'moons');
    await waitFor(() => expect(bookTitles()).toEqual(['Paper Moons']));
    await userEvent.click(screen.getByRole('link', { name: 'Athenaeum' }));
    await waitFor(() => expect(bookTitles()).toHaveLength(3));
    expect(await searchBox()).toHaveValue('');
  });

  it('takes you to the matching books when you search from another page, still typing', async () => {
    shelfApi();
    const { router } = renderApp('/book/b1');
    const box = await searchBox();
    await userEvent.type(box, 'moons');
    await waitFor(() => expect(bookTitles()).toEqual(['Paper Moons']));
    expect(router.state.location.search).toBe('?q=moons');
    expect(box).toHaveFocus();
    expect(box).toHaveValue('moons');
  });

  it('takes you to the matching collections when you search from a collection', async () => {
    shelfApi();
    renderApp('/collections/c1');
    await userEvent.type(await searchBox(), 'rainy');
    expect(await screen.findByRole('tab', { name: 'Collections 1' })).toHaveAttribute('aria-selected', 'true');
    expect(collectionLinks()).toEqual(['/collections/c2']);
  });
});
