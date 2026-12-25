import type { BookSummary, CollectionSummary } from '@athenaeum/shared';
import { act, createEvent, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { collectionSummary, summary } from '../../test/books.ts';
import { callsTo, mockSignedIn, renderApp } from '../../test/render.tsx';
import { mouse, standBooks, touch } from '../../test/standBooks.ts';

const titles = () => screen.queryAllByRole('article').map((card) => within(card).getByRole('heading').textContent);
const card = (title: string) => screen.getAllByRole('article').find((el) => within(el).queryByRole('heading', { name: title }))!;
const link = (title: string) => within(card(title)).getByRole('link');

/** Presses at the first point, moves to the second and lets go there. */
function drag(el: HTMLElement, from: [number, number], to: [number, number]) {
  fireEvent.pointerDown(el, { ...mouse, clientX: from[0], clientY: from[1] });
  fireEvent.pointerMove(window, { ...mouse, clientX: to[0], clientY: to[1] });
  fireEvent.pointerUp(window, { ...mouse, clientX: to[0], clientY: to[1] });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('rearranging the books', () => {
  /** Four books in the server's order. It remembers the order it is sent, or refuses it with `fail`. */
  function shelfServer({ fail = false, pinned = [] as string[] } = {}) {
    let books: BookSummary[] = [
      summary({ id: 'b1', title: 'Dune', lastReadAt: '2026-11-23T10:00:00.000Z' }),
      summary({ id: 'b2', title: 'Emma', lastReadAt: '2026-11-25T10:00:00.000Z' }),
      summary({ id: 'b3', title: 'Ivanhoe' }),
      summary({ id: 'b4', title: 'anna karenina' }),
    ].map((b) => ({ ...b, pinned: pinned.includes(b.id) }));
    return mockSignedIn({
      'GET /books': () => ({ status: 200, body: books }),
      'PUT /books/order': ({ body }) => {
        if (fail) return { status: 409, body: { error: 'The books on your shelf have changed since you opened it.' } };
        books = (body as { bookIds: string[] }).bookIds.map((id) => books.find((b) => b.id === id)!);
        return { status: 204 };
      },
    });
  }

  async function open(api = shelfServer(), path = '/', perRow = Infinity) {
    standBooks(perRow);
    const { router } = renderApp(path);
    await screen.findAllByRole('article');
    return { api, router };
  }

  it('saves the new order when you drag a book', async () => {
    const { api } = await open();
    drag(card('Ivanhoe'), [250, 300], [50, 300]);
    await waitFor(() => expect(titles()).toEqual(['Ivanhoe', 'Dune', 'Emma', 'anna karenina']));
    await waitFor(() => expect(callsTo(api, 'PUT /books/order')).toEqual([{ bookIds: ['b3', 'b1', 'b2', 'b4'] }]));
    expect(screen.getByRole('status', { name: 'Shelf order' })).toHaveTextContent('Ivanhoe is now 1 of 4.');
  });

  it('moves a book between shelves', async () => {
    const { api } = await open(shelfServer(), '/', 2);
    // From the start of the second shelf to the end of the first.
    drag(card('Ivanhoe'), [50, 300], [150, 100]);
    await waitFor(() => expect(callsTo(api, 'PUT /books/order')).toEqual([{ bookIds: ['b1', 'b3', 'b2', 'b4'] }]));
  });

  it('does not open the book you dragged', async () => {
    const { router } = await open();
    drag(card('Dune'), [50, 300], [150, 300]);
    fireEvent.click(link('Dune'));
    await waitFor(() => expect(titles()).toEqual(['Emma', 'Dune', 'Ivanhoe', 'anna karenina']));
    expect(router.state.location.pathname).toBe('/');
  });

  it('still opens a book you click', async () => {
    const { router } = await open();
    drag(card('Dune'), [50, 300], [52, 300]);
    fireEvent.click(link('Dune'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/book/b1'));
  });

  it("stops the browser's own dragging of links and pictures", async () => {
    await open();
    const event = createEvent.dragStart(link('Dune'));
    fireEvent(link('Dune'), event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('does not pick a book up by its options button', async () => {
    const { api } = await open();
    drag(within(card('Ivanhoe')).getByRole('button', { name: 'Options for Ivanhoe' }), [250, 300], [50, 300]);
    await act(() => new Promise((resolve) => setTimeout(resolve, 250)));
    expect(callsTo(api, 'PUT /books/order')).toHaveLength(0);
  });

  it('keeps pinned books in front, whatever you drag past them', async () => {
    const { api } = await open(shelfServer({ pinned: ['b1'] }));
    drag(card('Ivanhoe'), [250, 300], [0, 300]);
    await waitFor(() => expect(titles()).toEqual(['Dune', 'Ivanhoe', 'Emma', 'anna karenina']));
    expect(callsTo(api, 'PUT /books/order')).toEqual([{ bookIds: ['b1', 'b3', 'b2', 'b4'] }]);

    await waitFor(() => expect(screen.getByRole('status', { name: 'Shelf order' })).toHaveTextContent('Ivanhoe'));
    link('Ivanhoe').focus();
    await userEvent.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    expect(titles()).toEqual(['Dune', 'Ivanhoe', 'Emma', 'anna karenina']);
  });

  it('moves the focused book with Shift and the arrow keys, keeping focus on it', async () => {
    const { api } = await open(shelfServer(), '/', 2);
    link('Dune').focus();
    await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await waitFor(() => expect(titles()).toEqual(['Emma', 'Dune', 'Ivanhoe', 'anna karenina']));
    expect(link('Dune')).toHaveFocus();
    await userEvent.keyboard('{Shift>}{ArrowDown}{/Shift}');
    await waitFor(() => expect(titles()).toEqual(['Emma', 'Ivanhoe', 'anna karenina', 'Dune']));
    expect(link('Dune')).toHaveFocus();
    await waitFor(() => expect(callsTo(api, 'PUT /books/order').at(-1)).toEqual({ bookIds: ['b2', 'b3', 'b4', 'b1'] }));
  });

  it('on a touch screen, scrolls with a swipe and drags after a hold', async () => {
    const { api } = await open();
    fireEvent.pointerDown(card('Ivanhoe'), { ...touch, clientX: 250 });
    fireEvent.pointerMove(window, { ...touch, clientX: 50 });
    fireEvent.pointerUp(window, { ...touch, clientX: 50 });
    expect(titles()).toEqual(['Dune', 'Emma', 'Ivanhoe', 'anna karenina']);

    fireEvent.pointerDown(card('Ivanhoe'), { ...touch, clientX: 250 });
    await act(() => new Promise((resolve) => setTimeout(resolve, 350)));
    fireEvent.pointerMove(window, { ...touch, clientX: 50 });
    fireEvent.pointerUp(window, { ...touch, clientX: 50 });
    await waitFor(() => expect(callsTo(api, 'PUT /books/order')).toEqual([{ bookIds: ['b3', 'b1', 'b2', 'b4'] }]));
  });

  it('can show the books by when you last read them, or A to Z, and keeps that in the address', async () => {
    const { router } = await open();
    expect(screen.getByRole('button', { name: 'My order' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Recent' }));
    await waitFor(() => expect(titles()).toEqual(['Emma', 'Dune', 'Ivanhoe', 'anna karenina']));
    await userEvent.click(screen.getByRole('button', { name: 'A–Z' }));
    await waitFor(() => expect(titles()).toEqual(['anna karenina', 'Dune', 'Emma', 'Ivanhoe']));
    expect(router.state.location.search).toBe('?sort=title');
  });

  it('starts your order from what you see when you drag in another order', async () => {
    const { api, router } = await open(shelfServer(), '/?sort=title');
    drag(card('Ivanhoe'), [350, 300], [50, 300]);
    await waitFor(() => expect(callsTo(api, 'PUT /books/order')).toEqual([{ bookIds: ['b3', 'b4', 'b1', 'b2'] }]));
    await waitFor(() => expect(titles()).toEqual(['Ivanhoe', 'anna karenina', 'Dune', 'Emma']));
    expect(screen.getByRole('button', { name: 'My order' })).toHaveAttribute('aria-pressed', 'true');
    expect(router.state.location.search).toBe('');
  });

  it('leaves the order alone while a search hides some of the books', async () => {
    const { api } = await open(shelfServer(), '/?q=n');
    expect(titles()).toEqual(['Dune', 'Ivanhoe', 'anna karenina']);
    drag(card('Ivanhoe'), [150, 300], [0, 300]);
    await act(() => new Promise((resolve) => setTimeout(resolve, 250)));
    expect(callsTo(api, 'PUT /books/order')).toHaveLength(0);
  });

  it('puts the books back and says so when the order could not be saved', async () => {
    await open(shelfServer({ fail: true }));
    drag(card('Ivanhoe'), [250, 300], [50, 300]);
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save the new order');
    await waitFor(() => expect(titles()).toEqual(['Dune', 'Emma', 'Ivanhoe', 'anna karenina']));
  });
});

describe('rearranging the collections', () => {
  it('saves the new order when you drag a collection', async () => {
    let collections: CollectionSummary[] = [
      collectionSummary({ id: 'c1', name: 'Favorites' }),
      collectionSummary({ id: 'c2', name: 'Rainy days' }),
      collectionSummary({ id: 'c3', name: 'To read next' }),
    ];
    const api = mockSignedIn({
      'GET /books': { status: 200, body: [summary({ id: 'b1' }), summary({ id: 'b2', title: 'Emma' })] },
      'GET /collections': () => ({ status: 200, body: collections }),
      'PUT /collections/order': ({ body }) => {
        collections = (body as { collectionIds: string[] }).collectionIds.map((id) => collections.find((c) => c.id === id)!);
        return { status: 204 };
      },
    });
    standBooks();
    const { router } = renderApp('/?tab=collections');
    const names = () => within(screen.getByRole('list', { name: 'Your collections' })).getAllByRole('heading').map((h) => h.textContent);
    const favorites = await screen.findByRole('link', { name: /Favorites/ });

    drag(favorites, [50, 300], [250, 300]);
    fireEvent.click(favorites);
    await waitFor(() => expect(names()).toEqual(['Rainy days', 'To read next', 'Favorites']));
    await waitFor(() => expect(callsTo(api, 'PUT /collections/order')).toEqual([{ collectionIds: ['c2', 'c3', 'c1'] }]));
    expect(router.state.location.pathname).toBe('/');
  });
});
