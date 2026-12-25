import type { BookSummary } from '@athenaeum/shared';
import { Pin } from 'lucide-react';
import { Link } from 'react-router';
import { BookCover } from '../../../components/BookCover/BookCover.tsx';
import { ProgressBar } from '../../../components/ProgressBar/ProgressBar.tsx';
import { BookCardMenu } from '../BookCardMenu/BookCardMenu.tsx';
import styles from './BookCard.module.scss';

export interface BookCardProps {
  book: BookSummary;
}

/**
 * A book standing on the shelf: its cover (with a progress line), and under the board its title, author,
 * a pin when it is pinned, and how far you've read.
 */
export function BookCard({ book }: BookCardProps) {
  const percent = book.percent > 0 ? `${Math.max(1, Math.round(book.percent))}%` : null;

  return (
    <article className={styles.card}>
      <Link to={`/book/${book.id}`} className={styles.link}>
        <div className={styles.cover}>
          <BookCover book={book} />
          {book.percent > 0 && <ProgressBar value={book.percent} variant="overlay" />}
        </div>
        <h3 className={styles.title}>{book.title}</h3>
      </Link>
      {/* Beside the link, not inside it: a button inside a link is invalid and would also navigate. */}
      <div className={styles.menu} onPointerDown={(e) => e.stopPropagation()}>
        <BookCardMenu book={book} />
      </div>
      {(book.author || book.pinned || percent) && (
        <p className={styles.meta}>
          {book.author && <span className={styles.author}>{book.author}</span>}
          <span className={styles.marks}>
            {book.pinned && (
              <span className={styles.pinned} role="img" aria-label="Pinned">
                <Pin size={12} fill="currentColor" aria-hidden />
              </span>
            )}
            {percent && <span>{percent}</span>}
          </span>
        </p>
      )}
    </article>
  );
}
