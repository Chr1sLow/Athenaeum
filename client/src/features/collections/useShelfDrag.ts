import { type MouseEvent, type PointerEvent as ReactPointerEvent, type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { moveItem } from './collectionSort.ts';

/** How far a mouse moves before a press becomes a drag. */
const DRAG_PX = 6;
/** On touch screens a swipe scrolls the shelf, so a book is picked up by holding it still. */
const HOLD_MS = 300;
const HOLD_SLOP_PX = 8;
/** Near either end of the shelf, a dragged book scrolls it by up to this many pixels a frame. */
const EDGE_PX = 56;
const EDGE_SPEED = 14;
const SETTLE_MS = 180;

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export interface ShelfDrag {
  /** Where the dragged book stood. */
  from: number;
  /** Where it would stand if you let go. */
  to: number;
  /** Let go, and sliding into its new place. */
  settling: boolean;
}

/**
 * Drag to reorder a row of equally wide books. The dragged book follows the pointer exactly (written
 * straight to its style, with no render per move); the others only move when the gap does.
 *
 * `onReorder` must lead to a new `ids`. Until it arrives the books stay where they were dropped, so
 * nothing jumps in between.
 */
export function useShelfDrag(ids: string[], shelfRef: RefObject<HTMLElement | null>, onReorder: (ids: string[], movedId: string) => void) {
  const [current, setCurrent] = useState<(ShelfDrag & { order: string }) | null>(null);
  /** Ends the press or drag in progress, putting everything back. Null when there is none. */
  const stopRef = useRef<(() => void) | null>(null);
  const liftedRef = useRef(false);
  const justDroppedRef = useRef(false);

  // The books are in a new order (or this unmounts): the page itself now shows the result.
  const order = ids.join();
  useLayoutEffect(() => () => stopRef.current?.(), [order]);
  // A drag only means something for the order it began in. Ignoring an old one in the very render that
  // brings the new order keeps the books from stepping aside twice.
  const drag: ShelfDrag | null = current?.order === order ? current : null;

  // While a book is held, the finger moves it instead of scrolling. React's own touch handlers can't
  // prevent scrolling, so this one is added by hand.
  useEffect(() => {
    const shelf = shelfRef.current;
    const holdStill = (e: TouchEvent) => {
      if (liftedRef.current) e.preventDefault();
    };
    shelf?.addEventListener('touchmove', holdStill, { passive: false });
    return () => shelf?.removeEventListener('touchmove', holdStill);
  }, [shelfRef]);

  function onPointerDown(e: ReactPointerEvent<HTMLElement>, from: number) {
    const shelf = shelfRef.current;
    if (!shelf || e.button !== 0 || ids.length < 2 || stopRef.current) return;

    const el = e.currentTarget;
    const { pointerId } = e;
    const isTouch = e.pointerType !== 'mouse';
    const [first, second] = shelf.children as unknown as HTMLElement[];
    const step = second!.offsetLeft - first!.offsetLeft;
    const last = ids.length - 1;
    const start = { x: e.clientX, y: e.clientY, scroll: shelf.scrollLeft };
    const listeners = new AbortController();
    let pointerX = start.x;
    let to = from;
    let frame = 0;
    let timer = 0;

    const follow = () => {
      const x = pointerX - start.x + shelf.scrollLeft - start.scroll;
      el.style.transform = `translateX(${clamp(x, -from * step, (last - from) * step)}px)`;
      const next = clamp(Math.round(from + x / step), 0, last);
      if (next === to) return;
      to = next;
      setCurrent({ order, from, to, settling: false });
    };

    const scrollAtEdges = () => {
      frame = requestAnimationFrame(scrollAtEdges);
      if (shelf.scrollWidth <= shelf.clientWidth) return;
      const { left, right } = shelf.getBoundingClientRect();
      const past = Math.max(0, pointerX - (right - EDGE_PX)) - Math.max(0, left + EDGE_PX - pointerX);
      if (!past) return;
      shelf.scrollLeft += clamp(past / EDGE_PX, -1, 1) * EDGE_SPEED;
      follow();
    };

    const lift = () => {
      liftedRef.current = true;
      el.setPointerCapture?.(pointerId);
      setCurrent({ order, from, to: from, settling: false });
      frame = requestAnimationFrame(scrollAtEdges);
    };

    const letGo = () => {
      listeners.abort();
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      liftedRef.current = false;
    };

    const stop = () => {
      letGo();
      el.style.transition = '';
      el.style.transform = '';
      stopRef.current = null;
      setCurrent(null);
    };

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      pointerX = ev.clientX;
      if (!liftedRef.current) {
        const moved = Math.hypot(ev.clientX - start.x, ev.clientY - start.y);
        if (isTouch && moved > HOLD_SLOP_PX) return stop();
        if (isTouch || moved < DRAG_PX) return;
        lift();
      }
      follow();
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (!liftedRef.current) return stop();
      letGo();
      // The browser may follow this with a click on the same book.
      justDroppedRef.current = true;
      window.setTimeout(() => {
        justDroppedRef.current = false;
      }, 50);

      const settleMs = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : SETTLE_MS;
      el.style.transition = `transform ${settleMs}ms var(--ease)`;
      el.style.transform = `translateX(${(to - from) * step}px)`;
      setCurrent({ order, from, to, settling: true });
      timer = window.setTimeout(() => {
        if (to === from) stop();
        else onReorder(moveItem(ids, from, to), ids[from]!);
      }, settleMs);
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && liftedRef.current) stop();
    };

    stopRef.current = stop;
    window.addEventListener('pointermove', onMove, { signal: listeners.signal });
    window.addEventListener('pointerup', onUp, { signal: listeners.signal });
    window.addEventListener('pointercancel', stop, { signal: listeners.signal });
    window.addEventListener('keydown', onKeyDown, { signal: listeners.signal });
    if (isTouch) timer = window.setTimeout(lift, HOLD_MS);
  }

  /** Call first in a book's click handler: true when the click is only the end of a drag. */
  const wasDropped = () => justDroppedRef.current;

  /** Holding a finger on a book would otherwise open the browser's menu. */
  const onContextMenu = (e: MouseEvent) => {
    if (stopRef.current) e.preventDefault();
  };

  return { drag, onPointerDown, onContextMenu, wasDropped };
}

/** How many places the book at `index` steps aside for the dragged one: -1, 0 or 1. */
export function stepAside(index: number, drag: ShelfDrag | null): -1 | 0 | 1 {
  if (!drag || index === drag.from) return 0;
  if (index > drag.from && index <= drag.to) return -1;
  if (index < drag.from && index >= drag.to) return 1;
  return 0;
}
