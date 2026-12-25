import type { BookSummary, CollectionDetail, CollectionSummary } from '@athenaeum/shared';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { makeEpub } from '../test/fixtures/epub.ts';
import { sameOrigin, signUp, testApp, uploadAs, withSession } from '../test/helpers.ts';

describe('collections API', async () => {
  const { app } = await testApp();
  let token: string;

  const call = (method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, payload?: object, t = token) =>
    app.inject({ method, url, headers: withSession(t), payload });

  async function addBook(title: string, t = token): Promise<BookSummary> {
    const epub = await makeEpub({ title, files: [{ name: 'c1.xhtml', body: `<p>Text of ${title}.</p>` }] });
    return (await uploadAs(app, t, `${title}.epub`, epub)).json<BookSummary>();
  }

  async function create(name: string, bookIds: string[] = [], t = token) {
    return call('POST', '/api/collections', { name, bookIds }, t);
  }

  let dune: BookSummary;
  let emma: BookSummary;
  let ivanhoe: BookSummary;

  beforeAll(async () => {
    token = await signUp(app, 'collector');
    dune = await addBook('Dune');
    emma = await addBook('Emma');
    ivanhoe = await addBook('Ivanhoe');
  });

  describe('creating', () => {
    it('creates a named collection holding the chosen books', async () => {
      const res = await create('Favorites', [dune.id, emma.id]);
      expect(res.statusCode).toBe(201);
      const created = res.json<CollectionSummary>();
      expect(created).toMatchObject({ name: 'Favorites', bookCount: 2 });
      expect(created.previewBooks.map((b) => b.id).sort()).toEqual([dune.id, emma.id].sort());
    });

    it('can start empty', async () => {
      const res = await create('Someday');
      expect(res.statusCode).toBe(201);
      expect(res.json<CollectionSummary>().bookCount).toBe(0);
    });

    it('trims the name', async () => {
      expect((await create('   Spaced Out   ')).json<CollectionSummary>().name).toBe('Spaced Out');
    });

    it.each([
      ['', 'empty'],
      ['    ', 'only spaces'],
      ['x'.repeat(81), 'over 80 characters'],
    ])('rejects a bad name (%j: %s)', async (name, _why) => {
      expect((await create(name)).statusCode).toBe(400);
    });

    it('rejects a name you already use, whatever its capitalization', async () => {
      await create('Summer Reads');
      const res = await create('summer reads');
      expect(res.statusCode).toBe(409);
      expect(res.json().error).toMatch(/already have a collection/);
    });

    it('ignores a book listed twice', async () => {
      const res = await create('Twice', [dune.id, dune.id]);
      expect(res.json<CollectionSummary>().bookCount).toBe(1);
    });
  });

  describe('reading', () => {
    it('lists your collections alphabetically with their book counts', async () => {
      const t = await signUp(app, 'lister');
      const a = await addBook('A Book', t);
      await create('Zebra', [a.id], t);
      await create('apple', [], t);
      await create('Mango', [a.id], t);
      const list = (await call('GET', '/api/collections', undefined, t)).json<CollectionSummary[]>();
      expect(list.map((c) => [c.name, c.bookCount])).toEqual([
        ['apple', 0],
        ['Mango', 1],
        ['Zebra', 1],
      ]);
    });

    it('shows a collection with its books, most recently added first', async () => {
      const id = (await create('Ordered', [dune.id])).json<CollectionSummary>().id;
      await call('PUT', `/api/collections/${id}/books`, { bookIds: [dune.id, ivanhoe.id] });
      const detail = (await call('GET', `/api/collections/${id}`)).json<CollectionDetail>();
      expect(detail.name).toBe('Ordered');
      expect(detail.books.map((b) => b.title)).toEqual(['Ivanhoe', 'Dune']);
      expect(detail.books[0]).toMatchObject({ id: ivanhoe.id, format: 'epub', chapterCount: 1 });
      expect(new Date(detail.books[0]!.addedToCollectionAt).getTime()).toBeGreaterThanOrEqual(
        new Date(detail.books[1]!.addedToCollectionAt).getTime(),
      );
    });

    it('previews at most four books', async () => {
      const extra = await Promise.all(['F1', 'F2', 'F3'].map((t) => addBook(t)));
      const id = (await create('Five', [dune.id, emma.id, ...extra.map((b) => b.id)])).json<CollectionSummary>().id;
      const summary = (await call('GET', '/api/collections')).json<CollectionSummary[]>().find((c) => c.id === id)!;
      expect(summary.bookCount).toBe(5);
      expect(summary.previewBooks).toHaveLength(4);
    });

    it('lists the ids of every book in it, not just the previewed ones, so search can find any of them', async () => {
      const extra = await Promise.all(['G1', 'G2', 'G3'].map((t) => addBook(t)));
      const ids = [dune.id, emma.id, ...extra.map((b) => b.id)];
      const id = (await create('All Five', ids)).json<CollectionSummary>().id;
      const list = (await call('GET', '/api/collections')).json<CollectionSummary[]>();
      expect([...list.find((c) => c.id === id)!.bookIds].sort()).toEqual([...ids].sort());
    });

    it('gives an empty collection an empty list of book ids', async () => {
      expect((await create('Nothing Yet')).json<CollectionSummary>().bookIds).toEqual([]);
    });
  });

  describe('changing', () => {
    it('renames a collection', async () => {
      const id = (await create('Old Name')).json<CollectionSummary>().id;
      const res = await call('PATCH', `/api/collections/${id}`, { name: 'New Name' });
      expect(res.statusCode).toBe(200);
      expect(res.json<CollectionSummary>().name).toBe('New Name');
      expect((await call('GET', `/api/collections/${id}`)).json<CollectionDetail>().name).toBe('New Name');
    });

    it('refuses to rename onto another collection’s name', async () => {
      await create('Taken');
      const id = (await create('Free')).json<CollectionSummary>().id;
      expect((await call('PATCH', `/api/collections/${id}`, { name: 'TAKEN' })).statusCode).toBe(409);
    });

    it('allows changing only the capitalization of its own name', async () => {
      const id = (await create('lowercase')).json<CollectionSummary>().id;
      expect((await call('PATCH', `/api/collections/${id}`, { name: 'Lowercase' })).statusCode).toBe(200);
    });

    it('replaces the books, keeping the added date of books that stay', async () => {
      const id = (await create('Swap', [dune.id, emma.id])).json<CollectionSummary>().id;
      const before = (await call('GET', `/api/collections/${id}`)).json<CollectionDetail>();
      const duneAdded = before.books.find((b) => b.id === dune.id)!.addedToCollectionAt;

      const res = await call('PUT', `/api/collections/${id}/books`, { bookIds: [dune.id, ivanhoe.id] });
      expect(res.statusCode).toBe(200);
      const after = (await call('GET', `/api/collections/${id}`)).json<CollectionDetail>();
      expect(after.books.map((b) => b.id).sort()).toEqual([dune.id, ivanhoe.id].sort());
      expect(after.books.find((b) => b.id === dune.id)!.addedToCollectionAt).toBe(duneAdded);
    });

    it('deletes a collection but keeps its books on the shelf', async () => {
      const id = (await create('Temporary', [dune.id])).json<CollectionSummary>().id;
      expect((await call('DELETE', `/api/collections/${id}`)).statusCode).toBe(204);
      expect((await call('GET', `/api/collections/${id}`)).statusCode).toBe(404);
      expect((await call('GET', `/api/books/${dune.id}`)).statusCode).toBe(200);
    });

    it('drops a deleted book from its collections', async () => {
      const doomed = await addBook('Doomed');
      const id = (await create('Has Doomed', [doomed.id, emma.id])).json<CollectionSummary>().id;
      await call('DELETE', `/api/books/${doomed.id}`);
      const detail = (await call('GET', `/api/collections/${id}`)).json<CollectionDetail>();
      expect(detail.books.map((b) => b.id)).toEqual([emma.id]);
    });
  });

  describe('ordering', () => {
    const titles = async (id: string) =>
      (await call('GET', `/api/collections/${id}`)).json<CollectionDetail>().books.map((b) => b.title);
    const order = (id: string, bookIds: string[]) => call('PUT', `/api/collections/${id}/order`, { bookIds });

    it('keeps the order you put the books in, on the collection and on its shelf card', async () => {
      const id = (await create('Arranged', [dune.id, emma.id, ivanhoe.id])).json<CollectionSummary>().id;
      expect((await order(id, [emma.id, ivanhoe.id, dune.id])).statusCode).toBe(204);
      expect(await titles(id)).toEqual(['Emma', 'Ivanhoe', 'Dune']);
      const card = (await call('GET', '/api/collections')).json<CollectionSummary[]>().find((c) => c.id === id)!;
      expect(card.previewBooks.map((b) => b.title)).toEqual(['Emma', 'Ivanhoe', 'Dune']);
      expect(card.bookIds).toEqual([emma.id, ivanhoe.id, dune.id]);
    });

    it('does not change when the books were added', async () => {
      const id = (await create('Same Dates', [dune.id, emma.id])).json<CollectionSummary>().id;
      const added = async () =>
        Object.fromEntries(
          (await call('GET', `/api/collections/${id}`)).json<CollectionDetail>().books.map((b) => [b.id, b.addedToCollectionAt]),
        );
      const before = await added();
      await order(id, [dune.id, emma.id]);
      expect(await added()).toEqual(before);
    });

    it('puts books added later in front, leaving the rest as you arranged them', async () => {
      const id = (await create('Growing', [dune.id, emma.id])).json<CollectionSummary>().id;
      await order(id, [emma.id, dune.id]);
      await call('PUT', `/api/collections/${id}/books`, { bookIds: [dune.id, emma.id, ivanhoe.id] });
      expect(await titles(id)).toEqual(['Ivanhoe', 'Emma', 'Dune']);
    });

    it('keeps the order when a book is taken out', async () => {
      const id = (await create('Shrinking', [dune.id, emma.id, ivanhoe.id])).json<CollectionSummary>().id;
      await order(id, [ivanhoe.id, dune.id, emma.id]);
      await call('PUT', `/api/collections/${id}/books`, { bookIds: [emma.id, ivanhoe.id] });
      expect(await titles(id)).toEqual(['Ivanhoe', 'Emma']);
    });

    it('refuses an order that is not exactly the books in the collection', async () => {
      const id = (await create('Strict', [dune.id, emma.id])).json<CollectionSummary>().id;
      await order(id, [dune.id, emma.id]);
      expect((await order(id, [emma.id])).statusCode).toBe(409);
      expect((await order(id, [emma.id, dune.id, ivanhoe.id])).statusCode).toBe(409);
      expect((await order(id, [emma.id, emma.id])).statusCode).toBe(409);
      expect((await order(id, ['nope'])).statusCode).toBe(400);
      expect(await titles(id)).toEqual(['Dune', 'Emma']);
    });
  });

  describe('ordering the collections themselves', () => {
    let arranger: string;
    let ids: Record<'apple' | 'Mango' | 'Zebra', string>;
    const names = async () => (await call('GET', '/api/collections', undefined, arranger)).json<CollectionSummary[]>().map((c) => c.name);
    const order = (collectionIds: unknown[], t = arranger) => call('PUT', '/api/collections/order', { collectionIds }, t);
    const add = async (name: string) => (await create(name, [], arranger)).json<CollectionSummary>().id;

    beforeEach(async () => {
      arranger = await signUp(app, 'arranger');
      ids = { Zebra: await add('Zebra'), apple: await add('apple'), Mango: await add('Mango') };
    });

    it('keeps the order you put them in, instead of alphabetical', async () => {
      expect(await names()).toEqual(['apple', 'Mango', 'Zebra']);
      expect((await order([ids.Mango, ids.Zebra, ids.apple])).statusCode).toBe(204);
      expect(await names()).toEqual(['Mango', 'Zebra', 'apple']);
    });

    it('puts a new collection in front', async () => {
      await order([ids.Mango, ids.Zebra, ids.apple]);
      await add('Nectarine');
      expect(await names()).toEqual(['Nectarine', 'Mango', 'Zebra', 'apple']);
    });

    it('refuses an order that is not exactly your collections', async () => {
      const theirs = (await create('Not Yours')).json<CollectionSummary>().id;
      expect((await order([ids.Zebra, ids.Mango])).statusCode).toBe(409);
      expect((await order([ids.Zebra, ids.Zebra, ids.apple])).statusCode).toBe(409);
      expect((await order([ids.Zebra, ids.Mango, theirs])).statusCode).toBe(409);
      expect((await order(['nope'])).statusCode).toBe(400);
      expect(await names()).toEqual(['apple', 'Mango', 'Zebra']);
    });

    it("cannot arrange another user's collections", async () => {
      const stranger = await signUp(app, 'stranger');
      expect((await order([ids.Zebra, ids.Mango, ids.apple], stranger)).statusCode).toBe(409);
      expect(await names()).toEqual(['apple', 'Mango', 'Zebra']);
    });

    it('requires a signed-in user', async () => {
      const res = await app.inject({ method: 'PUT', url: '/api/collections/order', headers: sameOrigin, payload: { collectionIds: [] } });
      expect(res.statusCode).toBe(401);
    });
  });

  describe('privacy', () => {
    let other: string;
    let mine: string;

    beforeAll(async () => {
      other = await signUp(app, 'stranger');
      mine = (await create('Private', [dune.id])).json<CollectionSummary>().id;
    });

    it("does not list another user's collections", async () => {
      expect((await call('GET', '/api/collections', undefined, other)).json()).toEqual([]);
    });

    it.each([
      ['GET', ''],
      ['PATCH', ''],
      ['PUT', '/books'],
      ['PUT', '/order'],
      ['DELETE', ''],
    ] as const)("returns 404 for %s on another user's collection%s", async (method, suffix) => {
      const res = await call(method, `/api/collections/${mine}${suffix}`, { name: 'Hijacked', bookIds: [] }, other);
      expect(res.statusCode).toBe(404);
      expect((await call('GET', `/api/collections/${mine}`)).json<CollectionDetail>()).toMatchObject({
        name: 'Private',
        books: [expect.objectContaining({ id: dune.id })],
      });
    });

    it("refuses to put another user's book in your collection", async () => {
      const theirs = await addBook('Their Book', other);
      expect((await create('Sneaky', [theirs.id])).statusCode).toBe(400);
      expect((await call('PUT', `/api/collections/${mine}/books`, { bookIds: [theirs.id] })).statusCode).toBe(400);
    });

    it('returns 404 for a malformed id', async () => {
      expect((await call('GET', '/api/collections/not-a-uuid')).statusCode).toBe(404);
    });

    it('requires a signed-in user', async () => {
      expect((await app.inject({ method: 'GET', url: '/api/collections' })).statusCode).toBe(401);
    });
  });
});
