import styles from './GeneratedCover.module.scss';

/** How many --cloth-N colours there are in tokens.scss. */
export const CLOTH_COUNT = 8;

/** Which cloth a book with no cover image is bound in, from 1. Same title → same cloth, so it never changes. */
export function coverCloth(title: string): number {
  let hash = 0;
  for (const ch of title) hash = (hash * 31 + ch.codePointAt(0)!) % 9973;
  return (hash % CLOTH_COUNT) + 1;
}

export interface GeneratedCoverProps {
  title: string;
  /** `large`: cover card / book page. `small`: a cover on a collection's shelf or card. `tiny`: a thumbnail (first letter only). */
  size?: 'large' | 'small' | 'tiny';
}

/** A plain cloth binding with the book's title, for books with no cover of their own. It fills its container. */
export function GeneratedCover({ title, size = 'large' }: GeneratedCoverProps) {
  return (
    <div
      className={`${styles.cover} ${styles[size]}`}
      data-testid="generated-cover"
      style={{ backgroundColor: `var(--cloth-${coverCloth(title)})` }}
    >
      <span className={styles.title}>{size === 'tiny' ? title.charAt(0) : title}</span>
    </div>
  );
}
