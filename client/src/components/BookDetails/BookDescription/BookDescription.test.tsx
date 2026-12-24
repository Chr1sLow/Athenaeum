import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BookDescription } from './BookDescription.tsx';

/** jsdom does no layout, so say how tall the text is and how much of it the clamp shows. */
function layout({ full, shown }: { full: number; shown: number }) {
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(full);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(shown);
}

afterEach(() => vi.restoreAllMocks());

describe('BookDescription', () => {
  it('shows a short description with no button', () => {
    layout({ full: 48, shown: 48 });
    render(<BookDescription text="A quiet story." />);
    expect(screen.getByText('A quiet story.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('leaves out blank lines while cut, and shows them once opened', async () => {
    layout({ full: 400, shown: 96 });
    const { container } = render(<BookDescription text={'First part.\n\nSecond part.'} />);
    const text = () => container.querySelector('p')!.textContent;
    expect(text()).toBe('First part.\nSecond part.');
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(text()).toBe('First part.\n\nSecond part.');
  });

  it('opens and closes a description too long to fit', async () => {
    layout({ full: 400, shown: 96 });
    render(<BookDescription text="A very long story." />);

    await userEvent.click(screen.getByRole('button', { name: 'Show more', expanded: false }));
    const less = screen.getByRole('button', { name: 'Show less', expanded: true });
    await userEvent.click(less);
    expect(screen.getByRole('button', { name: 'Show more', expanded: false })).toBeInTheDocument();
  });
});
