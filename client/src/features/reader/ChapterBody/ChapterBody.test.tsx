import type { Block } from '@athenaeum/shared';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ChapterBody } from './ChapterBody.tsx';
import styles from './ChapterBody.module.scss';

const show = (blocks: Block[]) => render(<ChapterBody bookId="b1" blocks={blocks} />);

describe('ChapterBody', () => {
  it('leaves ordinary paragraphs without any layout of their own', () => {
    show([{ type: 'p', text: 'Plain.' }]);
    const p = screen.getByText('Plain.');
    expect(p).not.toHaveAttribute('class');
    expect(p).not.toHaveAttribute('style');
  });

  it('sets centered, right-aligned, inset and closely spaced paragraphs the way the book does', () => {
    show([
      { type: 'p', text: 'Middle', align: 'center' },
      { type: 'p', text: 'Signed', align: 'right' },
      { type: 'p', text: 'Message', inset: 2 },
      { type: 'p', text: 'Verse', inset: 2, space: 'tight' },
      { type: 'p', text: 'Later', space: 'wide' },
    ]);
    expect(screen.getByText('Middle')).toHaveClass(styles.center!);
    expect(screen.getByText('Signed')).toHaveClass(styles.right!);
    expect(screen.getByText('Message')).toHaveClass(styles.inset!);
    expect(screen.getByText('Message').style.getPropertyValue('--inset')).toBe('2');
    expect(screen.getByText('Verse')).toHaveClass(styles.inset!, styles.tight!);
    expect(screen.getByText('Later')).toHaveClass(styles.wide!);
  });

  it('keeps formatting and line breaks in headings', () => {
    show([{ type: 'h', level: 2, text: 'Book One Dune', html: 'Book One<br><i>Dune</i>', align: 'center' }]);
    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading.innerHTML).toBe('Book One<br><i>Dune</i>');
    expect(heading).toHaveClass(styles.center!);
  });

  it('draws one box around neighbouring blocks that share it, and numbers blocks straight through', () => {
    const { container } = show([
      { type: 'p', text: 'Before' },
      { type: 'p', text: 'Name: Kim', box: 4 },
      { type: 'p', text: 'Age: 28', box: 4, space: 'tight' },
      { type: 'p', text: 'Another', box: 5 },
      { type: 'p', text: 'After' },
    ]);
    const boxes = [...container.querySelectorAll(`.${styles.box}`)];
    expect(boxes.map((b) => [...b.children].map((c) => c.textContent))).toEqual([['Name: Kim', 'Age: 28'], ['Another']]);
    expect([...container.querySelectorAll('[data-block]')].map((el) => el.getAttribute('data-block'))).toEqual(['0', '1', '2', '3', '4']);
  });
});
