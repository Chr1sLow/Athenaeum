import { createRequire } from 'node:module';
import { dirname, join, sep } from 'node:path';
import type { Block, BlockLayout } from '@athenaeum/shared';
import { OPS, getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { ImportError } from './errors.ts';
import { type InlineTag, type Run, isBreak, mostCommon, renderRuns, textFields, withoutLabel } from './inline.ts';
import { collapse, countWords, hasText, makeChapter } from './normalize.ts';
import { type Box, type Drawing, readDrawing } from './pdfDrawing.ts';
import type { ImportedBook, ImportedChapter, ImportedImage } from './types.ts';

const pdfjsRoot = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
/** pdf.js wants data folders as forward-slash paths ending in '/', even on Windows. */
const pdfjsDir = (name: string) => `${join(pdfjsRoot, name).split(sep).join('/')}/`;

/** One visual line of text on a page. */
interface Line {
  page: number;
  text: string;
  /** The same text in its styles, with note numbers as superscripts. */
  runs: Run[];
  x: number;
  y: number;
  width: number;
  /** The size of the line's ordinary (not superscript) text. */
  size: number;
  /** Note numbers raised in this line ("7" in `dokkaebi⁷`). */
  marks: string[];
  /** Set when the line starts with a raised number, as a footnote at the foot of a page does. */
  noteLabel?: string;
  /** The bordered box the line is printed in. */
  box?: Box & { id: number };
  /** Below a footnote rule: a short line drawn above the notes at the foot of a page. */
  belowRule: boolean;
  pageWidth: number;
}

/** A rebuilt paragraph (or heading line). */
interface Para {
  text: string;
  runs: Run[];
  layout: BlockLayout;
  page: number;
  y: number;
  size: number;
  heading: boolean;
  firstOnPage: boolean;
  /** Note numbers cited in this paragraph. */
  marks: string[];
  /** Set on a footnote: its number. */
  note?: string;
  /** Set on an illustration: it goes to the chapter's gallery, not its text. */
  image?: Illustration;
}

/** Text a reader reads, as opposed to a footnote or an illustration riding along in the stream. */
const textual = (p: Para) => !p.note && !p.image;

/** A footnote lifted from the foot of a page. */
interface Note {
  page: number;
  /** Where it ends: a long note runs on at the foot of the next page. */
  lastPage: number;
  label: string;
  runs: Run[];
}

const CHAPTER_RE =
  /^(chapter|ch\.|part|book|prologue|epilogue|interlude|afterword|foreword|preface|introduction|appendix)\b/i;
const PAGE_NUMBER_RE = /^(page\s+)?([\divxlc]+)(\s+of\s+\d+)?$/i;
/** Closing brackets include the CJK ones translated novels use to box quotes and system messages. */
const SENTENCE_END_RE = /[.!?:;"'”’)\]」』】〉》）]$/;
const SECTION_WORDS = 3000;

/** Opening → closing bracket for the "boxes" that set off quotes, messages and titles. */
const BOX_BRACKETS: Record<string, string> = { '「': '」', '『': '』', '【': '】', '[': ']', '〈': '〉', '《': '》' };

export const endsSentence = (text: string) => SENTENCE_END_RE.test(text);

/**
 * True when a paragraph that opened with a box bracket ("「…", "[…") has just closed it. Such a
 * box stands on its own line in print, so the paragraph ends there even with no space after it.
 */
export function closesBracketBlock(first: string, last: string): boolean {
  const close = BOX_BRACKETS[first.charAt(0)];
  return !!close && last.endsWith(close);
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}

function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * p))]!;
}

