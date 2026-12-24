// DOM → blocks, for formats that come as markup.
import type { Block, BlockLayout } from '@athenaeum/shared';
import { type Styles, toEms } from './css.ts';
import { type InlineTag, type Run, isBreak, mostCommon, runsText, textFields } from './inline.ts';

/** Minimal DOM surface we rely on (linkedom nodes satisfy it). */
export interface DomNode {
  nodeType: number;
  nodeName: string;
  textContent: string | null;
  childNodes: ArrayLike<DomNode>;
  parentNode?: DomNode | null;
  getAttribute?(name: string): string | null;
}

type Note = Extract<Block, { type: 'note' }>;
/** A run that still knows its type size, in ems of the root size. */
type SizedRun = Run & { size?: number };

/** A block as measured, before it is compared with the rest of the book. */
export type RawBlock =
  | { kind: 'done'; block: Extract<Block, { type: 'hr' | 'img' | 'note' }> }
  | {
      kind: 'text';
      runs: SizedRun[];
      /** Set on h1–h6. */
      heading?: 2 | 3 | 4;
      align?: 'center' | 'right';
      /** Left inset and the space above, in ems. `above` is unknown for a file's first block. */
      left: number;
      above?: number;
      box?: number;
      /** How many lists deep, for an item that shows a bullet or number. */
      listDepth: number;
    };

export interface BlockWalkOptions {
  styles: Styles;
  /** Maps an <img src> to an image key, or null to drop the image. */
  resolveImage(src: string): string | null;
  /** Called for every element id, with the index of the block it falls in. */
  onAnchor?(id: string, blockIndex: number): void;
  /** For a link that cites a footnote: its number, and the note itself the first time it is cited. */
  noteFor?(link: DomNode): { label: string; note: Note | null } | null;
  /** Elements to leave out, e.g. footnotes that moved to where they are cited. */
  skip?(el: DomNode): boolean;
  /** A number for a new bordered box. */
  nextBox?(): number;
}

const TEXT_NODE = 3;
const ELEMENT_NODE = 1;

const SKIP = new Set(['script', 'style', 'head', 'title', 'noscript', 'template', 'object', 'iframe', 'math']);
export const BLOCK_TAGS: ReadonlySet<string> = new Set([
  'p', 'div', 'section', 'article', 'aside', 'header', 'footer', 'main', 'body', 'html', 'nav',
  'blockquote', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'figure', 'figcaption', 'table', 'thead',
  'tbody', 'tfoot', 'tr', 'td', 'th', 'caption', 'pre', 'center', 'address', 'hgroup', 'details', 'summary',
]);
export const HEADING_LEVEL: Record<string, 2 | 3 | 4> = { h1: 2, h2: 2, h3: 3, h4: 4, h5: 4, h6: 4 };

export const tagOf = (n: DomNode) => n.nodeName.toLowerCase().replace(/^.*:/, '');

/** What a browser does with an element before any stylesheet, for the properties we read. */
const DEFAULTS: Record<string, string> = {
  i: 'font-style:italic', em: 'font-style:italic', cite: 'font-style:italic', dfn: 'font-style:italic',
  var: 'font-style:italic', address: 'font-style:italic',
  b: 'font-weight:bold', strong: 'font-weight:bold', th: 'font-weight:bold;text-align:center',
  u: 'text-decoration:underline', ins: 'text-decoration:underline',
  s: 'text-decoration:line-through', del: 'text-decoration:line-through', strike: 'text-decoration:line-through',
  sup: 'vertical-align:super', sub: 'vertical-align:sub', small: 'font-size:0.83em',
  center: 'text-align:center', caption: 'text-align:center', pre: 'white-space:pre;margin:1em 0',
  p: 'margin:1em 0', dl: 'margin:1em 0', hr: 'margin:0.5em 0',
  h1: 'margin:0.67em 0', h2: 'margin:0.83em 0', h3: 'margin:1em 0', h4: 'margin:1.33em 0', h5: 'margin:1.67em 0', h6: 'margin:2.33em 0',
  blockquote: 'margin:1em 2.5em', figure: 'margin:1em 2.5em', dd: 'margin-left:2.5em',
  ul: 'margin:1em 0;padding-left:2.5em;list-style-type:disc', ol: 'margin:1em 0;padding-left:2.5em;list-style-type:decimal',
};
const DEFAULT_DECLARATIONS = new Map(
  Object.entries(DEFAULTS).map(([tag, css]) => [tag, css.split(';').map((d) => d.split(':') as [string, string])]),
);

