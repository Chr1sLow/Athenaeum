import type { BookSummary, CollectionSummary } from '@athenaeum/shared';

/** Text as search compares it: no capitals, no accents, straight apostrophes and quotes. */
function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .toLowerCase();
}

/** The books whose title or author contains what was typed, in their given order. A blank search finds them all. */
export function searchBooks(books: BookSummary[], query: string): BookSummary[] {
  const wanted = fold(query.trim());
  if (!wanted) return books;
  return books.filter((book) => fold(book.title).includes(wanted) || fold(book.author ?? '').includes(wanted));
}

/** The collections whose name contains what was typed, or that hold a book `searchBooks` finds. */
export function searchCollections(
  collections: CollectionSummary[],
  books: BookSummary[],
  query: string,
): CollectionSummary[] {
  const wanted = fold(query.trim());
  if (!wanted) return collections;
  const found = new Set(searchBooks(books, query).map((book) => book.id));
  return collections.filter((c) => fold(c.name).includes(wanted) || c.bookIds.some((id) => found.has(id)));
}
