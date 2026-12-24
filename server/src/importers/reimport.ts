import type { Block } from '@athenaeum/shared';
import { asc, eq, inArray } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { bookFiles, bookImages, books, chapterReads, chapters, progress } from '../db/schema.ts';
import { importBook } from './index.ts';
import { blockText } from './normalize.ts';
import { saveContents } from './saveContents.ts';

type Contents = { title: string; blocks: Block[] };

const letters = (b: Block) => blockText(b).replace(/[^\p{L}\p{N}]+/gu, '');

/** Where an old chapter is now: the same title (the nth one, if titles repeat), else null. */
function findChapter(before: Contents[], after: Contents[], index: number): number | null {
  const title = before[index]?.title;
  const nth = before.slice(0, index).filter((c) => c.title === title).length;
  const same = after.flatMap((c, i) => (c.title === title ? [i] : []));
  return same[nth] ?? null;
}

/** Where an old block's text is now, going by its words, or by how far into the chapter it was. */
function findBlock(before: Block[], after: Block[], index: number): number {
  const start = before[index] ? letters(before[index]).slice(0, 40) : '';
  const guess = Math.round((index / Math.max(1, before.length)) * after.length);
  const matches = start ? after.flatMap((b, i) => (letters(b).includes(start) ? [i] : [])) : [];
  const nearest = matches.sort((a, b) => Math.abs(a - guess) - Math.abs(b - guess))[0];
  return nearest ?? Math.min(guess, Math.max(0, after.length - 1));
}

/**
 * Re-reads each book's stored original file and replaces its text and pictures with what the
 * importers make of it today, so books added before an importer change get it too. Reading
 * progress and read marks move to the same place in the new text; titles, pins and collections
 * are untouched. Every book on every account, or just `bookIds`. One file is loaded at a time.
 */
export async function reimportBooks(db: Db, bookIds?: string[]): Promise<{ updated: number; failed: number }> {
  const ids = await db
    .select({ id: bookFiles.bookId })
    .from(bookFiles)
    .where(bookIds ? inArray(bookFiles.bookId, bookIds) : undefined);

  let updated = 0;
  let failed = 0;
  for (const { id } of ids) {
    const [file] = await db.select({ data: bookFiles.data, filename: bookFiles.filename }).from(bookFiles).where(eq(bookFiles.bookId, id));
    if (!file) continue; // deleted meanwhile
    let imported;
    try {
      imported = (await importBook(file.data, file.filename)).book;
    } catch {
      failed++;
      continue;
    }
    const after = imported.chapters;
    await db.transaction(async (tx) => {
      const before = await tx
        .select({ title: chapters.title, blocks: chapters.blocks })
        .from(chapters)
        .where(eq(chapters.bookId, id))
        .orderBy(asc(chapters.index));
      const [place] = await tx.select().from(progress).where(eq(progress.bookId, id));
      const reads = await tx.select().from(chapterReads).where(eq(chapterReads.bookId, id));

      await tx.delete(chapters).where(eq(chapters.bookId, id));
      await tx.delete(bookImages).where(eq(bookImages.bookId, id));
      await saveContents(tx, id, imported);
      await tx
        .update(books)
        .set({ chapterCount: after.length, wordCount: after.reduce((n, c) => n + c.wordCount, 0) })
        .where(eq(books.id, id));

      if (place) {
        const found = findChapter(before, after, place.chapterIndex);
        const chapterIndex = found ?? Math.min(place.chapterIndex, after.length - 1);
        const blocks = after[chapterIndex]!.blocks;
        const blockIndex = found === null ? 0 : findBlock(before[place.chapterIndex]!.blocks, blocks, place.blockIndex);
        const percent = place.percent >= 100 ? 100 : ((chapterIndex + blockIndex / Math.max(1, blocks.length)) / after.length) * 100;
        await tx
          .update(progress)
          .set({ chapterIndex, blockIndex, percent: Math.round(percent * 100) / 100, updatedAt: place.updatedAt })
          .where(eq(progress.bookId, id));
      }
      await tx.delete(chapterReads).where(eq(chapterReads.bookId, id));
      const moved = new Map(reads.flatMap((r) => {
        const chapterIndex = findChapter(before, after, r.chapterIndex);
        return chapterIndex === null ? [] : [[chapterIndex, { ...r, chapterIndex }] as const];
      }));
      if (moved.size) await tx.insert(chapterReads).values([...moved.values()]);
    });
    updated++;
  }
  return { updated, failed };
}
