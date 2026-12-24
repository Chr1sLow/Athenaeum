// The lines a PDF page draws around and under its text: bordered boxes, underlines and footnote rules.
import { OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

/** A straight horizontal (`at` = y) or vertical (`at` = x) stroke, in page points. */
export interface Stroke {
  at: number;
  from: number;
  to: number;
}

export interface Box {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

export interface Drawing {
  horizontal: Stroke[];
  boxes: Box[];
}

type Matrix = [number, number, number, number, number, number];
type OperatorList = { fnArray: ArrayLike<number>; argsArray: ArrayLike<unknown> };

const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

const STROKES = new Set<number>([OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
const FILLS = new Set<number>([OPS.fill, OPS.eoFill]);
/** Filled shapes this thin (points) are lines drawn as rectangles. */
const THIN = 2.5;

/** pdf.js path data: an opcode, then its coordinates. */
const PATH_COORDS: Record<number, number> = { 0: 2, 1: 2, 2: 6, 3: 4, 4: 0 };

/** Each subpath as its corner points, or null if the data isn't in the shape we know. */
function subpaths(data: ArrayLike<number>): [number, number][][] | null {
  const out: [number, number][][] = [];
  for (let i = 0; i < data.length; ) {
    const op = data[i]!;
    const n = PATH_COORDS[op];
    if (n === undefined) return null;
    if (op === 0) out.push([]);
    const current = out.at(-1);
    if (!current) return null;
    if (n) current.push([data[i + n - 1]!, data[i + n]!]);
    else if (current[0]) current.push(current[0]);
    i += n + 1;
  }
  return out;
}

export function readDrawing(ops: OperatorList): Drawing {
  const horizontal: Stroke[] = [];
  const vertical: Stroke[] = [];
  let ctm: Matrix = [1, 0, 0, 1, 0, 0];
  const stack: Matrix[] = [];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i]!;
    const args = ops.argsArray[i] as unknown[] | null;
    if (fn === OPS.save) stack.push(ctm);
    else if (fn === OPS.restore) ctm = stack.pop() ?? ctm;
    else if (fn === OPS.transform) ctm = multiply(ctm, args as Matrix);
    else if (fn === OPS.paintFormXObjectBegin) {
      stack.push(ctm);
      if (args?.[0]) ctm = multiply(ctm, args[0] as Matrix);
    } else if (fn === OPS.paintFormXObjectEnd) ctm = stack.pop() ?? ctm;
    else if (fn === OPS.constructPath) {
      const paint = args?.[0] as number;
      const data = (args?.[1] as unknown[] | undefined)?.[0] as ArrayLike<number> | null | undefined;
      if (!data?.length || !(STROKES.has(paint) || FILLS.has(paint))) continue;
      for (const points of subpaths(data) ?? []) {
        const at = points.map(([x, y]) => [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]] as const);
        const xs = at.map(([x]) => x);
        const ys = at.map(([, y]) => y);
        const thin = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) <= THIN;
        if (FILLS.has(paint) && !thin) continue; // a background, not a line
        for (let j = 1; j < at.length; j++) {
          const [ax, ay] = at[j - 1]!;
          const [bx, by] = at[j]!;
          if (Math.abs(ay - by) < 0.5 && Math.abs(ax - bx) >= 4) horizontal.push({ at: ay, from: Math.min(ax, bx), to: Math.max(ax, bx) });
          else if (Math.abs(ax - bx) < 0.5 && Math.abs(ay - by) >= 8) vertical.push({ at: ax, from: Math.min(ay, by), to: Math.max(ay, by) });
        }
      }
    }
  }
  return { horizontal, boxes: findBoxes(horizontal, vertical) };
}

/** Slack, in points, for strokes that meet at a corner. */
const CORNER = 4;
const near = (a: number, b: number) => Math.abs(a - b) <= CORNER;

/** Boxes: two sides of the same height, with an edge across the top and the bottom. */
function findBoxes(horizontal: Stroke[], vertical: Stroke[]): Box[] {
  const boxes: Box[] = [];
  const sides = [...vertical].sort((a, b) => a.at - b.at);
  for (const [i, left] of sides.entries()) {
    const spans = (y: number, right: Stroke) => horizontal.some((h) => near(h.at, y) && h.from <= left.at + CORNER && h.to >= right.at - CORNER);
    const right = sides.slice(i + 1).find((s) => s.at - left.at > 30 && near(s.from, left.from) && near(s.to, left.to) && spans(left.from, s) && spans(left.to, s));
    if (!right) continue;
    const box = { left: left.at, right: right.at, bottom: left.from, top: left.to };
    // A border drawn as a double line or a thin rectangle finds the same box again.
    if (!boxes.some((b) => near(b.left, box.left) && near(b.right, box.right) && near(b.top, box.top) && near(b.bottom, box.bottom))) boxes.push(box);
  }
  return boxes;
}
