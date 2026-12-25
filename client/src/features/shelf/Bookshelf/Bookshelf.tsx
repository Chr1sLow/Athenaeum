import { type KeyboardEvent, type MouseEvent, type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react';
import { ShelfBoard } from '../../../components/ShelfBoard/ShelfBoard.tsx';
import { moveItem } from '../../../lib/shelfOrder.ts';
import { stepAside, useShelfDrag } from '../../../lib/useShelfDrag.ts';
import { useShelfRows } from '../useShelfRows.ts';
import styles from './Bookshelf.module.scss';

export interface BookshelfItem {
  id: string;
  /** Said to screen readers when it moves. */
  name: string;
  /** Items only trade places within their own group (pinned books stay in front). */
  group?: string;
  /** Its card, holding one link. */
  card: ReactNode;
}

export interface BookshelfProps {
  /** Name of the list. */
  label: string;
  items: BookshelfItem[];
  /** `book`: equal places in columns. `collection`: each as wide as its own covers, with the same gap between them. */
  size?: 'book' | 'collection';
  /** The items' ids in their new order. The caller shows that order right away. Without it, nothing can be moved. */
  onReorder?(ids: string[]): void;
}

/** The place nearest to straight above (-1) or below (1) the one at `from`, or -1 when there is no shelf there. */
function nextShelf(places: HTMLElement[], from: number, direction: -1 | 1): number {
  const { offsetTop, offsetLeft } = places[from]!;
  const beyond = places.filter((place) => (place.offsetTop - offsetTop) * direction > 0);
  const top = (direction > 0 ? beyond[0] : beyond.at(-1))?.offsetTop;
  const distance = (place: HTMLElement) => Math.abs(place.offsetLeft - offsetLeft);
  const [nearest] = beyond.filter((place) => place.offsetTop === top).sort((a, b) => distance(a) - distance(b));
  return nearest ? places.indexOf(nearest) : -1;
}

/**
 * Cards standing on as many shelves as they need. Drag one (on touch screens, hold it first), or press
 * Shift and an arrow key on its link, to move it.
 */
export function Bookshelf({ label, items, size = 'book', onReorder }: BookshelfProps) {
  const hintId = useId();
  const shelfRef = useRef<HTMLUListElement>(null);
  const refocusRef = useRef<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const ids = items.map((item) => item.id);
  const order = ids.join();
  const rows = useShelfRows(shelfRef, order);

  const reorder = (next: string[], movedId: string) => {
    const { name } = items.find((item) => item.id === movedId)!;
    setAnnouncement(`${name} is now ${next.indexOf(movedId) + 1} of ${next.length}.`);
    onReorder?.(next);
  };
  const canStandAt = (from: number, to: number) => items[from]!.group === items[to]!.group;
  const { drag, onPointerDown, wasDropped, shelfHandlers } = useShelfDrag({ ids, shelfRef, onReorder: reorder, canStandAt });

  const places = () => Array.from(shelfRef.current!.children) as HTMLElement[];

  // Moving a card in the page can drop its focus; give it back after a keyboard move.
  useLayoutEffect(() => {
    if (refocusRef.current) places()[ids.indexOf(refocusRef.current)]?.querySelector('a')?.focus();
    refocusRef.current = null;
  }, [order]);

  const onKeyDown = (e: KeyboardEvent, from: number) => {
    if (!onReorder || !e.shiftKey || !(e.target as HTMLElement).closest('a')) return;
    const targets: Record<string, () => number> = {
      ArrowLeft: () => from - 1,
      ArrowRight: () => from + 1,
      ArrowUp: () => nextShelf(places(), from, -1),
      ArrowDown: () => nextShelf(places(), from, 1),
    };
    const target = targets[e.key];
    if (!target) return;
    e.preventDefault();
    const to = target();
    if (to < 0 || to >= ids.length || !canStandAt(from, to)) return;
    refocusRef.current = ids[from]!;
    reorder(moveItem(ids, from, to), ids[from]!);
  };

  const ignoreDrop = (e: MouseEvent) => {
    if (wasDropped()) e.preventDefault();
  };

  return (
    <div className={`${styles.bookshelf} ${styles[size]}`}>
      {rows.map((top) => (
        <ShelfBoard key={top} top={`calc(${top}px + var(--shelf-cover-height))`} />
      ))}
      <ul ref={shelfRef} aria-label={label} aria-describedby={onReorder && hintId} className={styles.places} {...shelfHandlers}>
        {items.map((item, i) => {
          const lifted = drag?.from === i && !drag.settling;
          const className = [styles.item, onReorder && styles.movable, lifted && styles.lifted, drag && styles.dragging];
          // The dragged card's own position is written by useShelfDrag, so it gets no style from here.
          const shift = stepAside(i, drag);
          return (
            <li key={item.id} className={styles.place}>
              <div
                className={className.filter(Boolean).join(' ')}
                style={shift ? { transform: shift } : undefined}
                onPointerDown={onReorder && ((e) => onPointerDown(e, i))}
                onClickCapture={ignoreDrop}
                onKeyDown={(e) => onKeyDown(e, i)}
              >
                {item.card}
              </div>
            </li>
          );
        })}
      </ul>
      {onReorder && (
        <p id={hintId} className="visually-hidden">
          To move one along the shelf, press Shift and an arrow key on its link.
        </p>
      )}
      <p role="status" aria-label="Shelf order" className="visually-hidden">
        {announcement}
      </p>
    </div>
  );
}