function titleFromFilename(filename: string): string {
  return collapse(filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')) || 'Untitled';
}

type PdfDoc = Awaited<ReturnType<typeof getDocument>['promise']>;
type TextItem = { str: string; transform: number[]; width: number; height: number; fontName: string };
type Row = { y: number; items: TextItem[] };

const itemSize = (it: TextItem) => Math.abs(it.transform[3]!) || it.height;
const rowSize = (row: Row) => Math.max(...row.items.map(itemSize));
/** What a note number looks like: 7, 12, a, iv, *, †. */
const NOTE_LABEL_RE = /^(\d{1,3}|[a-z]{1,4}|[*†‡§¶]{1,3})$/i;

/**
 * A note number is set in small type a few points above the line it belongs to, so grouping by
 * baseline puts it in a row of its own (and the reader would show "7" on a line before the
 * sentence). Fold each such row back into the line just below it, and return the folded items.
 */
function foldRaisedRows(rows: Row[]): Set<TextItem> {
  const raised = new Set<TextItem>();
  for (const row of [...rows]) {
    const size = rowSize(row);
    const host = rows.find((h) => h !== row && size < rowSize(h) * 0.8 && row.y > h.y && row.y - h.y <= rowSize(h) * 0.6);
    if (!host || !row.items.every((it) => NOTE_LABEL_RE.test(it.str.trim()))) continue;
    host.items.push(...row.items);
    for (const it of row.items) raised.add(it);
    rows.splice(rows.indexOf(row), 1);
  }
  return raised;
}

type PdfPage = Awaited<ReturnType<PdfDoc['getPage']>>;

/** Whether each font on the page is bold or italic, going by its name ("Georgia-BoldItalic"). */
function fontStyles(page: PdfPage, items: TextItem[]): Map<string, InlineTag[]> {
  const styles = new Map<string, InlineTag[]>();
  for (const name of new Set(items.map((it) => it.fontName))) {
    const font = page.commonObjs.has(name) ? (page.commonObjs.get(name) as { name?: string; bold?: boolean; italic?: boolean }) : {};
    const cut = (font.name ?? '').replace(/^[A-Z]{6}\+/, '');
    const tags: InlineTag[] = [];
    if (font.bold || /bold|black|heavy|[-,]bd/i.test(cut)) tags.push('b');
    if (font.italic || /italic|oblique|[-,]it\b/i.test(cut)) tags.push('i');
    styles.set(name, tags);
  }
  return styles;
}

/** An item's text as runs, with the words that have a line drawn under them underlined. */
function itemRuns(it: TextItem, tags: InlineTag[], drawing: Drawing): Run[] {
  const x = it.transform[4]!;
  const y = it.transform[5]!;
  const under = drawing.horizontal.filter((h) => h.at < y + 0.5 && h.at > y - itemSize(it) * 0.35 && h.to > x && h.from < x + it.width);
  if (!under.length) return [{ text: it.str, tags }];
  const perChar = it.width / it.str.length;
  let at = 0;
  return it.str.split(/(\s+)/).map((part): Run => {
    const middle = x + (at + part.length / 2) * perChar;
    at += part.length;
    return { text: part, tags: part.trim() && under.some((h) => h.from <= middle && h.to >= middle) ? [...tags, 'u'] : tags };
  });
}

/** Numbers boxes across the whole book. */
type NextBox = () => number;

async function pageLines(doc: PdfDoc, pageIndex: number, nextBox: NextBox): Promise<Line[]> {
  const page = await doc.getPage(pageIndex + 1);
  // Drawing the page is also what loads its fonts, so this comes before asking for their names.
  const drawing = readDrawing(await page.getOperatorList());
  const boxes = drawing.boxes.map((b) => ({ ...b, id: nextBox() }));
  const content = await page.getTextContent();
  const items = (content.items as TextItem[]).filter((it) => typeof it.str === 'string' && it.str.trim());

  // Group text items into lines by baseline.
  const rows: Row[] = [];
  for (const it of items) {
    const y = it.transform[5]!;
    const row = rows.find((r) => Math.abs(r.y - y) <= Math.max(2, itemSize(it) * 0.25));
    if (row) row.items.push(it);
    else rows.push({ y, items: [it] });
  }
  const raised = foldRaisedRows(rows);
  const styles = fontStyles(page, items);
  const pageWidth = page.view[2]! - page.view[0]!;
  const pageMiddle = (page.view[1]! + page.view[3]!) / 2;
  // Longer than an underlined word, shorter than a box edge, with no text sitting right on it.
  const rule = drawing.horizontal.find(
    (h) =>
      h.at < pageMiddle &&
      h.to - h.from > pageWidth * 0.1 &&
      h.to - h.from < pageWidth * 0.6 &&
      !rows.some((r) => r.y >= h.at && r.y - h.at < rowSize(r) * 0.35) &&
      !boxes.some((b) => h.at >= b.bottom - 4 && h.at <= b.top + 4),
  );

  return rows
    .map((row): Line => {
      row.items.sort((a, b) => a.transform[4]! - b.transform[4]!);
      let text = '';
      const runs: Run[] = [];
      let right = -Infinity;
      const marks: string[] = [];
      for (const it of row.items) {
        const x = it.transform[4]!;
        const sup = raised.has(it);
        // A note number hangs on the word before it, so never put a space in front of one.
        if (!sup && text && x - right > itemSize(it) * 0.15 && !text.endsWith(' ') && !it.str.startsWith(' ')) {
          text += ' ';
          runs.push({ text: ' ', tags: [] });
        }
        if (sup) {
          const label = it.str.trim();
          marks.push(label);
          text += label;
          runs.push({ text: label, tags: ['sup'] });
        } else {
          text += it.str;
          runs.push(...itemRuns(it, styles.get(it.fontName) ?? [], drawing));
        }
        right = Math.max(right, x + it.width);
      }
      const first = row.items[0]!;
      const plain = row.items.filter((it) => !raised.has(it));
      const x = first.transform[4]!;
      return {
        page: pageIndex,
        text: collapse(text),
        runs,
        x,
        y: row.y,
        width: right - x,
        size: Math.max(...(plain.length ? plain : row.items).map(itemSize)),
        marks,
        noteLabel: raised.has(first) && plain.length ? first.str.trim() : undefined,
        box: boxes.find((b) => row.y > b.bottom && row.y < b.top && x >= b.left - 2 && right <= b.right + 2),
        belowRule: !!rule && row.y < rule.at,
        pageWidth,
      };
    })
    .filter((l) => l.text)
    .sort((a, b) => b.y - a.y);
}

/** Adds a line to running text, rejoining a word hyphenated across the break. */
function appendLine(runs: Run[], line: Line) {
  const last = runs.at(-1);
  if (!last) {
    runs.push(...line.runs);
    return;
  }
  if (!isBreak(last) && !last.tags.includes('sup') && /\p{L}-\s*$/u.test(renderRuns(runs).text)) {
    if (/^\p{Ll}/u.test(line.text)) runs[runs.length - 1] = { ...last, text: last.text.replace(/-\s*$/, '') };
    runs.push(...line.runs);
    return;
  }
  runs.push({ text: ' ', tags: [] }, ...line.runs);
}

/**
 * Lifts footnotes off the foot of each page: the run of small-type lines at the bottom, starting
 * at one that begins with a raised number. Lines after a numbered one continue that note.
 * Small type without a number (a credit line) stays in the text, unless it is under a footnote
 * rule: then it is the rest of a note from the page before.
 */
function extractFootnotes(pages: Line[][], bodySize: number): { pages: Line[][]; notes: Note[] } {
  const notes: Note[] = [];
  const small = (l: Line) => l.size < bodySize * 0.95;
  const withoutNotes = pages.map((lines, page) => {
    let start = lines.length;
    for (let i = lines.length - 1; i >= 0 && small(lines[i]!); i--) {
      if (lines[i]!.noteLabel || (lines[i]!.belowRule && notes.at(-1)?.lastPage === page - 1)) start = i;
    }
    let current: Note | undefined = notes.at(-1);
    for (const line of lines.slice(start)) {
      if (line.noteLabel) {
        const label = line.noteLabel;
        current = { page, lastPage: page, label, runs: withoutLabel(line.runs, label) };
        notes.push(current);
      } else {
        appendLine(current!.runs, line);
        current!.lastPage = page;
      }
    }
    return lines.slice(0, start);
  });
  return { pages: withoutNotes, notes };
}

/**
 * Puts each note into the paragraph stream right after the paragraph that cites it (or after
 * its page's last paragraph), so chapter splitting gives it to the chapter its number is in.
 * `parasToBlocks` then moves a chapter's notes to its end.
 */
function placeNotes(paras: Para[], notes: Note[]): Para[] {
  const after = new Map<number, Para[]>();
  for (const n of notes) {
    // The citing paragraph may have started on an earlier page, so take the nearest one up to this page.
    // (Numbers can restart in each chapter; the nearest is the right one.)
    let at = paras.findLastIndex((p) => p.page <= n.page && p.page >= n.page - 1 && p.marks.includes(n.label));
    if (at === -1) at = paras.findLastIndex((p) => textual(p) && p.page <= n.page);
    const anchor = paras[at];
    const note: Para = {
      text: renderRuns(n.runs).text,
      runs: n.runs,
      layout: {},
      page: anchor?.page ?? n.page,
      y: anchor?.y ?? 0,
      size: anchor?.size ?? 0,
      heading: false,
      firstOnPage: false,
      marks: [],
      note: n.label,
    };
    after.set(at, [...(after.get(at) ?? []), note]);
  }
  return [...(after.get(-1) ?? []), ...paras.flatMap((p, i) => [p, ...(after.get(i) ?? [])])];
}

/** Removes page numbers and running headers/footers. */
function stripPageFurniture(pages: Line[][], bodySize: number): Line[][] {
  const gaps = pages.flatMap((lines) => lines.slice(1).map((l, i) => lines[i]!.y - l.y)).filter((g) => g > 0);
  const lineGap = median(gaps) || bodySize * 1.4;

  // Headers and footers are set apart from the text: smaller type, or extra space between them.
  const setApart = (lines: Line[], l: Line) => {
    if (l.size < bodySize * 0.95) return true;
    const i = lines.indexOf(l);
    const neighbor = i < lines.length / 2 ? lines[i + 1] : lines[i - 1];
    return !neighbor || Math.abs(neighbor.y - l.y) > lineGap * 1.5;
  };
  const edge = (lines: Line[]) => [...new Set([...lines.slice(0, 2), ...lines.slice(-2)])].filter((l) => setApart(lines, l));
  const norm = (t: string) => t.toLowerCase().replace(/\d+/g, '').replace(/\s+/g, ' ').trim();
  const isCandidate = (l: Line) => l.size <= bodySize * 1.05 && !CHAPTER_RE.test(l.text) && l.text.length <= 80;

  const counts = new Map<string, number>();
  for (const lines of pages) {
    const seen = new Set(edge(lines).filter(isCandidate).map((l) => norm(l.text)));
    for (const key of seen) if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const minRepeats = Math.max(3, Math.ceil(pages.length * 0.3));
  const running = new Set([...counts].filter(([, n]) => n >= minRepeats).map(([k]) => k));

  return pages.map((lines) => {
    const first = lines[0];
    const last = lines[lines.length - 1];
    const edges = edge(lines);
    return lines.filter((l) => {
      const atEdge = l === first || l === last;
      if (atEdge && PAGE_NUMBER_RE.test(l.text) && l.size <= bodySize * 1.05) return false;
      if (edges.includes(l) && isCandidate(l) && running.has(norm(l.text))) return false;
      return true;
    });
  });
}

/**
 * The distance between wrapped lines of one paragraph: the smallest gap that is common. Not the
 * median: in a novel told in short paragraphs most gaps are the bigger space *between* paragraphs,
 * and measured against that, no paragraph break would ever stand out.
 */
function lineSpacing(gaps: number[], bodySize: number): number {
  const counts = new Map<number, number>();
  for (const g of gaps) if (g >= bodySize * 0.8) counts.set(Math.round(g), (counts.get(Math.round(g)) ?? 0) + 1);
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const common = [...counts].filter(([, n]) => n >= 2 && n >= total * 0.1).map(([g]) => g);
  return common.length ? Math.min(...common) : median(gaps) || bodySize * 1.4;
}

/** The column a line is set in: the page's margins, or the inside of its box. */
interface Column {
  left: number;
  right: number;
  /** Where centered lines have their middle. */
  middle: number;
}

/** How far off center, in points, a centered line may measure. */
const CENTER_SLACK = 3;

/**
 * The text margins of each page. Books bound with a wider inner margin shift left and right
 * pages, so odd and even pages are measured separately.
 */
function pageColumns(pages: Line[][], isBody: (l: Line) => boolean): Column[] {
  const measure = (lines: Line[]): Column | null => {
    const left = mostCommon(lines.map((l) => [l.x, 1] as const), 1);
    if (left === undefined) return null;
    const right = percentile(lines.filter((l) => l.x >= left - 1).map((l) => l.x + l.width), 0.95);
    // Ragged lines stop a little short of the right margin. If equal margins would explain where
    // they end, the page is symmetrical and its middle is the paper's.
    const equal = lines[0]!.pageWidth - left;
    return { left, right, middle: equal >= right - 2 && equal - right < (right - left) * 0.15 ? (left + equal) / 2 : (left + right) / 2 };
  };
  const unboxed = pages.map((lines) => lines.filter((l) => isBody(l) && !l.box));
  const whole = measure(unboxed.flat()) ?? measure(pages.flat()) ?? { left: 0, right: 0, middle: 0 };
  const sides = [0, 1].map((odd) => {
    const lines = unboxed.filter((_, i) => i % 2 === odd).flat();
    return lines.length >= 20 ? (measure(lines) ?? whole) : whole;
  });
  // A page or two of short lines says little about the right margin, so both sides share the width.
  const width = Math.max(...sides.map((c) => c.right - c.left));
  const shifted = Math.abs(sides[0]!.left - sides[1]!.left) > 2;
  return pages.map((_, i) => {
    const { left, middle } = sides[i % 2]!;
    return { left, right: left + width, middle: shifted ? left + width / 2 : middle };
  });
}

function buildParagraphs(pages: Line[][], picturePages: ReadonlySet<number>): Para[] {
  const all = pages.flat();
  const charWeighted = all.flatMap((l) => Array<number>(Math.min(l.text.length, 200)).fill(Math.round(l.size * 2) / 2));
  const bodySize = median(charWeighted);
  const isHeadingSize = (l: Line) => l.size >= bodySize * 1.15;

  const gaps: number[] = [];
  for (const lines of pages) {
    for (let i = 1; i < lines.length; i++) {
      const a = lines[i - 1]!;
      const b = lines[i]!;
      if (!isHeadingSize(a) && !isHeadingSize(b) && a.y > b.y) gaps.push(a.y - b.y);
    }
  }
  const lineGap = lineSpacing(gaps, bodySize);
  const columns = pageColumns(pages, (l) => !isHeadingSize(l));

  const columnOf = (l: Line): Column => {
    if (!l.box) return columns[l.page]!;
    // Text in a box is padded alike on both sides, so whichever line comes nearest an edge shows by how much.
    const inside = pages[l.page]!.filter((o) => o.box?.id === l.box!.id);
    const inner = Math.max(0, Math.min(bodySize, ...inside.flatMap((o) => [o.x - l.box!.left, l.box!.right - o.x - o.width])));
    return { left: l.box.left + inner, right: l.box.right - inner, middle: (l.box.left + l.box.right) / 2 };
  };
  const offset = (l: Line) => l.x - columnOf(l).left;
  const centered = (l: Line) => {
    const c = columnOf(l);
    return Math.abs(l.x + l.width / 2 - c.middle) <= CENTER_SLACK;
  };
  const step = bodySize * 0.8;

  /** Room left on a line after the next line's first word: wrapping would have used it. */
  const spareRoom = (line: Line, next: Line) => {
    if (/\p{L}-$/u.test(line.text)) return 0; // a word broken at the margin, wherever that is
    const c = columnOf(line);
    const firstWord = (next.width * next.text.split(' ')[0]!.length) / next.text.length;
    const start = centered(line) && offset(line) > step ? c.left : line.x;
    return (c.right - start - line.width - firstWord - line.size * 0.3) / Math.max(1, c.right - c.left);
  };

  /** True when `line` starts a new paragraph rather than carrying on the one `lines` holds. */
  const startsParagraph = (lines: Line[], line: Line): boolean => {
    const prev = lines.at(-1)!;
    const samePage = prev.page === line.page;
    if (isHeadingSize(line) || isHeadingSize(prev)) return true;
    if (closesBracketBlock(lines[0]!.text, prev.text)) return true;
    if (samePage && prev.y - line.y > lineGap * 1.4 * Math.max(1, line.size / bodySize)) return true;
    // A box that runs over the page is drawn as two; everywhere else a new box is a new paragraph.
    if (samePage ? prev.box?.id !== line.box?.id : !prev.box !== !line.box) return true;
    if (CHAPTER_RE.test(prev.text) && prev.text.length <= 40 && spareRoom(prev, line) > 0.4) return true;

    const spare = spareRoom(prev, line);
    if (spare > (endsSentence(prev.text) ? 0.1 : 0.15)) return true;
    if (centered(prev) && centered(line)) return false;
    const shift = offset(line) - offset(prev);
    // Further in: a first-line indent, unless the paragraph hangs from a longer first line.
    if (shift > step) return lines.length > 1 || endsSentence(prev.text) || spare > 0 || !samePage;
    // Further out: the line after a first-line indent, or the end of an inset passage.
    if (shift < -step) return lines.length > 1;
    return false;
  };

  const groups: Line[][] = [];
  for (const line of all) {
    const current = groups.at(-1);
    if (current && !startsParagraph(current, line)) current.push(line);
    else groups.push([line]);
  }

  // First-line indents, if the book uses them: one-line paragraphs have the same indent, and
  // must not be mistaken for inset text.
  const wrapped = groups.filter((g) => g.length > 1 && !g.every(centered) && !isHeadingSize(g[0]!));
  const indents = wrapped.map((g) => offset(g[0]!) - offset(g[1]!)).filter((d) => d > step / 2);
  const firstIndent = indents.length >= Math.max(2, wrapped.length * 0.2) ? mostCommon(indents.map((d) => [d, 1] as const), 1) : undefined;

  // Several lines starting at the same indent are inset; one of them is centered only by chance.
  const startsAt = new Map<number, number>();
  for (const l of all) startsAt.set(Math.round(offset(l)), (startsAt.get(Math.round(offset(l))) ?? 0) + 1);

  const layoutOf = (g: Line[]): BlockLayout => {
    const first = g[0]!;
    const c = columnOf(first);
    const layout: BlockLayout = {};
    const left = Math.min(...(g.length > 1 ? g.slice(1) : g).map(offset));
    const isFirstIndent = firstIndent !== undefined && g.length === 1 && Math.abs(left - firstIndent) <= 2;
    const byChance = g.length === 1 && !first.box && (startsAt.get(Math.round(left)) ?? 0) >= 8;
    if (!isFirstIndent && !byChance && g.every(centered) && Math.max(...g.map(offset)) > step) layout.align = 'center';
    else if (left > (c.right - c.left) * 0.3 && g.every((l) => Math.abs(l.x + l.width - c.right) <= CENTER_SLACK)) layout.align = 'right';
    else if (!isFirstIndent && left > step) layout.inset = Math.min(4, Math.max(1, Math.round(left / (bodySize * 1.5)))) as 1 | 2 | 3 | 4;
    if (first.box) layout.box = first.box.id;
    return layout;
  };

  /** The space above each paragraph; undefined at the top of a page, where it can't be told. */
  const above = groups.map((g, i) => {
    const last = groups[i - 1]?.at(-1);
    return last && last.page === g[0]!.page && !isHeadingSize(last) && !isHeadingSize(g[0]!) ? last.y - g[0]!.y : undefined;
  });
  const usualSpace = mostCommon(above.flatMap((a) => (a === undefined ? [] : [[a, 1] as const])), 1) ?? lineGap;
  const spaced = usualSpace > lineGap * 1.4;

  // The book's own type is the norm: if all of it is bold, none of it is marked.
  const letters = all.flatMap((l) => l.runs.flatMap((r) => (isBreak(r) ? [] : [{ n: r.text.trim().length, tags: r.tags }])));
  const total = letters.reduce((n, r) => n + r.n, 0);
  const usual = (['b', 'i'] as const).filter((tag) => letters.reduce((n, r) => n + (r.tags.includes(tag) ? r.n : 0), 0) > total / 2);

  const layouts = groups.map(layoutOf);
  // The halves of a box split by a page break become one.
  groups.forEach((g, i) => {
    const last = groups[i - 1]?.at(-1);
    if (last?.box && g[0]!.box && last.page !== g[0]!.page && last.box.id !== g[0]!.box.id) {
      const [from, to] = [g[0]!.box.id, layouts[i - 1]!.box!];
      for (const l of layouts) if (l.box === from) l.box = to;
    }
  });

  return groups.map((g, i): Para => {
    const first = g[0]!;
    const heading = g.every(isHeadingSize);
    const runs: Run[] = [];
    for (const l of g) appendLine(runs, l);
    const layout = layouts[i]!;
    const last = layouts[i - 1];
    const space = above[i];
    if (space !== undefined && last) {
      const plain = [layout, last].every((l) => !l.align && !l.inset && l.box === undefined);
      const together = !plain && !!last.align === !!layout.align && !!last.inset === !!layout.inset && last.box === layout.box;
      if (space <= lineGap * 1.4 && (spaced || together) && last.box === layout.box) layout.space = 'tight';
      else if (space >= usualSpace + lineGap * 1.5 && plain && !picturePages.has(first.page)) layout.space = 'wide';
    }
    return {
      text: renderRuns(runs).text,
      runs: runs.map((r) => (isBreak(r) ? r : { ...r, tags: r.tags.filter((t) => !usual.some((u) => u === t)) })),
      layout,
      marks: g.flatMap((l) => l.marks),
      page: first.page,
      y: first.y,
      size: Math.max(...g.map((l) => l.size)),
      heading,
      firstOnPage: pages[first.page]![0] === first,
    };
  });
}

function paraBlock(p: Para): Block {
  if (p.note) return { type: 'note', label: p.note, ...textFields(p.runs) };
  if (!p.heading) return { type: 'p', ...textFields(p.runs), ...p.layout };
  // Headings are bold already; an underline is part of how the book draws them, not of the words.
  const runs = p.runs.map((r): Run => (isBreak(r) ? r : { ...r, tags: r.tags.filter((t) => t !== 'b' && t !== 'u') }));
  return { type: 'h', level: 2, ...textFields(runs), ...p.layout };
}

/** A chapter's blocks: its text, then its footnotes, the way a book prints endnotes. */
function parasToBlocks(paras: Para[]): Block[] {
  return [...paras.filter(textual), ...paras.filter((p) => p.note)].map(paraBlock);
}

/** A chapter from its slice of the stream: text, then notes, with illustrations in its gallery. */
function toChapter(title: string, paras: Para[]): ImportedChapter {
  const gallery = paras.flatMap((p) => (p.image ? [{ key: p.image.key, width: p.image.width, height: p.image.height }] : []));
  return { ...makeChapter(title, parasToBlocks(paras)), gallery };
}

function chunkIntoSections(paras: Para[], bookTitle: string): ImportedChapter[] {
  const sections: Para[][] = [];
  let current: Para[] = [];
  let words = 0;
  for (const p of paras) {
    current.push(p);
    words += countWords(p.text);
    if (words >= SECTION_WORDS) {
      sections.push(current);
      current = [];
      words = 0;
    }
  }
  if (current.length) sections.push(current);
  if (sections.length === 1) return [toChapter(bookTitle, sections[0]!)];
  return sections.map((s, i) => toChapter(`Section ${i + 1}`, s));
}

/** Splits paragraphs at the given start indexes, with anything before the first as Front Matter. */
function splitAt(paras: Para[], starts: { index: number; title: string }[]): ImportedChapter[] {
  const chapters: ImportedChapter[] = [];
  const first = starts[0]!.index;
  const front = paras.slice(0, first);
  // Without any text before the first chapter, whatever is there (a frontispiece) joins that chapter.
  const frontIsText = hasText(parasToBlocks(front));
  if (frontIsText) chapters.push(toChapter('Front Matter', front));
  starts.forEach((s, i) => {
    const from = i === 0 && !frontIsText ? 0 : s.index;
    chapters.push(toChapter(s.title, paras.slice(from, starts[i + 1]?.index ?? paras.length)));
  });
  return chapters.filter((c) => c.blocks.length > 0 || c.gallery.length > 0);
}

async function chaptersFromOutline(doc: PdfDoc, paras: Para[]): Promise<ImportedChapter[] | null> {
  const outline = await doc.getOutline().catch(() => null);
  if (!outline?.length) return null;
  type Node = { title: string; dest: unknown; items?: Node[] };
  const flat: Node[] = [];
  const walk = (nodes: Node[]) => nodes.forEach((n) => (flat.push(n), n.items && walk(n.items)));
  walk(outline as Node[]);

  const targets: { title: string; page: number; top: number | null }[] = [];
  for (const node of flat) {
    try {
      const dest = typeof node.dest === 'string' ? await doc.getDestination(node.dest) : (node.dest as unknown[] | null);
      if (!Array.isArray(dest) || !dest[0]) continue;
      const page = await doc.getPageIndex(dest[0] as never);
      const top = (dest[1] as { name?: string })?.name === 'XYZ' && typeof dest[3] === 'number' ? dest[3] : null;
      const title = collapse(node.title);
      if (title) targets.push({ title, page, top });
    } catch {
      /* unresolvable bookmark */
    }
  }
  if (targets.length < 2) return null;

  const starts: { index: number; title: string }[] = [];
  for (const t of targets) {
    const index = paras.findIndex(
      (p) => textual(p) && (p.page > t.page || (p.page === t.page && (t.top === null || p.y <= t.top + 2))),
    );
    if (index === -1) continue;
    const last = starts[starts.length - 1];
    if (last && last.index === index) last.title = t.title;
    else if (!last || index > last.index) starts.push({ index, title: t.title });
  }
  return starts.length ? splitAt(paras, starts) : null;
}

function chaptersFromHeadings(paras: Para[]): ImportedChapter[] | null {
  const starts: { index: number; title: string }[] = [];
  for (let i = 0; i < paras.length; i++) {
    const p = paras[i]!;
    if (!textual(p)) continue;
    const short = p.text.length <= 80;
    const named = short && CHAPTER_RE.test(p.text);
    const bigAtTop = p.heading && short && p.firstOnPage;
    if (!named && !bigAtTop) continue;

    const index = i;
    let title = p.text;
    const next = paras[i + 1];
    // "Chapter 3" followed by its title line in the same large type → "Chapter 3: The Storm"
    // ("CHAPTER XI." + "Who Stole the Tarts?" → "CHAPTER XI. Who Stole the Tarts?")
    if (named && p.heading && next?.heading && next.text.length <= 60 && !next.text.endsWith('.') && !CHAPTER_RE.test(next.text)) {
      title = /[.:]$/.test(p.text) ? `${p.text} ${next.text}` : `${p.text}: ${next.text}`;
      i++;
    }
    starts.push({ index, title });
  }
  return starts.length ? splitAt(paras, dropTableOfContents(paras, starts)) : null;
}

/** A chapter needs at least this many words of text; fewer means its "heading" was a contents line. */
const MIN_CHAPTER_WORDS = 30;

/**
 * A contents page lists every chapter title, so it looks like a run of chapters with nothing in
 * them. Drop any start whose text before the next start is too short, keeping the last one.
 */
function dropTableOfContents(paras: Para[], starts: { index: number; title: string }[]) {
  return starts.filter((s, i) => {
    const next = starts[i + 1];
    if (!next) return true;
    const words = paras.slice(s.index + 1, next.index).reduce((n, p) => n + (p.heading || !textual(p) ? 0 : countWords(p.text)), 0);
    return words >= MIN_CHAPTER_WORDS;
  });
}

/** An embedded picture pulled out of the PDF, before it has a place in a chapter. */
interface Illustration {
  key: string;
  page: number;
  width: number;
  height: number;
}

/** Smaller pictures are ornaments, icons and scene-break flourishes, not illustrations. */
const MIN_IMAGE_SIDE = 150;
const MIN_IMAGE_AREA = 60_000;
/** Bigger pictures are scaled down to this on their long side. */
const MAX_IMAGE_SIDE = 2000;
/** A picture on this many pages or more is a logo or page decoration. */
const REPEATED_ON_PAGES = 3;

/** pdf.js pixel formats (`ImageKind`). */
const GRAYSCALE_1BPP = 1;
const RGB_24BPP = 2;
const RGBA_32BPP = 3;

type DecodedImage = { width: number; height: number; kind?: number; data?: Uint8Array | Uint8ClampedArray; ref?: string };
type ObjStore = { get(name: string, callback: (img: DecodedImage) => void): void };
type Canvas2d = {
  createImageData(w: number, h: number): { data: Uint8ClampedArray };
  putImageData(data: unknown, x: number, y: number): void;
  drawImage(image: unknown, x: number, y: number, w: number, h: number): void;
};
type CanvasFactory = {
  create(w: number, h: number): { canvas: { toBuffer(type: string, quality?: number): Buffer }; context: Canvas2d };
};

/** Decoded pixels as RGBA, whatever format pdf.js handed them over in. */
function toRgba(img: DecodedImage): Uint8ClampedArray | null {
  const { width, height, kind, data } = img;
  if (!data) return null;
  const n = width * height;
  if (kind === RGBA_32BPP) return new Uint8ClampedArray(data.buffer, data.byteOffset, n * 4);
  const out = new Uint8ClampedArray(n * 4);
  if (kind === RGB_24BPP) {
    for (let i = 0; i < n; i++) {
      out[i * 4] = data[i * 3]!;
      out[i * 4 + 1] = data[i * 3 + 1]!;
      out[i * 4 + 2] = data[i * 3 + 2]!;
      out[i * 4 + 3] = 255;
    }
    return out;
  }
  if (kind === GRAYSCALE_1BPP) {
    // One bit per pixel, rows padded to whole bytes; a set bit is white.
    const rowBytes = Math.ceil(width / 8);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const v = data[y * rowBytes + (x >> 3)]! & (0x80 >> (x & 7)) ? 255 : 0;
        out.set([v, v, v, 255], (y * width + x) * 4);
      }
    }
    return out;
  }
  return null;
}

