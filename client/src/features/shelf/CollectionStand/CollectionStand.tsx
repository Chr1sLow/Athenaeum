import type { CollectionSummary } from '@athenaeum/shared';
import { Library } from 'lucide-react';
import type { CSSProperties } from 'react';
import { BookCover } from '../../../components/BookCover/BookCover.tsx';
import styles from './CollectionStand.module.scss';

export interface CollectionStandProps {
  books: CollectionSummary['previewBooks'];
}

/** A collection's first few books standing together on the shelf, the first in front. Decoration: the collection's name is beside it. */
export function CollectionStand({ books }: CollectionStandProps) {
  const behind = { '--covers-behind': Math.max(0, books.length - 1) } as CSSProperties;

  return (
    <div className={styles.stand} style={behind} aria-hidden>
      {books.map((book, i) => (
        <div key={book.id} className={styles.cover}>
          <BookCover book={book} size={i === 0 ? 'large' : 'small'} decorative />
        </div>
      ))}
      {books.length === 0 && (
        <div className={`${styles.cover} ${styles.empty}`}>
          <Library size={28} strokeWidth={1.5} />
        </div>
      )}
    </div>
  );
}
