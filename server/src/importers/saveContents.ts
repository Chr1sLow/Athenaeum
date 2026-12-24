import type { Block } from '@athenaeum/shared';
import type { Db } from '../db/client.ts';
import { bookImages, chapters } from '../db/schema.ts';
import type { ImportedBook } from './types.ts';

/** A transaction, or the database itself. */
type Tx = Pick<Db, 'insert'>;

/** Stores a book's chapters and the pictures they show. */
export async function saveContents(tx: Tx, bookId: string, imported: ImportedBook): Promise<void> {
  const imageIds = new Map<string, string>();
  for (const img of imported.images) {
    const [row] = await tx.insert(bookImages).values({ bookId, mime: img.mime, data: img.data }).returning({ id: bookImages.id });
    imageIds.set(img.key, row!.id);
  }

  const rows = imported.chapters.map((c, index) => ({
    bookId,
    index,
    title: c.title,
    wordCount: c.wordCount,
    blocks: c.blocks.map((b): Block => (b.type === 'img' ? { ...b, imageId: imageIds.get(b.imageId)! } : b)),
    gallery: c.gallery.map(({ key, width, height }) => ({ imageId: imageIds.get(key)!, width, height })),
  }));
  for (let i = 0; i < rows.length; i += 500) await tx.insert(chapters).values(rows.slice(i, i + 500));
}
