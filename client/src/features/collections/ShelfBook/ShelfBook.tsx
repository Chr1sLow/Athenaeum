import type { CollectionBook } from '@athenaeum/shared';
import type { ComponentPropsWithoutRef } from 'react';
import { BookCover } from '../../../components/BookCover/BookCover.tsx';
import styles from './ShelfBook.module.scss';

export interface ShelfBookProps extends Omit<ComponentPropsWithoutRef<'button'>, 'children' | 'className' | 'type' | 'role'> {
  book: Pick<CollectionBook, 'id' | 'title' | 'hasCover'>;
  selected: boolean;
  /** Picked up and being dragged. */
  lifted?: boolean;
  /** While any book is being dragged: places this one steps aside to open the gap. */
  aside?: -1 | 0 | 1;
  /** A drag is in progress, so stepping aside is animated. */
  dragging?: boolean;
}

/** One book standing on a collection's shelf, as a tab: its cover, and its title under the shelf board. */
export function ShelfBook({ book, selected, lifted, aside = 0, dragging, ...tab }: ShelfBookProps) {
  const className = [styles.book, lifted && styles.lifted, dragging && styles.dragging].filter(Boolean).join(' ');
  // The dragged book's own position is written by useShelfDrag, so it gets no style from here.
  const style = aside ? { transform: `translateX(calc(${aside} * var(--shelf-step)))` } : undefined;

  return (
    <button {...tab} type="button" role="tab" aria-selected={selected} className={className} style={style}>
      <span className={styles.cover} aria-hidden>
        <BookCover book={book} size="small" decorative />
      </span>
      <span data-title className={styles.title}>
        {book.title}
      </span>
    </button>
  );
}
