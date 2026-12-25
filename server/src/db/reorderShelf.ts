import { eq, sql } from 'drizzle-orm';
import type { Db } from './client.ts';
import type { books, collections } from './schema.ts';

/** Puts a user's books, or their collections, in this order. False (and no change) unless `ids` is exactly all of them. */
export async function reorderShelf(
  db: Db,
  table: typeof books | typeof collections,
  userId: string,
  ids: string[],
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const owned = await tx.select({ id: table.id }).from(table).where(eq(table.userId, userId)).for('update');
    const wanted = new Set(ids);
    if (ids.length !== owned.length || !owned.every((row) => wanted.has(row.id))) return false;
    if (!ids.length) return true;
    await tx
      .update(table)
      .set({ shelfPosition: sql`array_position(${`{${ids.join(',')}}`}::uuid[], ${table.id})` })
      .where(eq(table.userId, userId));
    return true;
  });
}
