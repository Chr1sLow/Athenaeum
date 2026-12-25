import type { BookSummary } from '@athenaeum/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { collectionSummary, summary } from '../../test/books.ts';
import { callsTo, mockSignedIn, renderApp } from '../../test/render.tsx';

describe('shelf', () => {
  it('shows each book as a card with its title and author, without a file-format label', async () => {
    mockSignedIn({
      'GET /books': {
        status: 200,
        body: [summary({ id: 'b1', title: 'The Lantern Road', format: 'epub' }), summary({ id: 'b2', title: 'Paper Moons', author: null, format: 'pdf' })],
      },
    });
    renderApp('/');
    const cards = await screen.findAllByRole('article');
    expect(cards).toHaveLength(2);
    expect(within(cards[0]!).getByRole('heading', { name: 'The Lantern Road' })).toBeInTheDocument();
    expect(within(cards[0]!).getByText('Mara Quill')).toBeInTheDocument();
    expect(within(cards[0]!).queryByText('EPUB')).not.toBeInTheDocument();
    expect(within(cards[1]!).queryByText('PDF')).not.toBeInTheDocument();
  });

  it('marks pinned books, and only those', async () => {
    mockSignedIn({
      'GET /books': { status: 200, body: [summary({ id: 'b1', pinned: true }), summary({ id: 'b2', title: 'Paper Moons' })] },
    });
    renderApp('/');
    const [pinned, unpinned] = await screen.findAllByRole('article');
    expect(within(pinned!).getByRole('img', { name: 'Pinned' })).toBeInTheDocument();
    expect(within(unpinned!).queryByRole('img', { name: 'Pinned' })).not.toBeInTheDocument();
  });

  it('shows how far you have read, only once you have started', async () => {
    mockSignedIn({
      'GET /books': { status: 200, body: [summary({ id: 'b1', percent: 45.4 }), summary({ id: 'b2', title: 'Unread', percent: 0 })] },
    });
    renderApp('/');
    const [started, unread] = await screen.findAllByRole('article');
    expect(within(started!).getByText('45%')).toBeInTheDocument();
    expect(within(unread!).queryByText(/%$/)).not.toBeInTheDocument();
  });

  it("uses the book's cover image when it has one", async () => {
    mockSignedIn({ 'GET /books': { status: 200, body: [summary({ id: 'b1', hasCover: true })] } });
    renderApp('/');
    const card = await screen.findByRole('article');
    expect(within(card).getByRole('img', { name: 'Cover of The Lantern Road' })).toHaveAttribute('src', '/api/books/b1/cover');
  });

  it('draws a title cover for books without an image', async () => {
    mockSignedIn({ 'GET /books': { status: 200, body: [summary({ id: 'b1', hasCover: false })] } });
    renderApp('/');
    const card = await screen.findByRole('article');
    expect(within(card).queryByRole('img', { name: /Cover of/ })).not.toBeInTheDocument();
    expect(within(card).getByTestId('generated-cover')).toHaveTextContent('The Lantern Road');
  });

  it("opens the book's page with its chapter list", async () => {
    mockSignedIn({ 'GET /books': { status: 200, body: [summary({ id: 'b1', chapterIndex: 2 })] } });
    renderApp('/');
    const card = await screen.findByRole('article');
    expect(within(card).getByRole('link')).toHaveAttribute('href', '/book/b1');
  });

  it('shows the empty state when there are no books, with one Add book button and no tabs', async () => {
    mockSignedIn({ 'GET /books': { status: 200, body: [] } });
    renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Your shelf is empty' })).toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Add book' })).toHaveLength(1);
  });
});

