import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { collectionDetail, collectionSummary, detail, summary } from '../../test/books.ts';
import { callsTo, mockSignedIn, renderApp } from '../../test/render.tsx';

const SHELF = [
  summary({ id: 'b1', title: 'Dune' }),
  summary({ id: 'b2', title: 'Emma' }),
  summary({ id: 'b3', title: 'Ivanhoe' }),
  summary({ id: 'b4', title: 'anna karenina' }),
];

/** The book tabs on a collection page, in the order shown. */
const tabsShown = () => screen.getAllByRole('tab').map((t) => t.querySelector('[data-title]')?.textContent);

/** Full details for a book in the collection, each with its own chapters. */
const bookDetail = (id: string, title: string) =>
  detail({
    id,
    title,
    chapters: [1, 2].map((n, index) => ({ index, title: `${title} chapter ${n}`, wordCount: 500, read: false })),
  });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('collections on the shelf', () => {
  it('shows each collection with its name, size and a link inside', async () => {
    mockSignedIn({
      'GET /books': { status: 200, body: SHELF },
      'GET /collections': { status: 200, body: [collectionSummary(), collectionSummary({ id: 'c2', name: 'Classics', bookCount: 1 })] },
    });
    renderApp('/?tab=collections');
    const section = await screen.findByRole('tabpanel', { name: /^Collections/ });
    const links = await within(section).findAllByRole('link');
    expect(links.map((a) => [a.getAttribute('href'), a.textContent])).toEqual([
      ['/collections/c1', expect.stringContaining('Favorites')],
      ['/collections/c2', expect.stringContaining('Classics')],
    ]);
    expect(within(links[0]!).getByText('2 books')).toBeInTheDocument();
    expect(within(links[1]!).getByText('1 book')).toBeInTheDocument();
  });

  it('shows the covers of the books inside', async () => {
    mockSignedIn({ 'GET /books': { status: 200, body: SHELF }, 'GET /collections': { status: 200, body: [collectionSummary()] } });
    renderApp('/?tab=collections');
    const section = await screen.findByRole('tabpanel', { name: /^Collections/ });
    const card = await within(section).findByRole('link');
    expect(within(card).getByRole('img', { name: 'Cover of Dune' })).toHaveAttribute('src', '/api/books/b1/cover');
  });

  it('invites you to make one when you have none yet', async () => {
    mockSignedIn({ 'GET /books': { status: 200, body: SHELF }, 'GET /collections': { status: 200, body: [] } });
    renderApp('/?tab=collections');
    const section = await screen.findByRole('tabpanel', { name: /^Collections/ });
    expect(await within(section).findByText(/Group novels into collections/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New collection' })).toBeInTheDocument();
  });

  it('is hidden while the shelf has no books', async () => {
    mockSignedIn({ 'GET /books': { status: 200, body: [] }, 'GET /collections': { status: 200, body: [] } });
    renderApp('/');
    await screen.findByRole('heading', { name: 'Your shelf is empty' });
    expect(screen.queryByRole('tab', { name: /^Collections/ })).not.toBeInTheDocument();
  });
});

describe('creating a collection', () => {
  function createApi(reply: object = { status: 201, body: collectionSummary({ id: 'c9', name: 'Favorites' }) }) {
    return mockSignedIn({
      'GET /books': { status: 200, body: SHELF },
      'GET /collections': { status: 200, body: [] },
      'POST /collections': reply as never,
      'GET /collections/c9': { status: 200, body: collectionDetail({ id: 'c9', books: [] }) },
    });
  }

  async function openDialog() {
    renderApp('/?tab=collections');
    await screen.findByRole('tabpanel', { name: /^Collections/ });
    await userEvent.click(await screen.findByRole('button', { name: 'New collection' }));
    return screen.getByRole('dialog', { name: 'New collection' });
  }

  it('names the collection, puts the ticked books in it, and opens it', async () => {
    const api = createApi();
    const dialog = await openDialog();
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Favorites');
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Dune' }));
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Emma' }));
    expect(within(dialog).getByText('2 selected')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create collection' }));

    await waitFor(() => expect(callsTo(api, 'POST /collections')).toEqual([{ name: 'Favorites', bookIds: ['b1', 'b2'] }]));
    expect(await screen.findByRole('heading', { level: 1, name: 'Favorites' })).toBeInTheDocument();
  });

  it('asks for a name before sending anything', async () => {
    const api = createApi();
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create collection' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Give the collection a name');
    expect(callsTo(api, 'POST /collections')).toHaveLength(0);
  });

  it("shows the server's reason when the name is taken", async () => {
    createApi({ status: 409, body: { error: 'You already have a collection called “Favorites”.' } });
    const dialog = await openDialog();
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Favorites');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create collection' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('already have a collection');
  });

  it('filters the book list by title', async () => {
    createApi();
    const dialog = await openDialog();
    await userEvent.type(within(dialog).getByRole('searchbox', { name: 'Filter books' }), 'iva');
    expect(within(dialog).getAllByRole('checkbox').map((c) => c.getAttribute('aria-label'))).toEqual(['Ivanhoe']);
  });

  it('closes with Escape without saving', async () => {
    const api = createApi();
    const dialog = await openDialog();
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Draft');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(callsTo(api, 'POST /collections')).toHaveLength(0);
  });
});

describe('inside a collection', () => {
  function collectionApi(detail = collectionDetail()) {
    return mockSignedIn({
      'GET /books': { status: 200, body: SHELF },
      'GET /collections': { status: 200, body: [collectionSummary()] },
      'GET /collections/c1': { status: 200, body: detail },
      'GET /books/b1': { status: 200, body: bookDetail('b1', 'Dune') },
      'GET /books/b2': { status: 200, body: bookDetail('b2', 'Emma') },
      'GET /books/b4': { status: 200, body: bookDetail('b4', 'anna karenina') },
      'PATCH /collections/c1': ({ body }) => ({ status: 200, body: collectionSummary(body as object) }),
      'PUT /collections/c1/books': { status: 200, body: collectionSummary() },
      'DELETE /collections/c1': { status: 204 },
    });
  }

  it('shows the name and how many books it holds', async () => {
    collectionApi();
    renderApp('/collections/c1');
    expect(await screen.findByRole('heading', { level: 1, name: 'Favorites' })).toBeInTheDocument();
    expect(screen.getByText('3 books')).toBeInTheDocument();
  });

  it('stands the books on a shelf in the order you arranged them', async () => {
    collectionApi();
    renderApp('/collections/c1');
    await screen.findByRole('heading', { level: 1, name: 'Favorites' });
    expect(screen.getByRole('button', { name: 'My order' })).toHaveAttribute('aria-pressed', 'true');
    expect(tabsShown()).toEqual(['Dune', 'anna karenina', 'Emma']);
  });

  it('can also show them A–Z (ignoring capitalization) or newest first', async () => {
    collectionApi();
    renderApp('/collections/c1');
    await screen.findByRole('heading', { level: 1, name: 'Favorites' });
    await userEvent.click(screen.getByRole('button', { name: 'A–Z' }));
    expect(tabsShown()).toEqual(['anna karenina', 'Dune', 'Emma']);
    await userEvent.click(screen.getByRole('button', { name: 'Date added' }));
    expect(tabsShown()).toEqual(['Dune', 'Emma', 'anna karenina']);
    await userEvent.click(screen.getByRole('button', { name: 'My order' }));
    expect(tabsShown()).toEqual(['Dune', 'anna karenina', 'Emma']);
  });

  it('keeps the same book open when the order changes', async () => {
    collectionApi();
    renderApp('/collections/c1');
    await screen.findByRole('tabpanel', { name: 'Dune' });
    await userEvent.click(screen.getByRole('button', { name: 'A–Z' }));
    expect(screen.getByRole('tab', { name: 'Dune' })).toHaveAttribute('aria-selected', 'true');
  });

  it("opens on the first tab, showing that book's details and chapter list", async () => {
    collectionApi();
    renderApp('/collections/c1');
    const panel = await screen.findByRole('tabpanel', { name: 'Dune' });
    expect(screen.getByRole('tab', { name: 'Dune' })).toHaveAttribute('aria-selected', 'true');
    expect(await within(panel).findByRole('heading', { level: 2, name: 'Dune' })).toBeInTheDocument();
    expect(await within(panel).findByRole('link', { name: /Start reading/ })).toHaveAttribute('href', '/read/b1/1');
    const chapters = within(panel).getByRole('list', { name: 'Chapters' });
    expect(within(chapters).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/read/b1/1', '/read/b1/2']);
    expect(within(chapters).getByText('Dune chapter 1')).toBeInTheDocument();
  });

  it("switches to another book's chapters when you pick its tab", async () => {
    collectionApi();
    const { router } = renderApp('/collections/c1');
    await screen.findByRole('tabpanel', { name: 'Dune' });
    await userEvent.click(screen.getByRole('tab', { name: 'Emma' }));

    const panel = await screen.findByRole('tabpanel', { name: 'Emma' });
    expect(await within(panel).findByText('Emma chapter 2')).toBeInTheDocument();
    expect(within(panel).queryByText('Dune chapter 1')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Emma' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Dune' })).toHaveAttribute('aria-selected', 'false');
    expect(router.state.location.search).toBe('?book=b2');
  });

  it('remembers the chosen tab in the address', async () => {
    collectionApi();
    renderApp('/collections/c1?book=b4');
    const panel = await screen.findByRole('tabpanel', { name: 'anna karenina' });
    expect(await within(panel).findByText('anna karenina chapter 1')).toBeInTheDocument();
  });

  it('moves between tabs with the arrow keys', async () => {
    collectionApi();
    renderApp('/collections/c1');
    await screen.findByRole('tabpanel', { name: 'Dune' });
    screen.getByRole('tab', { name: 'Dune' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'anna karenina' })).toHaveFocus();
    expect(await screen.findByRole('tabpanel', { name: 'anna karenina' })).toBeInTheDocument();
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Emma' })).toHaveFocus();
  });

  it('keeps the collection name as the only top-level heading', async () => {
    collectionApi();
    renderApp('/collections/c1');
    await screen.findByRole('tabpanel', { name: 'Dune' });
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Favorites']);
  });

  it('says so when it is empty', async () => {
    collectionApi(collectionDetail({ books: [] }));
    renderApp('/collections/c1');
    expect(await screen.findByText('No books in this collection yet.')).toBeInTheDocument();
  });

  it('renames it and changes which books it holds', async () => {
    const api = collectionApi();
    renderApp('/collections/c1');
    await screen.findByRole('heading', { level: 1, name: 'Favorites' });
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));

    const dialog = screen.getByRole('dialog', { name: 'Edit collection' });
    const nameField = within(dialog).getByLabelText('Name');
    expect(nameField).toHaveValue('Favorites');
    expect(within(dialog).getByRole('checkbox', { name: 'Dune' })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: 'Ivanhoe' })).not.toBeChecked();

    await userEvent.clear(nameField);
    await userEvent.type(nameField, 'Best Of');
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Dune' }));
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Ivanhoe' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(callsTo(api, 'PATCH /collections/c1')).toEqual([{ name: 'Best Of' }]);
    expect(callsTo(api, 'PUT /collections/c1/books')).toEqual([{ bookIds: ['b2', 'b3', 'b4'] }]);
  });

  it('only sends what changed', async () => {
    const api = collectionApi();
    renderApp('/collections/c1');
    await screen.findByRole('heading', { level: 1, name: 'Favorites' });
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit collection' });
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Ivanhoe' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(callsTo(api, 'PUT /collections/c1/books')).toHaveLength(1));
    expect(callsTo(api, 'PATCH /collections/c1')).toHaveLength(0);
  });

  it('deletes it after you confirm, and returns to the shelf', async () => {
    const api = collectionApi();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { router } = renderApp('/collections/c1');
    await screen.findByRole('heading', { level: 1, name: 'Favorites' });
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('The books stay on your shelf'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(callsTo(api, 'DELETE /collections/c1')).toHaveLength(1);
  });

  it('keeps it when you cancel the delete', async () => {
    const api = collectionApi();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderApp('/collections/c1');
    await screen.findByRole('heading', { level: 1, name: 'Favorites' });
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(callsTo(api, 'DELETE /collections/c1')).toHaveLength(0);
    expect(screen.getByRole('heading', { level: 1, name: 'Favorites' })).toBeInTheDocument();
  });

  it('says so when the collection does not exist', async () => {
    mockSignedIn({ 'GET /collections/nope': { status: 404, body: { error: 'Collection not found' } } });
    renderApp('/collections/nope');
    expect(await screen.findByText("This collection doesn't exist.")).toBeInTheDocument();
  });
});

