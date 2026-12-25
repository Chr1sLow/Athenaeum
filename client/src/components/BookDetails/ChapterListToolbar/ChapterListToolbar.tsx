import { ArrowDownNarrowWide, ArrowUpNarrowWide } from 'lucide-react';
import { Button } from '../../Button/Button.tsx';
import { SearchField } from '../../SearchField/SearchField.tsx';
import { SegmentedControl } from '../../SegmentedControl/SegmentedControl.tsx';
import styles from './ChapterListToolbar.module.scss';

export type ChapterFilter = 'all' | 'read' | 'unread';

const FILTER_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'read', label: 'Read' },
  { value: 'unread', label: 'Unread' },
] as const;

export interface ChapterListToolbarProps {
  query: string;
  onQueryChange(query: string): void;
  filter: ChapterFilter;
  onFilterChange(filter: ChapterFilter): void;
  newestFirst: boolean;
  onNewestFirstChange(newestFirst: boolean): void;
}

/** One row: the search box on the left; All / Read / Unread and a button that flips the order on the right. */
export function ChapterListToolbar(props: ChapterListToolbarProps) {
  const { newestFirst } = props;
  const flipLabel = newestFirst ? 'Oldest first' : 'Newest first';

  return (
    <div className={styles.toolbar}>
      <div className={styles.search}>
        <SearchField
          label="Search chapters"
          placeholder="Search chapters"
          value={props.query}
          onChange={props.onQueryChange}
        />
      </div>
      <div className={styles.options}>
        <SegmentedControl
          look="plain"
          label="Show"
          options={FILTER_OPTIONS}
          value={props.filter}
          onChange={props.onFilterChange}
        />
        <Button
          variant="icon"
          aria-label={flipLabel}
          title={flipLabel}
          icon={newestFirst ? <ArrowUpNarrowWide size={18} /> : <ArrowDownNarrowWide size={18} />}
          onClick={() => props.onNewestFirstChange(!newestFirst)}
        />
      </div>
    </div>
  );
}