/** Properties an element hands down to what it contains. */
interface Look {
  italic?: 'i' | 'em';
  bold?: 'b' | 'strong';
  underline: boolean;
  strike: boolean;
  raise?: 'sup' | 'sub';
  /** Type size in ems of the root size. */
  size: number;
  align?: 'center' | 'right';
  /** First-line indent in ems; negative when the first line hangs out to the left. */
  indent: number;
  bullet: string;
  pre: boolean;
}

/** Properties that describe the element's own box. */
interface OwnBox {
  hidden: boolean;
  block: boolean;
  left: number;
  above: number;
  below: number;
  bordered: boolean;
}

/** `margin: a b c d` → [top, right, bottom, left]. */
function sides(value: string): string[] {
  const v = value.split(/\s+/);
  return [v[0]!, v[1] ?? v[0]!, v[2] ?? v[0]!, v[3] ?? v[1] ?? v[0]!];
}

const NAMED_SIZES: Record<string, number> = {
  'xx-small': 0.6, 'x-small': 0.75, small: 0.89, medium: 1, large: 1.2, 'x-large': 1.5, 'xx-large': 2,
};

function fontSize(value: string, parent: number): number {
  if (value in NAMED_SIZES) return NAMED_SIZES[value]!;
  if (value === 'smaller') return parent * 0.83;
  if (value === 'larger') return parent * 1.2;
  if (value.endsWith('%')) return (parseFloat(value) / 100) * parent || parent;
  return toEms(value, parent) || parent;
}

function computeStyle(el: DomNode, styles: Styles, parent: Look): { look: Look; own: OwnBox } {
  const tag = tagOf(el);
  const props = new Map<string, string>(DEFAULT_DECLARATIONS.get(tag));
  const attr = el.getAttribute?.('align')?.toLowerCase();
  if (attr) props.set('text-align', attr);
  // Shorthands are spelled out as they come, so a later `margin` overrides an earlier `margin-left`.
  const expand = (name: string, value: string) => {
    if (name === 'margin' || name === 'padding') {
      ['top', 'right', 'bottom', 'left'].forEach((side, i) => props.set(`${name}-${side}`, sides(value)[i]!));
    } else if (name === 'text-decoration-line') props.set('text-decoration', value);
    else if (name === 'list-style') props.set('list-style-type', value.split(/\s+/).find((v) => v !== 'inside' && v !== 'outside') ?? value);
    else props.set(name, value);
  };
  for (const [name, value] of [...props]) expand(name, value);
  for (const [name, value] of styles.declarations(el)) expand(name, value);

  const look: Look = { ...parent };
  const size = props.get('font-size');
  if (size) look.size = fontSize(size, parent.size);
  const ems = (name: string) => toEms(props.get(name), look.size) ?? 0;

  const slant = props.get('font-style');
  if (slant === 'normal') look.italic = undefined;
  else if (slant === 'italic' || slant?.startsWith('oblique')) look.italic ??= tag === 'em' ? 'em' : 'i';
  const weight = props.get('font-weight');
  if (weight === 'bold' || weight === 'bolder' || Number(weight) >= 600) look.bold ??= tag === 'strong' ? 'strong' : 'b';
  else if (weight === 'normal' || weight === 'lighter' || Number(weight) < 600) look.bold = undefined;
  const line = props.get('text-decoration') ?? '';
  if (line.includes('underline')) look.underline = true;
  if (line.includes('line-through')) look.strike = true;
  // Links are underlined to look clickable; the reader has no links to click.
  if (tag === 'a') look.underline = parent.underline;

  const raise = props.get('vertical-align');
  const isSup = raise === 'super' || (tag === 'sup' && raise !== 'baseline') || (look.size < parent.size && ems('vertical-align') > 0);
  if (isSup) look.raise = 'sup';
  else if (raise === 'sub') look.raise = 'sub';

  const align = props.get('text-align');
  if (align === 'center' || align === '-webkit-center') look.align = 'center';
  else if (align === 'right' || align === 'end') look.align = 'right';
  else if (align && align !== 'inherit') look.align = undefined;
  if (props.has('text-indent')) look.indent = ems('text-indent');
  look.bullet = props.get('list-style-type') ?? look.bullet;
  const space = props.get('white-space');
  if (space) look.pre = space.startsWith('pre');

  const border = (side: string) => {
    const value = `${props.get('border') ?? ''} ${props.get('border-style') ?? ''} ${props.get(`border-${side}`) ?? ''} ${props.get(`border-${side}-style`) ?? ''}`;
    return /solid|double|dashed|dotted|groove|ridge|inset|outset/.test(value) && !/(^|\s)0(px)?(\s|$)/.test(value);
  };
  return {
    look,
    own: {
      hidden: props.get('display') === 'none' || props.get('visibility') === 'hidden',
      block: props.get('display') === 'block',
      left: ems('margin-left') + ems('padding-left'),
      above: ems('margin-top') + ems('padding-top'),
      below: ems('margin-bottom') + ems('padding-bottom'),
      bordered: border('left') && border('right') && border('top') && border('bottom'),
    },
  };
}

