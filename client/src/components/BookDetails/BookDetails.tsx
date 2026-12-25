import type { BookDetail } from '@athenaeum/shared';
import { BookOverview } from './BookOverview/BookOverview.tsx';
import { ChapterList } from './ChapterList/ChapterList.tsx';
import styles from './BookDetails.module.scss';

export interface BookDetailsProps {
  book: BookDetail;
  /** 1 on the book's own page; 2 inside another page (a collection tab). */
  headingLevel?: 1 | 2;
}

/**
 * Everything about one book: the overview (cover, title, facts, description, actions) on top,
 * then the panel of chapters across the full width.
 */
export function BookDetails({ book, headingLevel = 1 }: BookDetailsProps) {
  return (
    <article className={styles.details}>
      <BookOverview book={book} headingLevel={headingLevel} />
      <ChapterList book={book} headingLevel={headingLevel === 1 ? 2 : 3} />
    </article>
  );
}
