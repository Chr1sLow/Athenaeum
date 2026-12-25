import styles from './Spines.module.scss';

interface Spine {
  x: number;
  width: number;
  height: number;
  /** Which --cloth-N it is bound in. */
  cloth: number;
  /** Leans against the book before it. */
  leaning?: boolean;
}

const BOARD_Y = 84;

const SPINES: Spine[] = [
  { x: 14, width: 15, height: 66, cloth: 2 },
  { x: 30, width: 10, height: 58, cloth: 8 },
  { x: 41, width: 19, height: 72, cloth: 3 },
  { x: 61, width: 12, height: 62, cloth: 5 },
  { x: 74, width: 12, height: 62, cloth: 5 },
  { x: 87, width: 16, height: 54, cloth: 4 },
  { x: 104, width: 22, height: 68, cloth: 1 },
  { x: 127, width: 11, height: 74, cloth: 7 },
  { x: 139, width: 14, height: 60, cloth: 6, leaning: true },
];

/** The one taken out when a book is missing. */
const MISSING = 6;

export interface SpinesProps {
  /** Leaves a gap in the row, for a page or book that isn't there. */
  missing?: boolean;
}

/** A short row of plain book spines on a board, in book cloth colours. Decoration only. */
export function Spines({ missing = false }: SpinesProps) {
  const books = missing ? SPINES.filter((_, i) => i !== MISSING) : SPINES;

  return (
    <svg className={styles.spines} viewBox="0 0 240 92" aria-hidden="true" focusable="false">
      {books.map(({ x, width, height, cloth, leaning }) => (
        <rect
          key={x}
          data-spine
          x={x}
          y={BOARD_Y - height}
          width={width}
          height={height}
          rx={1.5}
          transform={leaning ? `rotate(-14 ${x + width} ${BOARD_Y}) translate(${width} 0)` : undefined}
          style={{ fill: `var(--cloth-${cloth})` }}
        />
      ))}
      <rect className={styles.top} y={BOARD_Y} width="240" height="2.4" />
      <rect className={styles.front} y={BOARD_Y + 2.4} width="240" height="5.6" />
    </svg>
  );
}
