import type { BookDetail } from '@athenaeum/shared';
import { formatCount } from '../../../lib/format.ts';
import styles from './BookFacts.module.scss';

export interface BookFactsProps {
  book: Pick<BookDetail, 'format' | 'chapters' | 'chapterCount' | 'wordCount'>;
}

/** "62 chapters", or "3 of 62 chapters read" once one is marked read. */
function chaptersFact({ chapters, chapterCount }: Pick<BookFactsProps['book'], 'chapters' | 'chapterCount'>): string {
  const readCount = chapters.filter((c) => c.read).length;
  const total = `${formatCount(chapterCount)} ${chapterCount === 1 ? 'chapter' : 'chapters'}`;
  return readCount > 0 ? `${formatCount(readCount)} of ${total} read` : total;
}

/** The quiet line under the author: chapters, words, file format. */
export function BookFacts({ book }: BookFactsProps) {
  const facts = [chaptersFact(book), `${formatCount(book.wordCount)} words`, book.format.toUpperCase()];

  return (
    <ul className={styles.facts} aria-label="About this book">
      {facts.map((fact) => (
        <li key={fact}>{fact}</li>
      ))}
    </ul>
  );
}
