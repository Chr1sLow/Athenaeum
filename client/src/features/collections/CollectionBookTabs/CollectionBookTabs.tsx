import type { CollectionDetail } from '@athenaeum/shared';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useReorderCollection } from '../../../api/collections.ts';
import { FormError } from '../../../components/FormError/FormError.tsx';
import { SegmentedControl } from '../../../components/SegmentedControl/SegmentedControl.tsx';
import { arrange } from '../../../lib/shelfOrder.ts';
import { useUnsavedOrder } from '../../../lib/useUnsavedOrder.ts';
import { CollectionBookPanel } from '../CollectionBookPanel/CollectionBookPanel.tsx';
import { CollectionShelf } from '../CollectionShelf/CollectionShelf.tsx';
import { COLLECTION_SORT_OPTIONS, type CollectionSort, sortCollectionBooks } from '../collectionSort.ts';
import styles from './CollectionBookTabs.module.scss';

export interface CollectionBookTabsProps {
  /** Has at least one book. */
  collection: CollectionDetail;
}

/**
 * The collection's books on a shelf, and the details of the one you picked under it. The pick lives in
 * the address (?book=…) so refresh and back keep it. Moving a book, in whatever order is showing, saves
 * what you see as "My order".
 */
export function CollectionBookTabs({ collection }: CollectionBookTabsProps) {
  const [params, setParams] = useSearchParams();
  const [sort, setSort] = useState<CollectionSort>('custom');
  const reorder = useReorderCollection(collection.id);
  const { unsaved, saveOrder, discard } = useUnsavedOrder(reorder);

  const books = unsaved ? arrange(collection.books, unsaved) : sortCollectionBooks(collection.books, sort);
  // Until you pick one, the open book is the one that came first when you arrived, so it stays open
  // while you rearrange the shelf.
  const [firstId] = useState(books[0]!.id);
  const byId = (id: string | null) => books.find((b) => b.id === id);
  const selected = byId(params.get('book')) ?? byId(firstId) ?? books[0]!;
  const select = (bookId: string) => setParams({ book: bookId }, { replace: true });

  const changeSort = (next: CollectionSort) => {
    discard();
    setSort(next);
  };

  const moveBooks = (ids: string[]) => {
    setSort('custom');
    saveOrder(ids);
  };

  return (
    <>
      {books.length > 1 && (
        <div className={styles.sort}>
          <SegmentedControl
            look="plain"
            label="Order"
            options={COLLECTION_SORT_OPTIONS}
            value={sort}
            onChange={changeSort}
          />
        </div>
      )}
      {reorder.isError && <FormError message={`Couldn’t save the new order. ${reorder.error.message}`} />}
      <CollectionShelf
        label="Books in this collection"
        books={books}
        selectedId={selected.id}
        onSelect={select}
        onReorder={moveBooks}
      >
        <CollectionBookPanel bookId={selected.id} />
      </CollectionShelf>
    </>
  );
}