/** Re-encodes decoded pixels as a JPEG, scaled down if they are very large. */
function encodeJpeg(factory: CanvasFactory, img: DecodedImage, rgba: Uint8ClampedArray): Buffer {
  const full = factory.create(img.width, img.height);
  const pixels = full.context.createImageData(img.width, img.height);
  pixels.data.set(rgba);
  full.context.putImageData(pixels, 0, 0);
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.width, img.height));
  if (scale === 1) return full.canvas.toBuffer('image/jpeg', 85);
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);
  const small = factory.create(w, h);
  small.context.drawImage(full.canvas, 0, 0, w, h);
  return small.canvas.toBuffer('image/jpeg', 85);
}

/**
 * The illustrations embedded in the PDF, in page order, as JPEGs. Skips ornaments too small to
 * be pictures and anything repeated on many pages (logos, page backgrounds).
 */
async function extractIllustrations(doc: PdfDoc): Promise<{ found: Illustration[]; images: ImportedImage[] }> {
  const factory = (doc as unknown as { canvasFactory: CanvasFactory }).canvasFactory;
  const uses: { page: number; name: string; objs: ObjStore }[] = [];
  for (let i = 0; i < doc.numPages; i++) {
    const page = await doc.getPage(i + 1);
    const ops = await page.getOperatorList();
    ops.fnArray.forEach((fn, j) => {
      if (fn !== OPS.paintImageXObject) return;
      const [name, w, h] = ops.argsArray[j] as [string, number, number];
      if (Math.min(w, h) < MIN_IMAGE_SIDE || w * h < MIN_IMAGE_AREA) return;
      // Images shared between pages live in commonObjs (their names start with "g_").
      const objs = (name.startsWith('g_') ? page.commonObjs : page.objs) as unknown as ObjStore;
      uses.push({ page: i, name, objs });
    });
  }

  const decoded = await Promise.all(uses.map((u) => new Promise<DecodedImage>((resolve) => u.objs.get(u.name, resolve))));
  const idOf = (i: number) => decoded[i]!.ref ?? uses[i]!.name;
  const pagesOf = new Map<string, Set<number>>();
  decoded.forEach((_, i) => pagesOf.set(idOf(i), (pagesOf.get(idOf(i)) ?? new Set()).add(uses[i]!.page)));

  const found: Illustration[] = [];
  const images: ImportedImage[] = [];
  const done = new Set<string>();
  for (const [i, img] of decoded.entries()) {
    const id = idOf(i);
    if (done.has(id) || pagesOf.get(id)!.size >= REPEATED_ON_PAGES) continue;
    done.add(id);
    const rgba = toRgba(img);
    if (!rgba) continue;
    const key = `pdf-image-${images.length}`;
    images.push({ key, mime: 'image/jpeg', data: encodeJpeg(factory, img, rgba) });
    found.push({ key, page: uses[i]!.page, width: img.width, height: img.height });
  }
  return { found, images };
}

