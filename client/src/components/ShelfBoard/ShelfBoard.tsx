import { useRef } from 'react';
import { useShelfLight } from '../../lib/useShelfLight.ts';
import styles from './ShelfBoard.module.scss';

export interface ShelfBoardProps {
  /** Where its top edge is, as a CSS length. Left out, it lies along the bottom of its container. */
  top?: string;
}

/**
 * The dark marble edge books stand on, as wide as its container (which must be positioned) and `--shelf-board`
 * tall. Its veins light up near the mouse, or under a finger. Decoration only.
 */
export function ShelfBoard({ top }: ShelfBoardProps) {
  const boardRef = useRef<HTMLDivElement>(null);
  useShelfLight(boardRef);

  return (
    <div ref={boardRef} className={styles.board} style={top ? { top, bottom: 'auto' } : undefined} aria-hidden="true">
      <div className={styles.light}>
        <div className={styles.picture} />
      </div>
    </div>
  );
}
