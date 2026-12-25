export interface Place {
  x: number;
  y: number;
}

export interface ShelfBounds {
  left: number;
  right: number;
  /** Between one book and the next. */
  gap: number;
  /** The top of each shelf there is now. */
  rowTops: number[];
}

/** Widths are measured in fractions of a pixel, so a full shelf may come out a hair too wide. */
const ROUNDING_PX = 0.5;

/** Where books of these widths stand when they fill one shelf after another, as `flex-wrap` places them. */
export function flow(widths: number[], { left, right, gap, rowTops }: ShelfBounds): Place[] {
  const topOf = (row: number) => {
    const last = rowTops.length - 1;
    const between = last > 0 ? rowTops[last]! - rowTops[last - 1]! : 0;
    return rowTops[row] ?? rowTops[last]! + (row - last) * between;
  };
  let row = 0;
  let x = left;
  return widths.map((width) => {
    if (x > left && x + width > right + ROUNDING_PX) {
      row++;
      x = left;
    }
    const place = { x, y: topOf(row) };
    x += width + gap;
    return place;
  });
}
