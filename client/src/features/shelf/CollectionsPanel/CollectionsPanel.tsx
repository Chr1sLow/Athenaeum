import { useCollections } from '../../../api/collections.ts';
import { CardGrid } from '../../../components/CardGrid/CardGrid.tsx';
import { EmptyState } from '../../../components/EmptyState/EmptyState.tsx';
import { PageSkeleton } from '../../../components/PageSkeleton/PageSkeleton.tsx';
import { CollectionCard } from '../CollectionCard/CollectionCard.tsx';

/** The shelf's Collections tab: every collection as a cover mosaic, or a line on what collections are for. */
export function CollectionsPanel() {
  const collections = useCollections();
  const list = collections.data ?? [];

  if (collections.isPending) return <PageSkeleton label="Loading your collections" />;

  if (collections.isSuccess && list.length === 0) {
    return (
      <EmptyState
        title="No collections yet"
        message="Group novels into collections, like “Favorites” or “To read next”."
      />
    );
  }

  return (
    <CardGrid>
      {list.map((collection) => (
        <CollectionCard key={collection.id} collection={collection} />
      ))}
    </CardGrid>
  );
}
