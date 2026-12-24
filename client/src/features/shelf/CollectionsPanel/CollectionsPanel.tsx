import type { BookSummary } from '@athenaeum/shared';
import { useCollections } from '../../../api/collections.ts';
import { CardGrid } from '../../../components/CardGrid/CardGrid.tsx';
import { EmptyState } from '../../../components/EmptyState/EmptyState.tsx';
import { PageSkeleton } from '../../../components/PageSkeleton/PageSkeleton.tsx';
import { searchCollections } from '../../../lib/bookSearch.ts';
import { CollectionCard } from '../CollectionCard/CollectionCard.tsx';

export interface CollectionsPanelProps {
  /** The whole shelf, so a search can find collections by the books in them. */
  books: BookSummary[];
  /** The shelf search; blank shows every collection. */
  query: string;
}

/** The shelf's Collections tab: the collections as cover mosaics, or a line on why there are none to show. */
export function CollectionsPanel({ books, query }: CollectionsPanelProps) {
  const collections = useCollections();
  const list = collections.data ?? [];
  const found = searchCollections(list, books, query);

  if (collections.isPending) return <PageSkeleton label="Loading your collections" />;

  if (collections.isSuccess && list.length === 0) {
    return (
      <EmptyState
        title="No collections yet"
        message="Group novels into collections, like “Favorites” or “To read next”."
      />
    );
  }

  if (collections.isSuccess && found.length === 0) {
    return <EmptyState message={`No collections match “${query.trim()}”, by name or by the books in them.`} />;
  }

  return (
    <CardGrid>
      {found.map((collection) => (
        <CollectionCard key={collection.id} collection={collection} />
      ))}
    </CardGrid>
  );
}