/**
 * Puts each illustration into the stream after the last text on or before its page. Novels
 * print a chapter's pictures at its end, so they go to the chapter they follow.
 */
function placeIllustrations(paras: Para[], found: Illustration[]): Para[] {
  const after = new Map<number, Para[]>();
  for (const image of found) {
    const at = paras.findLastIndex((p) => textual(p) && p.page <= image.page);
    const anchor = paras[at];
    const para: Para = {
      text: '',
      runs: [],
      layout: {},
      page: anchor?.page ?? image.page,
      y: anchor?.y ?? 0,
      size: 0,
      heading: false,
      firstOnPage: false,
      marks: [],
      image,
    };
    after.set(at, [...(after.get(at) ?? []), para]);
  }
  return [...(after.get(-1) ?? []), ...paras.flatMap((p, i) => [p, ...(after.get(i) ?? [])])];
}

/** Page 1 as a JPEG: the cover for a PDF with no pictures. */
async function renderCover(doc: PdfDoc): Promise<{ mime: string; data: Buffer } | null> {
  try {
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(2, 600 / base.width) });
    const factory = (doc as unknown as { canvasFactory: { create(w: number, h: number): { canvas: { toBuffer(t: string, q?: number): Buffer }; context: unknown } } }).canvasFactory;
    const { canvas, context } = factory.create(Math.ceil(viewport.width), Math.ceil(viewport.height));
    await page.render({ canvasContext: context as never, viewport, canvas: canvas as never }).promise;
    return { mime: 'image/jpeg', data: canvas.toBuffer('image/jpeg', 82) };
  } catch {
    return null;
  }
}