function containsBlock(node: DomNode): boolean {
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType !== ELEMENT_NODE) continue;
    const tag = tagOf(child);
    if (BLOCK_TAGS.has(tag) || tag in HEADING_LEVEL || tag === 'hr' || tag === 'img' || tag === 'image' || tag === 'svg') return true;
    if (containsBlock(child)) return true;
  }
  return false;
}

const BULLETS: Record<string, string> = { disc: '•', circle: '◦', square: '▪' };

function roman(n: number): string {
  const steps: [number, string][] = [
    [1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i'],
  ];
  let out = '';
  for (const [value, digits] of steps) for (; n >= value; n -= value) out += digits;
  return out;
}

/** What a list item shows in front of its text; empty when the book hides it. */
function listMarker(style: string, n: number): string {
  if (style in BULLETS) return BULLETS[style]!;
  const letter = String.fromCharCode(97 + ((n - 1) % 26));
  if (/^(decimal|decimal-leading-zero)$/.test(style)) return `${n}.`;
  if (/^lower-(alpha|latin)$/.test(style)) return `${letter}.`;
  if (/^upper-(alpha|latin)$/.test(style)) return `${letter.toUpperCase()}.`;
  if (style === 'lower-roman') return `${roman(n)}.`;
  if (style === 'upper-roman') return `${roman(n).toUpperCase()}.`;
  return '';
}

/** Where text is, as the walk goes down the tree. */
interface Place {
  look: Look;
  left: number;
  heading?: 2 | 3 | 4;
  box?: number;
  listDepth: number;
}

const ROOT_LOOK: Look = { underline: false, strike: false, size: 1, indent: 0, bullet: 'none', pre: false };
/** The height of an empty line, in ems. */
const BLANK_LINE = 1.2;

/** Walks markup into measured blocks. Give a whole book's worth to `finishBlocks`. */
export function domToBlocks(root: DomNode, opts: BlockWalkOptions): RawBlock[] {
  const blocks: RawBlock[] = [];
  let runs: SizedRun[] = [];
  let notes: Note[] = [];
  let place: Place | null = null; // of the text collected in `runs`
  let marker = '';
  /** Space since the last text: margins that meet collapse into the biggest, empty lines add up. */
  let margin = 0;
  let blank = 0;

  const flush = () => {
    const at = place;
    const collected = runs;
    const cited = notes;
    place = null;
    runs = [];
    notes = [];
    if (!at) return;
    if (!runsText(collected).trim()) {
      // An empty paragraph is there for the blank line it makes.
      if (collected.some((r) => isBreak(r) || r.text.includes('\u00a0'))) blank += BLANK_LINE;
      return;
    }
    if (marker) collected.unshift({ text: `${marker} `, tags: [], size: at.look.size });
    blocks.push({
      kind: 'text',
      runs: collected,
      heading: at.heading,
      align: at.look.align,
      left: at.left + Math.min(0, at.look.indent),
      above: blocks.at(-1)?.kind === 'text' ? margin + blank : undefined,
      box: at.box,
      listDepth: marker || at.listDepth < 0 ? Math.abs(at.listDepth) : 0,
    });
    marker = '';
    margin = 0;
    blank = 0;
    for (const note of cited) blocks.push({ kind: 'done', block: note });
  };

  const tagsOf = (look: Look): InlineTag[] => [
    ...(look.bold ? [look.bold] : []),
    ...(look.italic ? [look.italic] : []),
    ...(look.underline ? (['u'] as const) : []),
    ...(look.strike ? (['s'] as const) : []),
    ...(look.raise ? [look.raise] : []),
  ];

  const addText = (text: string, at: Place, look: Look) => {
    place ??= at;
    const run = (t: string): SizedRun => ({ text: t, tags: tagsOf(look), size: look.size });
    if (!look.pre) runs.push(run(text));
    else text.split('\n').forEach((line, i) => runs.push(...(i ? [{ br: true } as const, run(line)] : [run(line)])));
  };

  const addInline = (node: DomNode, at: Place, look: Look) => {
    if (node.nodeType === TEXT_NODE) return addText(node.textContent ?? '', at, look);
    if (node.nodeType !== ELEMENT_NODE || SKIP.has(tagOf(node)) || opts.skip?.(node)) return;
    if (tagOf(node) === 'br') {
      place ??= at;
      runs.push({ br: true });
      return;
    }
    const cited = tagOf(node) === 'a' ? opts.noteFor?.(node) : null;
    if (cited) {
      addText(cited.label, at, { ...look, raise: 'sup' });
      if (cited.note) notes.push(cited.note);
      return;
    }
    const style = computeStyle(node, opts.styles, look);
    if (style.own.hidden) return;
    for (const child of Array.from(node.childNodes)) addInline(child, at, style.look);
  };

  const image = (el: DomNode) => {
    const src = el.getAttribute?.('src') ?? el.getAttribute?.('xlink:href') ?? el.getAttribute?.('href');
    const key = src ? opts.resolveImage(src) : null;
    if (!key) return;
    const alt = el.getAttribute?.('alt')?.trim();
    blocks.push({ kind: 'done', block: alt ? { type: 'img', imageId: key, alt } : { type: 'img', imageId: key } });
  };

  const visit = (node: DomNode, at: Place) => {
    let item = Number(node.getAttribute?.('start') ?? 1) || 1;
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === TEXT_NODE) {
        addText(child.textContent ?? '', at, at.look);
        continue;
      }
      if (child.nodeType !== ELEMENT_NODE) continue;
      const tag = tagOf(child);
      if (SKIP.has(tag)) continue;
      const id = child.getAttribute?.('id');
      if (id) opts.onAnchor?.(id, blocks.length);
      if (opts.skip?.(child)) continue;

      if (tag === 'br') {
        addInline(child, at, at.look);
        continue;
      }
      const { look, own } = computeStyle(child, opts.styles, at.look);
      if (own.hidden) continue;
      if (tag === 'hr') {
        flush();
        blocks.push({ kind: 'done', block: { type: 'hr' } });
      } else if (tag === 'img' || tag === 'image') {
        flush();
        image(child);
      } else if (BLOCK_TAGS.has(tag) || tag in HEADING_LEVEL || tag === 'svg' || own.block) {
        flush();
        margin = Math.max(margin, own.above);
        const inner: Place = {
          look,
          left: at.left + own.left,
          heading: HEADING_LEVEL[tag] ?? at.heading,
          box: at.box ?? (own.bordered ? opts.nextBox?.() : undefined),
          listDepth: tag === 'ul' || tag === 'ol' ? Math.abs(at.listDepth) + 1 : at.listDepth,
        };
        if (tag === 'li') {
          item = Number(child.getAttribute?.('value') ?? item) || item;
          marker = listMarker(look.bullet, item++);
          // Negative: this item shows a marker, so all of its paragraphs are set in.
          inner.listDepth = marker ? -Math.abs(at.listDepth) : Math.abs(at.listDepth);
        }
        visit(child, inner);
        flush();
        margin = Math.max(margin, own.below);
      } else if (containsBlock(child)) {
        // An inline element wrapping blocks or images (e.g. <a><img/></a>): walk into it.
        visit(child, { ...at, look });
      } else {
        addInline(child, at, at.look);
      }
    }
  };

  visit(root, { look: computeStyle(root, opts.styles, ROOT_LOOK).look, left: 0, listDepth: 0 });
  flush();
  return blocks;
}

