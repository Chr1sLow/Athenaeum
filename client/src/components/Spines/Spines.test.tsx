import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Spines } from './Spines.tsx';

const countBooks = (container: HTMLElement) => container.querySelectorAll('[data-spine]').length;

describe('Spines', () => {
  it('is decoration, hidden from screen readers', () => {
    const { container } = render(<Spines />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(countBooks(container)).toBeGreaterThan(5);
  });

  it('leaves out one book when one is missing', () => {
    const full = countBooks(render(<Spines />).container);
    expect(countBooks(render(<Spines missing />).container)).toBe(full - 1);
  });
});