describe('rearranging a collection', () => {
  /** A server that remembers the order it is sent. `fail` makes it refuse instead. */
  function shelfServer({ fail = false } = {}) {
    let { books, ...rest } = collectionDetail();
    return mockSignedIn({
      'GET /collections/c1': () => ({ status: 200, body: { ...rest, books } }),
      'GET /books/b1': { status: 200, body: bookDetail('b1', 'Dune') },
      'GET /books/b2': { status: 200, body: bookDetail('b2', 'Emma') },
      'GET /books/b4': { status: 200, body: bookDetail('b4', 'anna karenina') },
      'PUT /collections/c1/order': ({ body }) => {
        if (fail) return { status: 409, body: { error: 'The books in this collection have changed since you opened it.' } };
        const { bookIds } = body as { bookIds: string[] };
        books = bookIds.map((id) => books.find((b) => b.id === id)!);
        return { status: 204 };
      },
    });
  }

  /** jsdom does no layout: stand the books 100px apart, in the order they are in the page. */
  function standBooks() {
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
      return [...(this.parentElement?.children ?? [])].indexOf(this) * 100;
    });
  }

  const tab = (name: string) => screen.getByRole('tab', { name });
  const mouse = { pointerId: 1, pointerType: 'mouse', button: 0, clientY: 0 };
  const touch = { pointerId: 2, pointerType: 'touch', button: 0, clientY: 0 };

  async function open(api = shelfServer()) {
    standBooks();
    renderApp('/collections/c1');
    await screen.findByRole('tabpanel', { name: 'Dune' });
    return api;
  }

  it('saves the new order when you drag a book along the shelf', async () => {
    const api = await open();
    fireEvent.pointerDown(tab('Emma'), { ...mouse, clientX: 250 });
    fireEvent.pointerMove(window, { ...mouse, clientX: 150 });
    fireEvent.pointerMove(window, { ...mouse, clientX: 40 });
    fireEvent.pointerUp(window, { ...mouse, clientX: 40 });

    await waitFor(() => expect(tabsShown()).toEqual(['Emma', 'Dune', 'anna karenina']));
    await waitFor(() => expect(callsTo(api, 'PUT /collections/c1/order')).toEqual([{ bookIds: ['b2', 'b1', 'b4'] }]));
    expect(screen.getByRole('status', { name: 'Shelf order' })).toHaveTextContent('Emma is now 1 of 3.');
  });

  it('does not open the book you dragged, or change the one that is open', async () => {
    await open();
    fireEvent.pointerDown(tab('Dune'), { ...mouse, clientX: 50 });
    fireEvent.pointerMove(window, { ...mouse, clientX: 260 });
    fireEvent.pointerUp(window, { ...mouse, clientX: 260 });
    fireEvent.click(tab('Dune'));
    await waitFor(() => expect(tabsShown()).toEqual(['anna karenina', 'Emma', 'Dune']));
    expect(tab('Dune')).toHaveAttribute('aria-selected', 'true');
  });

  it('counts a press that barely moves as a click', async () => {
    const api = await open();
    fireEvent.pointerDown(tab('Emma'), { ...mouse, clientX: 250 });
    fireEvent.pointerMove(window, { ...mouse, clientX: 247 });
    fireEvent.pointerUp(window, { ...mouse, clientX: 247 });
    fireEvent.click(tab('Emma'));
    expect(await screen.findByRole('tabpanel', { name: 'Emma' })).toBeInTheDocument();
    expect(callsTo(api, 'PUT /collections/c1/order')).toHaveLength(0);
  });

  it('puts the book back when you press Escape', async () => {
    const api = await open();
    fireEvent.pointerDown(tab('Emma'), { ...mouse, clientX: 250 });
    fireEvent.pointerMove(window, { ...mouse, clientX: 40 });
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.pointerUp(window, { ...mouse, clientX: 40 });
    expect(tabsShown()).toEqual(['Dune', 'anna karenina', 'Emma']);
    expect(callsTo(api, 'PUT /collections/c1/order')).toHaveLength(0);
  });

  it('on a touch screen, scrolls with a swipe and drags after a hold', async () => {
    const api = await open();
    fireEvent.pointerDown(tab('Emma'), { ...touch, clientX: 250 });
    fireEvent.pointerMove(window, { ...touch, clientX: 40 });
    fireEvent.pointerUp(window, { ...touch, clientX: 40 });
    expect(tabsShown()).toEqual(['Dune', 'anna karenina', 'Emma']);

    fireEvent.pointerDown(tab('Emma'), { ...touch, clientX: 250 });
    await act(() => new Promise((resolve) => setTimeout(resolve, 350)));
    fireEvent.pointerMove(window, { ...touch, clientX: 40 });
    fireEvent.pointerUp(window, { ...touch, clientX: 40 });
    await waitFor(() => expect(callsTo(api, 'PUT /collections/c1/order')).toEqual([{ bookIds: ['b2', 'b1', 'b4'] }]));
  });

  it('moves the open book with Shift and the arrow keys, keeping focus on it', async () => {
    const api = await open();
    tab('Dune').focus();
    await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await waitFor(() => expect(tabsShown()).toEqual(['anna karenina', 'Dune', 'Emma']));
    expect(tab('Dune')).toHaveFocus();
    await waitFor(() => expect(callsTo(api, 'PUT /collections/c1/order')).toEqual([{ bookIds: ['b4', 'b1', 'b2'] }]));
  });

  it('starts your order from what you see when you drag in another order', async () => {
    const api = await open();
    await userEvent.click(screen.getByRole('button', { name: 'A–Z' }));
    fireEvent.pointerDown(tab('Emma'), { ...mouse, clientX: 250 });
    fireEvent.pointerMove(window, { ...mouse, clientX: 40 });
    fireEvent.pointerUp(window, { ...mouse, clientX: 40 });
    await waitFor(() => expect(tabsShown()).toEqual(['Emma', 'anna karenina', 'Dune']));
    expect(screen.getByRole('button', { name: 'My order' })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(callsTo(api, 'PUT /collections/c1/order')).toEqual([{ bookIds: ['b2', 'b4', 'b1'] }]));
  });

  it('puts the books back and says so when the order could not be saved', async () => {
    await open(shelfServer({ fail: true }));
    tab('Dune').focus();
    await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save the new order');
    expect(tabsShown()).toEqual(['Dune', 'anna karenina', 'Emma']);
  });
});