export async function parsePdf(data: Buffer, filename: string): Promise<ImportedBook> {
  const task = getDocument({
    data: new Uint8Array(data),
    verbosity: 0,
    fontExtraProperties: true, // font names, which say what is bold or italic
    standardFontDataUrl: pdfjsDir('standard_fonts'),
    cMapUrl: pdfjsDir('cmaps'),
    cMapPacked: true,
  });
  let doc: PdfDoc;
  try {
    doc = await task.promise;
  } catch (err) {
    await task.destroy().catch(() => {});
    if ((err as { name?: string }).name === 'PasswordException') {
      throw new ImportError('This PDF is password-protected. Remove the password and try again.');
    }
    throw new ImportError("This PDF is damaged or isn't a valid PDF.");
  }

  try {
    const info = ((await doc.getMetadata().catch(() => null))?.info ?? {}) as { Title?: string; Author?: string };
    const title = collapse(info.Title ?? '') || titleFromFilename(filename);
    const author = collapse(info.Author ?? '') || null;

    const rawPages: Line[][] = [];
    let boxes = 0;
    for (let i = 0; i < doc.numPages; i++) rawPages.push(await pageLines(doc, i, () => ++boxes));
    const textChars = rawPages.flat().reduce((n, l) => n + l.text.length, 0);
    if (textChars < 20) {
      throw new ImportError("This PDF has no text layer (it may be a scan), so it can't be reflowed into a readable format.");
    }

    const bodySize = median(rawPages.flat().map((l) => l.size));
    // Page numbers go first, so a number under the footnotes isn't read as part of the last note.
    const { pages, notes } = extractFootnotes(stripPageFurniture(rawPages, bodySize), bodySize);
    const illustrations = await extractIllustrations(doc);
    const paras = placeIllustrations(placeNotes(buildParagraphs(pages, new Set(illustrations.found.map((f) => f.page))), notes), illustrations.found);

    const chapters =
      (await chaptersFromOutline(doc, paras)) ?? chaptersFromHeadings(paras) ?? chunkIntoSections(paras, title);
    if (!chapters.some((c) => hasText(c.blocks))) throw new ImportError('This PDF has no readable text.');

    // The first picture in the book (illustrations are in page order) makes a cover that fills
    // the card; a render of page 1 would be the picture on a white page. No pictures: page 1.
    const first = illustrations.images[0];
    const cover = first ? { mime: first.mime, data: first.data } : await renderCover(doc);
    return { title, author, description: null, cover, chapters, images: illustrations.images };
  } finally {
    await task.destroy().catch(() => {});
  }
}
