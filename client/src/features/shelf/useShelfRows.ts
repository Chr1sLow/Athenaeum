import { type RefObject, useLayoutEffect, useState } from 'react';

/** Where each row of a wrapping list starts, in px from the top of its container, kept up to date as it is resized. */
export function useShelfRows(shelfRef: RefObject<HTMLElement | null>, order: string): number[] {
  const [rows, setRows] = useState<number[]>([]);

  useLayoutEffect(() => {
    const shelf = shelfRef.current!;
    const measure = () => {
      const tops = [...new Set(Array.from(shelf.children, (place) => (place as HTMLElement).offsetTop))];
      setRows((old) => (old.join() === tops.join() ? old : tops));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(shelf);
    return () => observer.disconnect();
  }, [shelfRef, order]);

  return rows;
}
