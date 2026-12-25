import type { CollectionBook } from '@athenaeum/shared';
import { byTitle } from '../../lib/shelfOrder.ts';

export type CollectionSort = 'custom' | 'added' | 'title';

export const COLLECTION_SORT_OPTIONS = [
  { value: 'custom', label: 'My order' },
  { value: 'added', label: 'Date added' },
  { value: 'title', label: 'A–Z' },
] as const;

const byAdded = (a: CollectionBook, b: CollectionBook) => b.addedToCollectionAt.localeCompare(a.addedToCollectionAt);

/** As you arranged them (the order the server sends), newest-added first, or A–Z by title (ignoring case, "Book 2" before "Book 10"). */
export function sortCollectionBooks(books: CollectionBook[], sort: CollectionSort): CollectionBook[] {
  if (sort === 'custom') return books;
  return [...books].sort(sort === 'title' ? byTitle : byAdded);
}
