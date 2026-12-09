import type { ChapterSummary } from '@athenaeum/shared';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { Ref } from 'react';
import { Link } from 'react-router';
import styles from './ChapterPager.module.scss';

export interface ChapterPagerProps {
  bookId: string;
  chapters: ChapterSummary[];
  /** 0-based index of the chapter on screen. */
  index: number;
  /** Marks the chapter read when you move on. */
  onFinish(): void;
  ref?: Ref<HTMLElement>;
  /** The copy that floats at the bottom of the screen and comes and goes with the toolbar. */
  floating?: boolean;
  /** Only for `floating`: while false it fades out and can't be clicked, focused or read out. */
  visible?: boolean;
  onPauseHide?(): void;
  onResumeHide?(): void;
}

/** "Previous chapter" and "Next chapter" cards under the text, or "You've reached the end". */
export function ChapterPager({ bookId, chapters, index, onFinish, ref, floating = false, visible = false, onPauseHide, onResumeHide }: ChapterPagerProps) {
  const prev = chapters[index - 1];
  const next = chapters[index + 1];

  const hidden = floating && !visible;
  const className = [styles.pager, floating ? styles.floating : '', hidden ? styles.hidden : ''].filter(Boolean).join(' ');

  return (
    <nav
      ref={ref}
      className={className}
      aria-label="Chapter navigation"
      aria-hidden={hidden || undefined}
      inert={hidden}
      onMouseEnter={onPauseHide}
      onMouseLeave={onResumeHide}
      onFocus={onPauseHide}
      onBlur={onResumeHide}
    >
      {prev ? (
        <Link to={`/read/${bookId}/${index}`} className={styles.card}>
          <span className={styles.label}>
            <ArrowLeft size={14} aria-hidden /> Previous chapter
          </span>
          <span className={styles.title}>{prev.title}</span>
        </Link>
      ) : (
        <span />
      )}
      {next ? (
        <Link to={`/read/${bookId}/${index + 2}`} className={`${styles.card} ${styles.next}`} onClick={onFinish}>
          <span className={styles.label}>
            Next chapter <ArrowRight size={14} aria-hidden />
          </span>
          <span className={styles.title}>{next.title}</span>
        </Link>
      ) : (
        <div className={`${styles.card} ${styles.next}`}>
          <span className={styles.label}>You've reached the end</span>
          <Link to="/" className={styles.title} onClick={onFinish}>
            Back to shelf
          </Link>
        </div>
      )}
    </nav>
  );
}
