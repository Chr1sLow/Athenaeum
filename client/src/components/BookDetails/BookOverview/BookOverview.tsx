import type { BookDetail } from '@athenaeum/shared';
import { BookCover } from '../../BookCover/BookCover.tsx';
import { ProgressBar } from '../../ProgressBar/ProgressBar.tsx';
import { BookActions } from '../BookActions/BookActions.tsx';
import { BookDescription } from '../BookDescription/BookDescription.tsx';
import { BookFacts } from '../BookFacts/BookFacts.tsx';
import styles from './BookOverview.module.scss';

export interface BookOverviewProps {
  book: BookDetail;
  headingLevel: 1 | 2;
}

/** The top of a book's page: the cover, and beside it the title, author, facts, description and actions. */
export function BookOverview({ book, headingLevel }: BookOverviewProps) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';

  return (
    <header className={styles.overview}>
      <div className={styles.shelf}>
        <div className={styles.cover}>
          <BookCover book={book} decorative />
          {book.percent > 0 && <ProgressBar value={book.percent} variant="overlay" />}
        </div>
      </div>
      <div className={styles.intro}>
        <Heading className={styles.title}>{book.title}</Heading>
        {book.author && <p className={styles.author}>{book.author}</p>}
        <BookFacts book={book} />
      </div>
      <div className={styles.body}>
        {book.description && <BookDescription key={book.id} text={book.description} />}
        <BookActions book={book} />
      </div>
    </header>
  );
}
