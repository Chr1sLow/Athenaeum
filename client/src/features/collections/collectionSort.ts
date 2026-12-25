import type { CollectionBook } from '@athenaeum/shared';

export type CollectionSort = 'custom' | 'added' | 'title';

export const COLLECTION_SORT_OPTIONS = [
  { value: 'custom', label: 'My order' },
  { value: 'added', label: 'Date added' },
  { value: 'title', label: 'A–Z' },
] as const;

const byTitle = (a: CollectionBook, b: CollectionBook) =>
  a.title.localeCompare(b.title, undefined, { sensitivity: 'base', numeric: true });
const byAdded = (a: CollectionBook, b: CollectionBook) => b.addedToCollectionAt.localeCompare(a.addedToCollectionAt);

/** As you arranged them (the order the server sends), newest-added first, or A–Z by title (ignoring case, "Book 2" before "Book 10"). */
export function sortCollectionBooks(books: CollectionBook[], sort: CollectionSort): CollectionBook[] {
  if (sort === 'custom') return books;
  return [...books].sort(sort === 'title' ? byTitle : byAdded);
}

/** Puts books in the order of `ids`. A book not listed (just added) goes in front, as on the server. */
export function arrangeBooks(books: CollectionBook[], ids: readonly string[]): CollectionBook[] {
  const place = new Map(ids.map((id, i) => [id, i]));
  return [...books].sort((a, b) => (place.get(a.id) ?? -1) - (place.get(b.id) ?? -1));
}

/** A copy of `list` with the item at `from` moved to `to`. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(to, 0, item);
  return next;
}
