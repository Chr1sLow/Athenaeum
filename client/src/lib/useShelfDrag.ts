import {
  type DragEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { flow, type Place } from './shelfLayout.ts';
import { moveItem } from './shelfOrder.ts';

/** How far a mouse moves before a press becomes a drag. */
const DRAG_PX = 6;
/** On touch screens a swipe scrolls, so a book is picked up by holding it still. */
const HOLD_MS = 300;
const HOLD_SLOP_PX = 8;
/** Near the ends of a scrolling shelf, or the top and bottom of the screen, a dragged book scrolls by up to this many pixels a frame. */
const EDGE_PX = 56;
const EDGE_SPEED = 14;
const SETTLE_MS = 180;

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** How far past a comfortable distance from either edge `at` is, from -1 to 1. */
const edgePull = (at: number, start: number, end: number) =>
  clamp((Math.max(0, at - (end - EDGE_PX)) - Math.max(0, start + EDGE_PX - at)) / EDGE_PX, -1, 1);

export interface ShelfDrag {
  /** Where the dragged book stood. */
  from: number;
  /** Where it would stand if you let go. */
  to: number;
  /** Let go, and sliding into its new place. */
  settling: boolean;
  /** Where each book stood, and where it would stand if you let go. */
  places: Place[];
  landings: Place[];
}

export interface ShelfDragOptions {
  /** The books in the order they stand in. */
  ids: string[];
  /** Holds one child for each id, in one row or several. */
  shelfRef: RefObject<HTMLElement | null>;
  /** Must lead to new `ids`. Until they arrive the books stay where they were dropped, so nothing jumps in between. */
  onReorder(ids: string[], movedId: string): void;
  /** Whether the book at `from` may stand at `to`. Every place may be used when left out. */
  canStandAt?(from: number, to: number): boolean;
}

/**
 * Drag to reorder books that stand in one row or several, equally wide or not. The dragged book follows the pointer exactly
 * (written straight to its style, with no render per move); the others only move when the gap does.
 */
export function useShelfDrag({ ids, shelfRef, onReorder, canStandAt }: ShelfDragOptions) {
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
    const places = Array.from(shelf.children as unknown as HTMLElement[], (child) => ({ x: child.offsetLeft, y: child.offsetTop }));
    const home = places[from]!;
    const landingsAt = landingPlaces(shelf, places, from);
    /** Where the dragged book itself would stand, for each place in the order it could take. */
    const landings = places.map((_, i) => landingsAt(i)[from]!);
    const xs = landings.map((place) => place.x);
    const ys = landings.map((place) => place.y);
    const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const start = { x: e.clientX, y: e.clientY, shelfScroll: shelf.scrollLeft, pageScroll: window.scrollY };
    const listeners = new AbortController();
    const pointer = { x: start.x, y: start.y };
    let to = from;
    let frame = 0;
    let timer = 0;

    /** The usable place in the order that would land the book nearest to a point. */
    const nearestTo = (x: number, y: number) => {
      let best = from;
      let bestDistance = Infinity;
      landings.forEach((place, i) => {
        const distance = Math.hypot(place.x - x, place.y - y);
        if (distance >= bestDistance || (canStandAt && !canStandAt(from, i))) return;
        best = i;
        bestDistance = distance;
      });
      return best;
    };

    const follow = () => {
      const x = clamp(home.x + pointer.x - start.x + shelf.scrollLeft - start.shelfScroll, minX, maxX);
      const y = clamp(home.y + pointer.y - start.y + window.scrollY - start.pageScroll, minY, maxY);
      el.style.transform = `translate(${x - home.x}px, ${y - home.y}px)`;
      const next = nearestTo(x, y);
      if (next === to) return;
      to = next;
      setCurrent({ order, from, to, settling: false, places, landings: landingsAt(to) });
    };

    const scrollAtEdges = () => {
      frame = requestAnimationFrame(scrollAtEdges);
      if (shelf.scrollWidth > shelf.clientWidth) {
        const { left, right } = shelf.getBoundingClientRect();
        const pull = edgePull(pointer.x, left, right);
        if (pull) {
          shelf.scrollLeft += pull * EDGE_SPEED;
          follow();
        }
      }
      // Several rows: another one may be off the screen.
      if (maxY > minY) {
        const pull = edgePull(pointer.y, 0, window.innerHeight);
        if (pull) {
          window.scrollBy(0, pull * EDGE_SPEED);
          follow();
        }
      }
    };

    const lift = () => {
      liftedRef.current = true;
      el.setPointerCapture?.(pointerId);
      setCurrent({ order, from, to: from, settling: false, places, landings: places });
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
      pointer.x = ev.clientX;
      pointer.y = ev.clientY;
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
      el.style.transform = moveBetween(home, landings[to]!);
      setCurrent({ order, from, to, settling: true, places, landings: landingsAt(to) });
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

  /** Goes on the shelf itself. */
  const shelfHandlers = {
    /** Holding a finger on a book would otherwise open the browser's menu. */
    onContextMenu: (e: MouseEvent) => {
      if (stopRef.current) e.preventDefault();
    },
    /** The browser's own dragging of links and pictures would take over from ours. */
    onDragStart: (e: DragEvent) => e.preventDefault(),
  };

  return { drag, onPointerDown, wasDropped, shelfHandlers };
}

/**
 * For each place `to` in the order, where every book (by its current index) stands once the one at
 * `from` has moved there. Equally wide books just trade places; others push the rest along.
 */
function landingPlaces(shelf: HTMLElement, places: Place[], from: number): (to: number) => Place[] {
  const indexes = places.map((_, i) => i);
  const widths = Array.from(shelf.children, (child) => child.getBoundingClientRect().width);
  const equal = widths.every((width) => Math.abs(width - widths[0]!) < 1);
  const style = getComputedStyle(shelf);
  const left = places[0]!.x;
  const bounds = {
    left,
    right: left + shelf.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
    gap: parseFloat(style.columnGap),
    rowTops: [...new Set(places.map((place) => place.y))],
  };

  return (to) => {
    const sequence = moveItem(indexes, from, to);
    const spots = equal ? places : flow(sequence.map((i) => widths[i]!), bounds);
    const landings: Place[] = [];
    sequence.forEach((index, at) => {
      landings[index] = spots[at]!;
    });
    return landings;
  };
}

const moveBetween = (a: Place, b: Place) => `translate(${b.x - a.x}px, ${b.y - a.y}px)`;

/** The transform that moves the book at `index` aside for the dragged one; undefined when it stays put. */
export function stepAside(index: number, drag: ShelfDrag | null): string | undefined {
  if (!drag || index === drag.from) return undefined;
  const place = drag.places[index]!;
  const landing = drag.landings[index]!;
  return place.x === landing.x && place.y === landing.y ? undefined : moveBetween(place, landing);
}
