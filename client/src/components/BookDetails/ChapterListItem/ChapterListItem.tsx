import type { ChapterSummary } from '@athenaeum/shared';
import { Check } from 'lucide-react';
import { Link } from 'react-router';
import { formatCount, readingMinutes } from '../../../lib/format.ts';
import styles from './ChapterListItem.module.scss';

export interface ChapterListItemProps {
  bookId: string;
  chapter: ChapterSummary;
  /** The chapter you're reading now. */
  current: boolean;
  onToggleRead(read: boolean): void;
}

/** One chapter row: title on the left, length and a "read" checkbox on the right. */
export function ChapterListItem({ bookId, chapter, current, onToggleRead }: ChapterListItemProps) {
  const rowClass = [styles.row, current && styles.isCurrent, chapter.read && styles.isRead].filter(Boolean).join(' ');

  return (
    <li className={rowClass}>
      <Link to={`/read/${bookId}/${chapter.index + 1}`} className={styles.link} aria-current={current ? 'step' : undefined}>
        <span data-title className={styles.title}>
          {chapter.title}
        </span>
        {current && <span className={styles.reading}>Reading</span>}
        <span className={styles.words}>{formatCount(chapter.wordCount)} words</span>
        <span className={styles.minutes}>{readingMinutes(chapter.wordCount)} min</span>
      </Link>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={chapter.read}
          onChange={(e) => onToggleRead(e.target.checked)}
          aria-label={`Mark “${chapter.title}” as read`}
        />
        <span aria-hidden>
          <Check size={16} />
        </span>
      </label>
    </li>
  );
}
