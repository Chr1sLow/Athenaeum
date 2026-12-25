import type { BookDetail } from '@athenaeum/shared';
import { Download } from 'lucide-react';
import { useId } from 'react';
import { ButtonAnchor, ButtonLink } from '../../Button/Button.tsx';
import styles from './BookActions.module.scss';

export interface BookActionsProps {
  book: BookDetail;
}

/** "Start reading" or "Continue reading" (with your chapter named above it), and "Download" (the original file). */
export function BookActions({ book }: BookActionsProps) {
  const placeId = useId();
  const current = book.progress ? book.chapters[book.chapterIndex] : undefined;

  return (
    <div>
      {current && (
        <p id={placeId} className={styles.place}>
          <span className={styles.chapter}>{current.title}</span>{' '}
          <span className={styles.percent}>{Math.max(1, Math.round(book.percent))}% read</span>
        </p>
      )}
      <div className={styles.buttons}>
        <ButtonLink
          to={`/read/${book.id}/${book.chapterIndex + 1}`}
          variant="primary"
          size="large"
          aria-describedby={current ? placeId : undefined}
        >
          {current ? 'Continue reading' : 'Start reading'}
        </ButtonLink>
        <ButtonAnchor
          href={`/api/books/${book.id}/file`}
          download={book.filename}
          variant="quiet"
          icon={<Download size={16} />}
        >
          Download
        </ButtonAnchor>
      </div>
    </div>
  );
}
