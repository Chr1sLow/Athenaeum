// Finds an EPUB's footnotes, wherever the book keeps them, so each can go to the chapter citing it.
import { BLOCK_TAGS, type DomNode, HEADING_LEVEL, tagOf } from './domBlocks.ts';
import { collapse } from './normalize.ts';


/** One parsed file of the book. */
export interface EpubDoc {
  path: string;
  root: DomNode;
}

/** A link's target: `path#fragment` inside the book, or null for links that leave it. */
export type LinkTarget = (docPath: string, href: string) => string | null;

const NOTE_REF = /(^|\s)(noteref|doc-noteref)(\s|$)/;
const NOTE = /(^|\s)(footnote|endnote|rearnote|doc-footnote|doc-endnote)(\s|$)/;
/** 1, [12], (a), *, † … */
const LABEL_RE = /^[[(]?(\d{1,4}|[a-z]|[ivxl]{1,6}|[*†‡§¶]{1,3})[\])]?[.:]?$/i;

export const labelOf = (link: DomNode) => LABEL_RE.exec(collapse(link.textContent ?? ''))?.[1] ?? null;

const kindOf = (el: DomNode) => `${el.getAttribute?.('epub:type') ?? ''} ${el.getAttribute?.('role') ?? ''}`;

export function elements(root: DomNode): DomNode[] {
  const out: DomNode[] = [];
  const walk = (n: DomNode) => {
    for (const child of Array.from(n.childNodes)) {
      if (child.nodeType !== 1) continue;
      out.push(child);
      walk(child);
    }
  };
  walk(root);
  return out;
}

/** The element and what surrounds it, up to and including the paragraph (or list item, …) it is in. */
function upToBlock(el: DomNode): DomNode[] {
  const chain: DomNode[] = [];
  for (let n: DomNode | null | undefined = el; n?.getAttribute; n = n.parentNode) {
    chain.push(n);
    if (BLOCK_TAGS.has(tagOf(n)) || tagOf(n) in HEADING_LEVEL) break;
  }
  return chain;
}

/** A link that may cite a note. */
export interface Citation {
  target: string;
  label: string;
  /** The book says outright that this is a note reference. */
  marked: boolean;
  /** Where a link back from the note could point. */
  origins: string[];
}

/** Cheap test for files worth searching: most chapters cite nothing. */
export const mayCite = (xhtml: string) => /noteref|<a\b[^>]*\bhref\s*=\s*["'][^"']*#/.test(xhtml);

export function citationsIn({ path, root }: EpubDoc, resolve: LinkTarget): Citation[] {
  return elements(root).flatMap((el): Citation[] => {
    if (tagOf(el) !== 'a') return [];
    const target = resolve(path, el.getAttribute?.('href') ?? '');
    const label = labelOf(el);
    if (!target || !label) return [];
    const chain = upToBlock(el);
    const block = chain.at(-1)!;
    // The link back from a note looks just like the link to it, but it opens its paragraph.
    const opensBlock = LABEL_RE.test(collapse(block.textContent ?? '').slice(0, collapse(el.textContent ?? '').length));
    const marked = NOTE_REF.test(kindOf(el));
    if (!marked && (opensBlock || tagOf(block) in HEADING_LEVEL)) return [];
    return [{ target, label, marked, origins: chain.flatMap((n) => (n.getAttribute?.('id') ? [`${path}#${n.getAttribute('id')}`] : [])) }];
  });
}

export interface FoundNote {
  /** The element holding the whole note. */
  el: DomNode;
  target: string;
  /** Links inside it that lead back to the text. */
  backlinks: Set<DomNode>;
}

/** The notes in one file that `citations` (pointing into this file) lead to. */
export function notesIn({ path, root }: EpubDoc, citations: Citation[], resolve: LinkTarget): FoundNote[] {
  const byId = new Map<string, DomNode>(elements(root).flatMap((el) => (el.getAttribute?.('id') ? [[`${path}#${el.getAttribute('id')}`, el] as const] : [])));
  const origins = new Set(citations.flatMap((c) => c.origins));
  const found = new Map<DomNode, FoundNote>();
  const shared = new Set<DomNode>();
  for (const { target, marked } of citations) {
    const at = byId.get(target);
    if (!at) continue;
    const chain = upToBlock(at);
    const el = chain.find((n) => NOTE.test(kindOf(n))) ?? chain.at(-1)!;
    const inside = elements(el);
    const backlinks = new Set(
      inside.filter((a) => {
        if (tagOf(a) !== 'a') return false;
        const back = resolve(path, a.getAttribute?.('href') ?? '');
        return /backlink/.test(kindOf(a)) || (!!back && origins.has(back));
      }),
    );
    const isNote = NOTE.test(kindOf(el)) || marked || backlinks.size > 0;
    const isSection = /^(body|html|section|table|ol|ul)$/.test(tagOf(el)) && !NOTE.test(kindOf(el));
    if (!isNote || isSection || [el, ...inside].some((n) => tagOf(n) in HEADING_LEVEL)) continue;
    const known = found.get(el);
    if (known && known.target !== target) shared.add(el);
    else found.set(el, { el, target, backlinks });
  }
  // One element holding several notes can't be told apart, so it stays where the book put it.
  return [...found.values()].filter((n) => !shared.has(n.el));
}

