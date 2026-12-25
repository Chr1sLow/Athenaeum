import type { CollectionBook } from '@athenaeum/shared';
import { type KeyboardEvent, type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ShelfBoard } from '../../../components/ShelfBoard/ShelfBoard.tsx';
import { moveItem } from '../../../lib/shelfOrder.ts';
import { nextTabIndex } from '../../../lib/tabKeys.ts';
import { stepAside, useShelfDrag } from '../../../lib/useShelfDrag.ts';
import { ShelfBook } from '../ShelfBook/ShelfBook.tsx';
import styles from './CollectionShelf.module.scss';

export interface CollectionShelfProps {
  /** Name of the tab list. */
  label: string;
  books: CollectionBook[];
  selectedId: string;
  onSelect(bookId: string): void;
  /** The books' ids in their new order. The caller shows that order right away. */
  onReorder(bookIds: string[]): void;
  /** Details of the selected book. */
  children: ReactNode;
}

/**
 * Tabs drawn as books standing on a shelf. Arrow keys, Home and End move between them. Drag a book (on
 * touch screens, hold it first) or press Shift and an arrow key to move it along the shelf.
 */
export function CollectionShelf({ label, books, selectedId, onSelect, onReorder, children }: CollectionShelfProps) {
  const prefix = useId();
  const hintId = `${prefix}-hint`;
  const panelId = `${prefix}-panel`;
  const tabId = (id: string) => `${prefix}-tab-${id}`;
  const shelfRef = useRef<HTMLDivElement>(null);
  const refocusRef = useRef<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const ids = books.map((b) => b.id);
  const order = ids.join();

  const reorder = (next: string[], movedId: string) => {
    const title = books.find((b) => b.id === movedId)!.title;
    setAnnouncement(`${title} is now ${next.indexOf(movedId) + 1} of ${next.length}.`);
    onReorder(next);
  };
  const { drag, onPointerDown, wasDropped, shelfHandlers } = useShelfDrag({ ids, shelfRef, onReorder: reorder });

  // A book opened from the address may stand past the edge of the screen.
  useEffect(() => {
    document.getElementById(tabId(selectedId))?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    // Only on arrival: later picks are already in view.
  }, []);

  // Moving a book in the page drops its focus; give it back after a keyboard move.
  useLayoutEffect(() => {
    if (refocusRef.current) document.getElementById(tabId(refocusRef.current))?.focus();
    refocusRef.current = null;
  }, [order]);

  const onKeyDown = (e: KeyboardEvent) => {
    const at = ids.indexOf(selectedId);
    if (e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      const to = at + (e.key === 'ArrowRight' ? 1 : -1);
      if (to < 0 || to >= ids.length) return;
      refocusRef.current = selectedId;
      reorder(moveItem(ids, at, to), selectedId);
      return;
    }
    const next = nextTabIndex(e.key, at, ids.length);
    if (next === null) return;
    e.preventDefault();
    onSelect(ids[next]!);
    document.getElementById(tabId(ids[next]!))?.focus();
  };

  return (
    <>
      <div className={styles.shelf}>
        <ShelfBoard top="calc(var(--shelf-headroom) + var(--shelf-cover-height))" />
        <div
          ref={shelfRef}
          role="tablist"
          aria-label={label}
          aria-describedby={hintId}
          className={styles.books}
          onKeyDown={onKeyDown}
          {...shelfHandlers}
        >
          {books.map((book, i) => (
            <ShelfBook
              key={book.id}
              id={tabId(book.id)}
              book={book}
              selected={book.id === selectedId}
              lifted={drag?.from === i && !drag.settling}
              shift={stepAside(i, drag)}
              dragging={drag !== null}
              aria-controls={book.id === selectedId ? panelId : undefined}
              tabIndex={book.id === selectedId ? 0 : -1}
              onPointerDown={(e) => onPointerDown(e, i)}
              onClick={() => !wasDropped() && onSelect(book.id)}
            />
          ))}
        </div>
      </div>
      <p id={hintId} className="visually-hidden">
        To move the open book along the shelf, press Shift and the left or right arrow key.
      </p>
      <p role="status" aria-label="Shelf order" className="visually-hidden">
        {announcement}
      </p>
      <div role="tabpanel" id={panelId} aria-labelledby={tabId(selectedId)}>
        {children}
      </div>
    </>
  );
}
