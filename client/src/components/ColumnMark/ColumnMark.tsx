import { useId } from 'react';
import styles from './ColumnMark.module.scss';

/** The fluted shaft, snapped off along the top and chipped on its right side. */
const SHAFT = 'M11 23.2V9.8l2.2-2 1.4 1.3 2.6-4.6 1.5 1.2L21 2.6v11.2l-1.5 1.5 1.5 2.1v5.8z';

export interface ColumnMarkProps {
  /** Height in px. */
  height: number;
}

/** The app's mark: a weathered marble column, broken off at the top. Decoration only. */
export function ColumnMark({ height }: ColumnMarkProps) {
  const clipId = useId();

  return (
    <svg className={styles.mark} viewBox="7.6 2.6 22.2 27.4" height={height} aria-hidden="true" focusable="false">
      <clipPath id={clipId}>
        <path d={SHAFT} />
      </clipPath>
      <path className={styles.light} d={SHAFT} />
      <g clipPath={`url(#${clipId})`}>
        <path className={styles.flute} d="M13 0h1.3v24H13zM16 0h1.3v24H16z" />
        <path className={styles.shade} d="M19 0h2.4v24H19z" />
        <path className={styles.crack} d="M11 17.6l2 1.2.4 1.8 1.7.9" />
      </g>
      <path className={styles.light} d="M10.2 23.2h11.6a1.1 1.1 0 0 1 0 2.2H10.2a1.1 1.1 0 0 1 0-2.2z" />
      <path className={styles.shade} d="M9.6 25.4h12.8v1.4H9.6z" />
      <path className={styles.light} d="M7.6 26.8h16.8V30H7.6z" />
      <path className={styles.shade} d="M25.6 30l.5-2.3 2-.9 1.5 1.5.2 1.7z" />
    </svg>
  );
}