const letters = (runs: SizedRun[]) => runsText(runs).trim().length;
/** The size most of a block's text is in, so a drop cap or a note number doesn't count. */
const mainSize = (runs: SizedRun[]) => mostCommon(runs.map((r) => [r.size ?? 1, isBreak(r) ? 0 : r.text.trim().length] as const), 0.01) ?? 1;

/** Type at least this much bigger than the body text makes a short paragraph a heading (as in PDFs). */
const HEADING_SIZE = 1.15;
const HEADING_MAX_LENGTH = 120;

/**
 * Turns measured blocks into the reader's, one for one. Sizes, insets and spacing only mean
 * something next to the book's ordinary paragraphs, so pass every block of the book at once.
 */
export function finishBlocks(raw: RawBlock[]): Block[] {
  const body = raw.filter((b) => b.kind === 'text' && !b.heading) as Extract<RawBlock, { kind: 'text' }>[];
  const bodySize = mostCommon(body.map((b) => [mainSize(b.runs), letters(b.runs)] as const), 0.01) || 1;
  const bodyLeft = mostCommon(body.map((b) => [b.left, letters(b.runs)] as const), 0.25) ?? 0;

  const layouts = raw.map((b): BlockLayout => {
    if (b.kind === 'done') return {};
    const layout: BlockLayout = {};
    if (b.align) layout.align = b.align;
    const inset = b.left - bodyLeft;
    const steps = Math.max(inset >= 0.8 ? Math.max(1, Math.round(inset / 1.5)) : 0, b.listDepth);
    // Being centered says where a line is; an inset on top of that would push it off center.
    if (steps && !b.align) layout.inset = Math.min(4, steps) as 1 | 2 | 3 | 4;
    if (b.box !== undefined) layout.box = b.box;
    return layout;
  });
  const isPlain = (l: BlockLayout) => !l.align && !l.inset && l.box === undefined;
  const usualSpace =
    mostCommon(raw.flatMap((b, i) => (b.kind === 'text' && !b.heading && b.above !== undefined && isPlain(layouts[i]!) ? [[b.above, 1] as const] : [])), 0.1) ?? 0;

  return raw.map((b, i): Block => {
    if (b.kind === 'done') return b.block;
    const size = mainSize(b.runs);
    const layout = layouts[i]!;
    const before = raw[i - 1];
    const scale = size / bodySize;
    const heading =
      b.heading ?? (scale >= HEADING_SIZE && letters(b.runs) <= HEADING_MAX_LENGTH ? (scale >= 1.5 ? 2 : scale >= 1.3 ? 3 : 4) : undefined);

    if (heading) {
      // A heading is already bold, and its lines are often set in different sizes.
      const runs = b.runs.map((r): Run => (isBreak(r) ? r : { text: r.text, tags: r.tags.filter((t) => t !== 'b' && t !== 'strong') }));
      return { type: 'h', level: heading, ...textFields(runs), ...layout };
    }

    if (b.above !== undefined && before?.kind === 'text' && !before.heading) {
      const last = layouts[i - 1]!;
      const together = !isPlain(layout) && !!last.align === !!layout.align && !!last.inset === !!layout.inset && last.box === layout.box;
      if (b.above <= 0.15 && (usualSpace >= 0.3 || together)) layout.space = 'tight';
      else if (b.above >= usualSpace + 0.9 && isPlain(layout) && isPlain(last)) layout.space = 'wide';
    }
    const runs = b.runs.map((r): Run => {
      if (isBreak(r)) return r;
      const small = (r.size ?? size) < size * 0.9 && !r.tags.includes('sup') && !r.tags.includes('sub');
      return { text: r.text, tags: small ? [...r.tags, 'small'] : r.tags };
    });
    return { type: 'p', ...textFields(runs), ...layout };
  });
}
