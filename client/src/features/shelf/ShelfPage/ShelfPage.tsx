import { BookOpen } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { useBooks } from '../../../api/books.ts';
import { useCollections } from '../../../api/collections.ts';
import { CardGrid } from '../../../components/CardGrid/CardGrid.tsx';
import { CreateCollectionButton } from '../../../components/CreateCollectionButton/CreateCollectionButton.tsx';
import { EmptyState } from '../../../components/EmptyState/EmptyState.tsx';
import { PageSkeleton } from '../../../components/PageSkeleton/PageSkeleton.tsx';
import { type TabItem, Tabs } from '../../../components/Tabs/Tabs.tsx';
import { UploadButton } from '../../../components/UploadButton/UploadButton.tsx';
import { useUploads } from '../../../components/UploadProvider/UploadProvider.tsx';
import { searchBooks, searchCollections } from '../../../lib/bookSearch.ts';
import { useDocumentTitle } from '../../../lib/useDocumentTitle.ts';
import { useFileDrop } from '../../../lib/useFileDrop.ts';
import { BookCard } from '../BookCard/BookCard.tsx';
import { CollectionsPanel } from '../CollectionsPanel/CollectionsPanel.tsx';
import { DropOverlay } from '../DropOverlay/DropOverlay.tsx';
import styles from './ShelfPage.module.scss';

/**
 * The home page: Books (pinned first) and Collections as two tabs, with the matching "add" action
 * beside them. The tab and the header's search live in the address (?tab=collections&q=dune); a
 * search filters both tabs, and their counts. Drop files anywhere to add them.
 */
export function ShelfPage() {
  const books = useBooks();
  // Only once there are books: an empty shelf shows no tabs, so nothing needs the count.
  const collections = useCollections((books.data?.length ?? 0) > 0);
  const uploads = useUploads();
  const { dragging, dropHandlers } = useFileDrop(uploads.addFiles);
  const [params, setParams] = useSearchParams();
  useDocumentTitle();

  const list = books.data ?? [];
  const shelf = [...list.filter((book) => book.pinned), ...list.filter((book) => !book.pinned)];
  const query = params.get('q') ?? '';
  const foundBooks = searchBooks(shelf, query);
  const foundCollections = collections.data && searchCollections(collections.data, list, query);
  const tab = params.get('tab') === 'collections' ? 'collections' : 'books';
  const tabs: TabItem[] = [
    { id: 'books', label: 'Books', count: foundBooks.length },
    { id: 'collections', label: 'Collections', ...(foundCollections && { count: foundCollections.length }) },
  ];

  function selectTab(id: string) {
    const next = new URLSearchParams(params);
    if (id === 'collections') next.set('tab', id);
    else next.delete('tab');
    setParams(next, { replace: true });
  }

  return (
    <div className={styles.page} {...dropHandlers}>
      <h1 className="visually-hidden">Your shelf</h1>

      {books.isPending && <PageSkeleton label="Loading your shelf" />}

      {books.isSuccess && list.length === 0 && (
        <EmptyState
          icon={<BookOpen size={40} strokeWidth={1.5} />}
          title="Your shelf is empty"
          message="Add an EPUB or PDF to start reading. You can also drop files anywhere on this page."
          action={<UploadButton variant="primary" />}
        />
      )}

      {list.length > 0 && (
        <Tabs
          look="plain"
          label="Your shelf"
          items={tabs}
          selectedId={tab}
          onSelect={selectTab}
          aside={tab === 'books' ? <UploadButton /> : <CreateCollectionButton />}
        >
          {tab === 'collections' && <CollectionsPanel books={list} query={query} />}
          {tab === 'books' && foundBooks.length === 0 && <EmptyState message={`No books match “${query.trim()}”.`} />}
          {tab === 'books' && foundBooks.length > 0 && (
            <CardGrid>
              {foundBooks.map((book) => (
                <BookCard key={book.id} book={book} />
              ))}
            </CardGrid>
          )}
        </Tabs>
      )}

      {dragging && <DropOverlay />}
    </div>
  );
}
