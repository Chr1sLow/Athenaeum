import type { Block, BlockLayout } from '@athenaeum/shared';
import type { CSSProperties, ReactNode } from 'react';
import { ChapterNotes, type NoteBlock } from '../ChapterNotes/ChapterNotes.tsx';
import styles from './ChapterBody.module.scss';

export interface ChapterBodyProps {
  bookId: string;
  blocks: Block[];
}

/** Class and style for a block the book sets apart; ordinary text gets neither. */
function layoutProps({ align, inset, space }: BlockLayout): { className?: string; style?: CSSProperties } {
  const names = [align && styles[align], inset && styles.inset, space && styles[space]].filter(Boolean);
  if (!names.length) return {};
  return { className: names.join(' '), style: inset ? ({ '--inset': inset } as CSSProperties) : undefined };
}

/** Text with its inline formatting. `html` is safe to insert: see `ChapterBody`. */
const content = (b: { text: string; html?: string }) =>
  b.html ? { dangerouslySetInnerHTML: { __html: b.html } } : { children: b.text };

function renderBlock(b: Exclude<Block, { type: 'note' }>, i: number, bookId: string): ReactNode {
  switch (b.type) {
    case 'p':
      return <p key={i} data-block={i} {...layoutProps(b)} {...content(b)} />;
    case 'h': {
      const Tag = b.level === 2 ? 'h2' : b.level === 3 ? 'h3' : 'h4';
      return <Tag key={i} data-block={i} {...layoutProps(b)} {...content(b)} />;
    }
    case 'hr':
      return <hr key={i} data-block={i} />;
    case 'img':
      return (
        <figure key={i} data-block={i}>
          <img src={`/api/books/${bookId}/images/${b.imageId}`} alt={b.alt ?? ''} loading="lazy" />
        </figure>
      );
  }
}

/**
 * The chapter text: paragraphs, headings, scene breaks and images, then any footnotes, each tagged with
 * `data-block={index}` for scroll tracking. `html` comes from the server's importer, which builds
 * it from an allow-list of inline tags (em, strong, i, b, sup, sub, small, u, s, br) with all text
 * escaped and no attributes, so it is safe to insert. Neighbouring blocks with the same `box`
 * number are drawn inside one border.
 */
export function ChapterBody({ bookId, blocks }: ChapterBodyProps) {
  const notes: { block: NoteBlock; index: number }[] = [];
  const groups: { box?: number; first: number; children: ReactNode[] }[] = [];
  blocks.forEach((b, i) => {
    if (b.type === 'note') {
      notes.push({ block: b, index: i }); // listed together at the end
      return;
    }
    const box = 'box' in b ? b.box : undefined;
    const last = groups.at(-1);
    if (last && last.box === box) last.children.push(renderBlock(b, i, bookId));
    else groups.push({ box, first: i, children: [renderBlock(b, i, bookId)] });
  });

  return (
    <div className={styles.body}>
      {groups.map((g) =>
        g.box === undefined ? (
          g.children
        ) : (
          <div key={`box-${g.first}`} className={styles.box}>
            {g.children}
          </div>
        ),
      )}
      {notes.length > 0 && <ChapterNotes notes={notes} />}
    </div>
  );
}
