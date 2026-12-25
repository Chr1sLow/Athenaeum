import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { standBooks } from '../../../test/standBooks.ts';
import { Bookshelf } from './Bookshelf.tsx';

const items = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: id, card: <a href={`#${id}`}>{id}</a> }));
const boards = () => [...screen.getByRole('list').parentElement!.querySelectorAll<HTMLElement>(':scope > [aria-hidden]')];

describe('Bookshelf', () => {
  afterEach(() => void vi.restoreAllMocks());

  it('lays one board under each row of cards', () => {
    standBooks(2);
    render(<Bookshelf label="Books" items={items} />);
    expect(boards()).toHaveLength(3);
  });

  it('takes a board away when its last card goes', () => {
    standBooks(2);
    const { rerender } = render(<Bookshelf label="Books" items={items} />);
    rerender(<Bookshelf label="Books" items={items.slice(0, 4)} />);
    expect(boards()).toHaveLength(2);
  });
});
