import type { BookSummary } from '@athenaeum/shared';
import { useCollections, useReorderCollections } from '../../../api/collections.ts';
import { Button } from '../../../components/Button/Button.tsx';
import { EmptyState } from '../../../components/EmptyState/EmptyState.tsx';
import { FormError } from '../../../components/FormError/FormError.tsx';
import { searchCollections } from '../../../lib/bookSearch.ts';
import { arrange } from '../../../lib/shelfOrder.ts';
import { useUnsavedOrder } from '../../../lib/useUnsavedOrder.ts';
import { Bookshelf, type BookshelfItem } from '../Bookshelf/Bookshelf.tsx';
import { CollectionCard } from '../CollectionCard/CollectionCard.tsx';
import { LoadingShelf } from '../LoadingShelf/LoadingShelf.tsx';

export interface CollectionsPanelProps {
  /** The whole shelf, so a search can find collections by the books in them. */
  books: BookSummary[];
  /** The shelf search; blank shows every collection. */
  query: string;
  onClearSearch(): void;
}

/** The shelf's Collections tab: the collections standing on shelves in your own order, or a line on why there are none to show. */
export function CollectionsPanel({ books, query, onClearSearch }: CollectionsPanelProps) {
  const collections = useCollections();
  const reorder = useReorderCollections();
  const { unsaved, saveOrder } = useUnsavedOrder(reorder);
  const saved = collections.data ?? [];
  const list = unsaved ? arrange(saved, unsaved) : saved;
  const found = searchCollections(list, books, query);

  if (collections.isPending) return <LoadingShelf label="Loading your collections" />;

  if (collections.isSuccess && list.length === 0) {
    return (
      <EmptyState
        variant="shelf"
        title="No collections yet"
        message="Group novels into collections, like “Favorites” or “To read next”."
      />
    );
  }

  if (collections.isSuccess && found.length === 0) {
    return (
      <EmptyState
        message={`No collections match “${query.trim()}”, by name or by the books in them.`}
        action={<Button onClick={onClearSearch}>Clear search</Button>}
      />
    );
  }

  // While a search hides some of them, there is no telling where among them one should go.
  const canMove = found.length === list.length && list.length > 1;
  const items: BookshelfItem[] = found.map((collection) => ({
    id: collection.id,
    name: collection.name,
    card: <CollectionCard collection={collection} />,
  }));

  return (
    <>
      {reorder.isError && <FormError message={`Couldn’t save the new order. ${reorder.error.message}`} />}
      <Bookshelf label="Your collections" size="collection" items={items} onReorder={canMove ? saveOrder : undefined} />
    </>
  );
}
