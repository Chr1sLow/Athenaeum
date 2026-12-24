// Helpers every importer uses to build the reader's normalized Block[] shape.
import type { Block } from '@athenaeum/shared';
import { decodeHTML } from 'entities';
import type { ImportedChapter } from './types.ts';

const WORD = /[\p{L}\p{N}]/u;

export function countWords(text: string): number {
  let n = 0;
  for (const token of text.split(/\s+/)) if (WORD.test(token)) n++;
  return n;
}

export function blockText(block: Block): string {
  return block.type === 'p' || block.type === 'h' || block.type === 'note' ? block.text : '';
}

export function hasText(blocks: Block[]): boolean {
  return blocks.some((b) => blockText(b).trim().length > 0);
}

/** The words of a title, ignoring case, accents and punctuation. */
const titleWords = (text: string) =>
  text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * Builds a chapter from its slice of the book. Leading headings that only repeat the title are
 * dropped (the reader shows the title itself), and footnotes go after the text.
 */
export function makeChapter(title: string, blocks: Block[]): ImportedChapter {
  const known = new Set(titleWords(title));
  const firstText = blocks.findIndex((b) => b.type !== 'h');
  const opening = (firstText === -1 ? blocks : blocks.slice(0, firstText)).filter((b) => !titleWords(blockText(b)).every((w) => known.has(w)));
  const rest = firstText === -1 ? [] : blocks.slice(firstText);
  const body = [...opening, ...rest.filter((b) => b.type !== 'note'), ...rest.filter((b) => b.type === 'note')];
  const first = body[0];
  if (first && 'space' in first) {
    const { space: _, ...atTop } = first; // nothing above it to be close to or far from
    body[0] = atTop;
  }
  const wordCount = body.reduce((n, b) => n + countWords(blockText(b)), 0);
  return { title, blocks: body, wordCount, gallery: [] };
}

/** Collapses runs of whitespace (including non-breaking spaces) to single spaces. */
export function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const XML_ENTITIES = new Set(['amp', 'lt', 'gt', 'quot', 'apos']);

/**
 * XHTML often uses HTML-only entities like &nbsp; that an XML parser leaves undecoded.
 * Rewrite them as numeric references first, so each entity is decoded exactly once.
 */
export function htmlEntitiesToNumeric(xml: string): string {
  return xml.replace(/&([a-zA-Z][a-zA-Z0-9]{1,31});/g, (match, name: string) => {
    if (XML_ENTITIES.has(name)) return match;
    const decoded = decodeHTML(match);
    if (decoded === match) return match;
    return [...decoded].map((ch) => `&#${ch.codePointAt(0)};`).join('');
  });
}