describe('shelf tabs', () => {
  function shelfApi() {
    return mockSignedIn({
      'GET /books': { status: 200, body: [summary({ id: 'b1' }), summary({ id: 'b2', title: 'Paper Moons' })] },
      'GET /collections': { status: 200, body: [collectionSummary()] },
    });
  }

  it('opens on Books, with how many there are of each', async () => {
    shelfApi();
    renderApp('/');
    const books = await screen.findByRole('tab', { name: 'Books 2' });
    expect(books).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('tab', { name: 'Collections 1' })).toHaveAttribute('aria-selected', 'false');
    expect(within(screen.getByRole('tabpanel')).getAllByRole('article')).toHaveLength(2);
  });

  it('offers Add book beside the Books tab, and New collection beside the Collections tab', async () => {
    shelfApi();
    renderApp('/');
    expect(await screen.findByRole('button', { name: 'Add book' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New collection' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: /^Collections/ }));
    expect(screen.getByRole('button', { name: 'New collection' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add book' })).not.toBeInTheDocument();
  });

  it('shows the collections in place of the books', async () => {
    shelfApi();
    renderApp('/');
    await userEvent.click(await screen.findByRole('tab', { name: /^Collections/ }));
    const panel = screen.getByRole('tabpanel', { name: /^Collections/ });
    expect(within(panel).getByRole('link', { name: /Favorites/ })).toHaveAttribute('href', '/collections/c1');
    expect(within(panel).queryByRole('article')).not.toBeInTheDocument();
  });

  it('keeps the tab in the address, so ?tab=collections opens on Collections', async () => {
    shelfApi();
    renderApp('/?tab=collections');
    expect(await screen.findByRole('tab', { name: /^Collections/ })).toHaveAttribute('aria-selected', 'true');
  });
});

describe('deleting a book', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** Two books, both in "Favorites". DELETE /books/b1 succeeds (or fails with `deleteReply`) and the server state follows. */
  function shelfApi(deleteReply?: { status: number; body?: unknown }) {
    let shelf: BookSummary[] = [summary({ id: 'b1', title: 'The Lantern Road' }), summary({ id: 'b2', title: 'Paper Moons' })];
    const favorites = () =>
      collectionSummary({ bookCount: shelf.length, previewBooks: shelf.map((b) => ({ id: b.id, title: b.title, hasCover: false })) });
    return mockSignedIn({
      'GET /books': () => ({ status: 200, body: shelf }),
      'GET /collections': () => ({ status: 200, body: [favorites()] }),
      'DELETE /books/b1': () => {
        if (deleteReply) return deleteReply;
        shelf = shelf.filter((b) => b.id !== 'b1');
        return { status: 204 };
      },
    });
  }

  async function openMenu(title: string) {
    renderApp('/');
    await userEvent.click(await screen.findByRole('button', { name: `Options for ${title}` }));
    return screen.getByRole('menu', { name: `Options for ${title}` });
  }

  it('gives each book an options menu with Delete in it', async () => {
    shelfApi();
    renderApp('/');
    const cards = await screen.findAllByRole('article');
    expect(within(cards[0]!).getByRole('button', { name: 'Options for The Lantern Road' })).toBeInTheDocument();
    expect(within(cards[1]!).getByRole('button', { name: 'Options for Paper Moons' })).toBeInTheDocument();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await userEvent.click(within(cards[0]!).getByRole('button', { name: 'Options for The Lantern Road' }));
    expect(screen.getByRole('menuitem', { name: 'Delete' })).toBeInTheDocument();
  });

  it('deletes the book after you confirm, and takes it off the shelf and out of its collections', async () => {
    const api = shelfApi();
    const menu = await openMenu('The Lantern Road');
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Delete' }));

    const dialog = screen.getByRole('dialog', { name: 'Delete “The Lantern Road”?' });
    expect(callsTo(api, 'DELETE /books/b1')).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete book' }));
    await waitFor(() => expect(callsTo(api, 'DELETE /books/b1')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'The Lantern Road' })).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Paper Moons' })).toBeInTheDocument();
    // The collection card refetches: it now holds one book.
    await userEvent.click(screen.getByRole('tab', { name: /^Collections/ }));
    const collections = screen.getByRole('tabpanel', { name: /^Collections/ });
    expect(await within(collections).findByText('1 book')).toBeInTheDocument();
  });

  it('keeps the book when you cancel', async () => {
    const api = shelfApi();
    const menu = await openMenu('The Lantern Road');
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Delete' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Options for The Lantern Road' })).toHaveFocus();

    expect(callsTo(api, 'DELETE /books/b1')).toHaveLength(0);
    expect(screen.getByRole('heading', { name: 'The Lantern Road' })).toBeInTheDocument();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it("says why when the server can't delete it, and keeps it on the shelf", async () => {
    shelfApi({ status: 500, body: { error: 'Something went wrong.' } });
    const menu = await openMenu('The Lantern Road');
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Delete' }));

    await userEvent.click(screen.getByRole('button', { name: 'Delete book' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong.');
    expect(screen.getByRole('heading', { name: 'The Lantern Road' })).toBeInTheDocument();
  });
});

describe('pinned books', () => {
  const shelfRegion = () => screen.getByRole('tabpanel', { name: /^Books/ });
  const titlesIn = (region: HTMLElement) => within(region).getAllByRole('article').map((card) => within(card).getByRole('heading').textContent);

  /** Three books, in the server's order (most recently read first). `PUT /books/:id/pin` updates the server state. */
  function pinApi(pinned: string[] = []) {
    let shelf: BookSummary[] = [
      summary({ id: 'b1', title: 'The Lantern Road' }),
      summary({ id: 'b2', title: 'Paper Moons' }),
      summary({ id: 'b3', title: 'Salt and Ember' }),
    ].map((b) => ({ ...b, pinned: pinned.includes(b.id) }));
    const pin =
      (id: string) =>
      ({ body }: { body: unknown }) => {
        const { pinned: value } = body as { pinned: boolean };
        shelf = shelf.map((b) => (b.id === id ? { ...b, pinned: value } : b));
        return { status: 204 };
      };
    return mockSignedIn({
      'GET /books': () => ({ status: 200, body: shelf }),
      'PUT /books/b1/pin': pin('b1'),
      'PUT /books/b2/pin': pin('b2'),
      'PUT /books/b3/pin': pin('b3'),
    });
  }

  it('puts pinned books at the front of the shelf, then the rest, each in the usual order', async () => {
    pinApi(['b2', 'b3']);
    renderApp('/');
    await screen.findAllByRole('article');
    expect(titlesIn(shelfRegion())).toEqual(['Paper Moons', 'Salt and Ember', 'The Lantern Road']);
  });

  it('shows each book once, with no separate Pinned section', async () => {
    pinApi(['b3']);
    renderApp('/');
    await screen.findAllByRole('article');
    expect(screen.queryByRole('region', { name: 'Pinned' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Pinned' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(screen.getAllByRole('heading', { name: 'Salt and Ember' })).toHaveLength(1);
  });

  it('keeps the usual order when nothing is pinned', async () => {
    pinApi();
    renderApp('/');
    await screen.findAllByRole('article');
    expect(titlesIn(shelfRegion())).toEqual(['The Lantern Road', 'Paper Moons', 'Salt and Ember']);
    expect(screen.queryByText(/Pin your favourite novels/)).not.toBeInTheDocument();
  });

  it('moves a book to the front when you pin it', async () => {
    const api = pinApi();
    renderApp('/');
    await screen.findAllByRole('article');
    await userEvent.click(within(shelfRegion()).getByRole('button', { name: 'Options for Salt and Ember' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Pin' }));

    expect(callsTo(api, 'PUT /books/b3/pin')).toEqual([{ pinned: true }]);
    await waitFor(() => expect(titlesIn(shelfRegion())).toEqual(['Salt and Ember', 'The Lantern Road', 'Paper Moons']));
  });

  it('moves a book back to its usual place when you unpin it', async () => {
    const api = pinApi(['b3']);
    renderApp('/');
    await screen.findAllByRole('article');
    expect(titlesIn(shelfRegion())).toEqual(['Salt and Ember', 'The Lantern Road', 'Paper Moons']);
    await userEvent.click(within(shelfRegion()).getByRole('button', { name: 'Options for Salt and Ember' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Unpin' }));

    expect(callsTo(api, 'PUT /books/b3/pin')).toEqual([{ pinned: false }]);
    await waitFor(() => expect(titlesIn(shelfRegion())).toEqual(['The Lantern Road', 'Paper Moons', 'Salt and Ember']));
  });
});
