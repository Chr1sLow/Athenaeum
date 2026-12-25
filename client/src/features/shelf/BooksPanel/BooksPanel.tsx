import type { BookSummary } from '@athenaeum/shared';
import { useSearchParams } from 'react-router';
import { useReorderBooks } from '../../../api/books.ts';
import { Button } from '../../../components/Button/Button.tsx';
import { EmptyState } from '../../../components/EmptyState/EmptyState.tsx';
import { FormError } from '../../../components/FormError/FormError.tsx';
import { SegmentedControl } from '../../../components/SegmentedControl/SegmentedControl.tsx';
import { searchBooks } from '../../../lib/bookSearch.ts';
import { arrange } from '../../../lib/shelfOrder.ts';
import { useUnsavedOrder } from '../../../lib/useUnsavedOrder.ts';
import { BookCard } from '../BookCard/BookCard.tsx';
import { Bookshelf, type BookshelfItem } from '../Bookshelf/Bookshelf.tsx';
import { pinnedFirst, SHELF_SORT_OPTIONS, type ShelfSort, sortFromAddress, sortShelf } from '../shelfSort.ts';
import styles from './BooksPanel.module.scss';

export interface BooksPanelProps {
  /** Every book, in your own order. At least one. */
  books: BookSummary[];
  /** The shelf search; blank shows every book. */
  query: string;
  onClearSearch(): void;
}

/**
 * The shelf's Books tab: the books standing on shelves, pinned ones first. Moving a book, in whatever
 * order is showing, saves what you see as "My order". The order showing is kept in the address (?sort=).
 */
export function BooksPanel({ books, query, onClearSearch }: BooksPanelProps) {
  const [params, setParams] = useSearchParams();
  const sort = sortFromAddress(params);
  const reorder = useReorderBooks();
  const { unsaved, saveOrder, discard } = useUnsavedOrder(reorder);

  const shelf = pinnedFirst(unsaved ? arrange(books, unsaved) : sortShelf(books, sort));
  const found = searchBooks(shelf, query);

  const showSort = (next: ShelfSort) => {
    const address = new URLSearchParams(params);
    if (next === 'custom') address.delete('sort');
    else address.set('sort', next);
    setParams(address, { replace: true });
  };

  const changeSort = (next: ShelfSort) => {
    discard();
    showSort(next);
  };

  const moveBooks = (ids: string[]) => {
    if (sort !== 'custom') showSort('custom');
    saveOrder(ids);
  };

  if (found.length === 0) {
    return (
      <EmptyState message={`No books match “${query.trim()}”.`} action={<Button onClick={onClearSearch}>Clear search</Button>} />
    );
  }

  // While a search hides some of the books, there is no telling where among them one should go.
  const canMove = found.length === books.length && books.length > 1;
  const items: BookshelfItem[] = found.map((book) => ({
    id: book.id,
    name: book.title,
    group: book.pinned ? 'pinned' : 'rest',
    card: <BookCard book={book} />,
  }));

  return (
    <>
      {books.length > 1 && (
        <div className={styles.sort}>
          <SegmentedControl look="plain" label="Order" options={SHELF_SORT_OPTIONS} value={sort} onChange={changeSort} />
        </div>
      )}
      {reorder.isError && <FormError message={`Couldn’t save the new order. ${reorder.error.message}`} />}
      <Bookshelf label="Your books" items={items} onReorder={canMove ? moveBooks : undefined} />
    </>
  );
}
