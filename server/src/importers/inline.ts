// Styled text: every importer collects runs, and this turns them into a block's `text` and `html`.
import { escapeHtml } from './normalize.ts';

/** The only markup that ever reaches the reader, outermost first. No attributes, ever. */
const INLINE_TAGS = ['b', 'strong', 'i', 'em', 'u', 's', 'small', 'sub', 'sup'] as const;
export type InlineTag = (typeof INLINE_TAGS)[number];

/** A stretch of text in one style, or a line break. */
export type Run = { text: string; tags: readonly InlineTag[] } | { br: true };

export const isBreak = (run: Run): run is { br: true } => 'br' in run;

/** Collapses whitespace across runs. A space between two runs keeps only the styles they share. */
function tidy(runs: readonly Run[]): Run[] {
  const out: Run[] = [];
  let space = false;
  for (const run of runs) {
    if (isBreak(run)) {
      if (out.length) out.push(run);
      space = false;
      continue;
    }
    for (const [i, word] of run.text.split(/\s+/).entries()) {
      if (i > 0) space = true;
      if (!word) continue;
      const last = out.at(-1);
      if (space && last && !isBreak(last)) out.push({ text: ' ', tags: last.tags.filter((t) => run.tags.includes(t)) });
      out.push({ text: word, tags: run.tags });
      space = false;
    }
  }
  while (out.length && isBreak(out.at(-1)!)) out.pop();
  return out;
}

/** Plain text, and the same text as HTML built only from `INLINE_TAGS`, `<br>` and escaped text. */
export function renderRuns(runs: readonly Run[]): { text: string; html: string } {
  let text = '';
  let html = '';
  const open: InlineTag[] = [];
  const closeTo = (keep: (tag: InlineTag) => boolean) => {
    while (open.some((t) => !keep(t))) html += `</${open.pop()}>`;
  };
  for (const run of tidy(runs)) {
    if (isBreak(run)) {
      if (!text.endsWith(' ')) text += ' ';
      html += '<br>';
      continue;
    }
    closeTo((t) => run.tags.includes(t));
    for (const tag of INLINE_TAGS) {
      if (!run.tags.includes(tag) || open.includes(tag)) continue;
      open.push(tag);
      html += `<${tag}>`;
    }
    text += run.text;
    html += escapeHtml(run.text);
  }
  closeTo(() => false);
  return { text, html };
}

/** `{ text }`, plus `html` only when it says more than the text does. */
export function textFields(runs: readonly Run[]): { text: string; html?: string } {
  const { text, html } = renderRuns(runs);
  return html === escapeHtml(text) ? { text } : { text, html };
}

export const runsText = (runs: readonly Run[]) => runs.map((r) => (isBreak(r) ? ' ' : r.text)).join('');

/** The runs without a note's own number at the start ("1. ", "[1] "), which the reader shows itself. */
export function withoutLabel(runs: readonly Run[], label: string): Run[] {
  const [first, ...rest] = runs;
  if (first && !isBreak(first) && first.tags.includes('sup') && first.text.trim() === label) return rest;
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let skip = new RegExp(`^\\s*[[(]?${escaped}(?![\\p{L}\\p{N}])[\\])]?[.:]?`, 'u').exec(runsText(runs))?.[0].length ?? 0;
  return runs.flatMap((run): Run[] => {
    if (!skip || isBreak(run)) return [run];
    const cut = Math.min(skip, run.text.length);
    skip -= cut;
    return cut === run.text.length ? [] : [{ ...run, text: run.text.slice(cut) }];
  });
}

/** The value with the most weight, e.g. the type size most of a book's characters are set in. */
export function mostCommon(entries: Iterable<readonly [value: number, weight: number]>, step: number): number | undefined {
  const totals = new Map<number, number>();
  for (const [value, weight] of entries) {
    const key = Math.round(value / step);
    totals.set(key, (totals.get(key) ?? 0) + weight);
  }
  const best = [...totals].sort((a, b) => b[1] - a[1])[0];
  return best && best[0] * step;
}
