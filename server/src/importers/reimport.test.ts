import type { Block, BookDetail, BookSummary, Chapter } from '@athenaeum/shared';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { bookFiles, chapterReads, chapters, progress } from '../db/schema.ts';
import { makeEpub } from '../test/fixtures/epub.ts';
import { signUp, testApp, uploadAs, withSession } from '../test/helpers.ts';
import { reimportBooks } from './reimport.ts';

describe('reimportBooks', async () => {
  const { app, db } = await testApp();
  const token = await signUp(app);
  const get = async <T>(url: string) => (await app.inject({ url: `/api/books/${url}`, headers: withSession(token) })).json<T>();
  const epub = await makeEpub({
    title: 'T',
    files: [
      { name: 'part.xhtml', body: '<h1>BOOK ONE</h1>' },
      { name: 'c1.xhtml', body: '<p>The first line.</p><p>She <span class="i">waited</span> there.</p><p>The last line.</p>' },
      { name: 'c2.xhtml', body: '<p>Second chapter.</p>' },
    ],
    toc: [
      { label: 'Part One', href: 'part.xhtml' },
      { label: 'One', href: 'c1.xhtml' },
      { label: 'Two', href: 'c2.xhtml' },
    ],
    css: '.i { font-style: italic }',
  });
  /** What an older importer stored: no formatting, and an extra chapter in front. */
  const OLD: { title: string; blocks: Block[] }[] = [
    { title: 'Contents', blocks: [{ type: 'p', text: 'One, Two' }] },
    { title: 'One', blocks: ['The first line.', 'She waited there.', 'The last line.'].map((text) => ({ type: 'p', text })) },
    { title: 'Two', blocks: [{ type: 'p', text: 'Second chapter.' }] },
  ];
  const uploadOld = async () => {
    const { id } = (await uploadAs(app, token, 't.epub', epub, 'application/epub+zip')).json<BookSummary>();
    await db.delete(chapters).where(eq(chapters.bookId, id));
    await db.insert(chapters).values(OLD.map((c, index) => ({ bookId: id, index, wordCount: 1, ...c })));
    return id;
  };

  it('rebuilds the text from the original file and keeps the reading place', async () => {
    const id = await uploadOld();
    await db.insert(progress).values({ bookId: id, chapterIndex: 1, blockIndex: 1, percent: 44 });
    await db.insert(chapterReads).values([{ bookId: id, chapterIndex: 0 }, { bookId: id, chapterIndex: 2 }]);

    expect(await reimportBooks(db, [id])).toEqual({ updated: 1, failed: 0 });

    const book = await get<BookDetail>(id);
    expect(book.chapters.map((c) => [c.title, c.read])).toEqual([['One', false], ['Two', true]]);
    expect(book.chapterCount).toBe(2);
    const one = await get<Chapter>(`${id}/chapters/0`);
    expect(one.blocks[2]).toEqual({ type: 'p', text: 'She waited there.', html: 'She <i>waited</i> there.' });
    // Block 1 of chapter 1 is now block 2 of chapter 0: the part heading went in front of it.
    expect(book.progress).toMatchObject({ chapterIndex: 0, blockIndex: 2, percent: 25 });
  });

  it('leaves a book alone when its file can no longer be read', async () => {
    const id = await uploadOld();
    await db.update(bookFiles).set({ data: Buffer.from('broken') }).where(eq(bookFiles.bookId, id));
    expect(await reimportBooks(db, [id])).toEqual({ updated: 0, failed: 1 });
    expect((await get<BookDetail>(id)).chapters.map((c) => c.title)).toEqual(['Contents', 'One', 'Two']);
  });
});
