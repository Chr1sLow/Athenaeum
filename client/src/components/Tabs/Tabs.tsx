import { type KeyboardEvent, type ReactNode, useId } from 'react';
import { formatCount } from '../../lib/format.ts';
import { nextTabIndex } from '../../lib/tabKeys.ts';
import styles from './Tabs.module.scss';

export interface TabItem {
  id: string;
  label: string;
  /** A number shown after the label, e.g. how many rows or books are inside. */
  count?: number;
}

export interface TabsProps {
  /** Name of the tab list. */
  label: string;
  items: readonly TabItem[];
  selectedId: string;
  onSelect(id: string): void;
  /** Shown beside the tab strip, e.g. a sort control. */
  aside?: ReactNode;
  /** Content of the selected tab. */
  children: ReactNode;
}

/**
 * Tabs that act as the page's title: large words over one panel, where brightness marks the current
 * one. Arrow keys, Home and End move between them.
 */
export function Tabs({ label, items, selectedId, onSelect, aside, children }: TabsProps) {
  const prefix = useId();
  const tabId = (id: string) => `${prefix}-tab-${id}`;
  const panelId = `${prefix}-panel`;

  const onKeyDown = (e: KeyboardEvent) => {
    const current = items.findIndex((item) => item.id === selectedId);
    const next = nextTabIndex(e.key, current, items.length);
    if (next === null) return;
    e.preventDefault();
    const target = items[next]!;
    onSelect(target.id);
    document.getElementById(tabId(target.id))?.focus();
  };

  return (
    <>
      <div className={styles.bar}>
        <div role="tablist" aria-label={label} className={styles.tabs} onKeyDown={onKeyDown}>
          {items.map((item) => {
            const selected = item.id === selectedId;
            return (
              <button
                key={item.id}
                id={tabId(item.id)}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={selected ? panelId : undefined}
                tabIndex={selected ? 0 : -1}
                className={styles.tab}
                onClick={() => onSelect(item.id)}
              >
                {item.label}
                {item.count !== undefined && (
                  <>
                    {' '}
                    <span className={styles.count}>{formatCount(item.count)}</span>
                  </>
                )}
              </button>
            );
          })}
        </div>
        {aside}
      </div>
      <div role="tabpanel" id={panelId} aria-labelledby={tabId(selectedId)} className={styles.panel}>
        {children}
      </div>
    </>
  );
}
