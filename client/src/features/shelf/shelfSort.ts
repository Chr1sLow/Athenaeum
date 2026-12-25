import type { BookSummary } from '@athenaeum/shared';
import { byTitle } from '../../lib/shelfOrder.ts';

export type ShelfSort = 'custom' | 'recent' | 'title';

export const SHELF_SORT_OPTIONS = [
  { value: 'custom', label: 'My order' },
  { value: 'recent', label: 'Recent' },
  { value: 'title', label: 'A–Z' },
] as const;

/** The order named in the shelf's address (?sort=); your own when there is none. */
export function sortFromAddress(params: URLSearchParams): ShelfSort {
  return SHELF_SORT_OPTIONS.find((option) => option.value === params.get('sort'))?.value ?? 'custom';
}

const lastTouched = (book: BookSummary) => book.lastReadAt ?? book.addedAt;

/** As you arranged them (the order the server sends), last read or added first, or A to Z. */
export function sortShelf(books: BookSummary[], sort: ShelfSort): BookSummary[] {
  if (sort === 'custom') return books;
  return [...books].sort(sort === 'title' ? byTitle : (a, b) => lastTouched(b).localeCompare(lastTouched(a)));
}

/** Pinned books at the front, each group otherwise in its given order. */
export function pinnedFirst(books: BookSummary[]): BookSummary[] {
  return [...books.filter((book) => book.pinned), ...books.filter((book) => !book.pinned)];
}
