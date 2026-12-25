import { useSearchParams } from 'react-router';
import { useBooks } from '../../../api/books.ts';
import { useCollections } from '../../../api/collections.ts';
import { CreateCollectionButton } from '../../../components/CreateCollectionButton/CreateCollectionButton.tsx';
import { EmptyState } from '../../../components/EmptyState/EmptyState.tsx';
import { type TabItem, Tabs } from '../../../components/Tabs/Tabs.tsx';
import { UploadButton } from '../../../components/UploadButton/UploadButton.tsx';
import { searchBooks, searchCollections } from '../../../lib/bookSearch.ts';
import { useDocumentTitle } from '../../../lib/useDocumentTitle.ts';
import { BooksPanel } from '../BooksPanel/BooksPanel.tsx';
import { CollectionsPanel } from '../CollectionsPanel/CollectionsPanel.tsx';
import { LoadingShelf } from '../LoadingShelf/LoadingShelf.tsx';
import styles from './ShelfPage.module.scss';

/**
 * The home page: Books and Collections as two tabs, with the matching "add" action beside them. The
 * tab and the header's search live in the address (?tab=collections&q=dune); a search filters both
 * tabs, and their counts.
 */
export function ShelfPage() {
  const books = useBooks();
  // Only once there are books: an empty shelf shows no tabs, so nothing needs the count.
  const collections = useCollections((books.data?.length ?? 0) > 0);
  const [params, setParams] = useSearchParams();
  useDocumentTitle();

  const list = books.data ?? [];
  const query = params.get('q') ?? '';
  const foundCollections = collections.data && searchCollections(collections.data, list, query);
  const tab = params.get('tab') === 'collections' ? 'collections' : 'books';
  const tabs: TabItem[] = [
    { id: 'books', label: 'Books', count: searchBooks(list, query).length },
    { id: 'collections', label: 'Collections', ...(foundCollections && { count: foundCollections.length }) },
  ];

  function selectTab(id: string) {
    const next = new URLSearchParams(params);
    if (id === 'collections') next.set('tab', id);
    else next.delete('tab');
    setParams(next, { replace: true });
  }

  function clearSearch() {
    const next = new URLSearchParams(params);
    next.delete('q');
    setParams(next, { replace: true });
  }

  return (
    <div className={styles.page}>
      <h1 className="visually-hidden">Your shelf</h1>

      {books.isPending && <LoadingShelf label="Loading your shelf" />}

      {books.isSuccess && list.length === 0 && (
        <EmptyState
          variant="shelf"
          title="Your shelf is empty"
          message="Add an EPUB or PDF to start reading."
          action={<UploadButton variant="primary" />}
        />
      )}

      {list.length > 0 && (
        <Tabs
          label="Your shelf"
          items={tabs}
          selectedId={tab}
          onSelect={selectTab}
          aside={tab === 'books' ? <UploadButton /> : <CreateCollectionButton />}
        >
          {tab === 'collections' ? (
            <CollectionsPanel books={list} query={query} onClearSearch={clearSearch} />
          ) : (
            <BooksPanel books={list} query={query} onClearSearch={clearSearch} />
          )}
        </Tabs>
      )}
    </div>
  );
}
