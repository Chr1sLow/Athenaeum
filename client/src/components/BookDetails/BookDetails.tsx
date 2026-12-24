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
 * then the chapters. Both share two columns, so the title, the button and the chapter names
 * start on the same line, with the cover and the chapter search in the margin beside them.
 */
export function BookDetails({ book, headingLevel = 1 }: BookDetailsProps) {
  return (
    <article className={styles.details}>
      <BookOverview book={book} headingLevel={headingLevel} />
      <ChapterList book={book} headingLevel={headingLevel === 1 ? 2 : 3} />
    </article>
  );
}
