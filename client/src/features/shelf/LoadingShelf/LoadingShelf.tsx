import { Bookshelf, type BookshelfItem } from '../Bookshelf/Bookshelf.tsx';
import styles from './LoadingShelf.module.scss';

const BLANKS: BookshelfItem[] = Array.from({ length: 6 }, (_, i) => ({
  id: `blank-${i}`,
  name: '',
  card: <div className={styles.blank} />,
}));

export interface LoadingShelfProps {
  /** What is loading, for screen readers: "Loading your shelf". */
  label: string;
}

/** Blank covers on a shelf, shown while the real ones load. */
export function LoadingShelf({ label }: LoadingShelfProps) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className={styles.shelf}>
      <div aria-hidden>
        <Bookshelf label={label} items={BLANKS} />
      </div>
    </div>
  );
}
