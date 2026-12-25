import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ColumnMark } from './ColumnMark.tsx';

describe('ColumnMark', () => {
  it('is decoration, hidden from screen readers, at the height asked for', () => {
    const { container } = render(<ColumnMark height={24} />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('height', '24');
  });
});
