import { type ReactNode, useId } from 'react';
import { ShelfBoard } from '../ShelfBoard/ShelfBoard.tsx';
import styles from './EmptyState.module.scss';

export interface EmptyStateProps {
  title?: string;
  /** 1 when the empty state is the whole page (e.g. "Page not found"). */
  headingLevel?: 1 | 2;
  message?: ReactNode;
  /** A small drawing above the text, such as `<ColumnMark />`. */
  art?: ReactNode;
  /** A button or link, e.g. "Back to shelf". */
  action?: ReactNode;
  /** `plain`: just centered text. `shelf`: standing on an empty shelf, where books or collections will go. */
  variant?: 'plain' | 'shelf';
}

/** What a page shows instead of its content: nothing here yet, not found, or an error. */
export function EmptyState({ title, headingLevel = 2, message, art, action, variant = 'plain' }: EmptyStateProps) {
  const titleId = useId();
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  const Root = title ? 'section' : 'div';

  return (
    <Root className={`${styles.root} ${styles[variant]}`} aria-labelledby={title ? titleId : undefined}>
      {art && (
        <div className={styles.art} aria-hidden>
          {art}
        </div>
      )}
      {title && (
        <Heading id={titleId} className={styles.title}>
          {title}
        </Heading>
      )}
      {message && <p className={styles.message}>{message}</p>}
      {action}
      {variant === 'shelf' && <ShelfBoard />}
    </Root>
  );
}
