import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CLOTH_COUNT, coverCloth, GeneratedCover } from './GeneratedCover.tsx';

describe('GeneratedCover', () => {
  it('binds the same title in the same cloth every time', () => {
    expect(coverCloth('Dune')).toBe(coverCloth('Dune'));
    expect(coverCloth('Dune')).not.toBe(coverCloth('Emma'));
  });

  it('only uses the cloths there are, and all of them', () => {
    const cloths = new Set(Array.from({ length: 200 }, (_, i) => coverCloth(`Volume ${i}`)));
    expect([...cloths].sort()).toEqual(Array.from({ length: CLOTH_COUNT }, (_, i) => i + 1));
  });

  it('shows the full title on large and small covers', () => {
    render(<GeneratedCover title="The Lantern Road" size="small" />);
    expect(screen.getByTestId('generated-cover')).toHaveTextContent('The Lantern Road');
  });

  it('shows only the first letter on tiny covers', () => {
    render(<GeneratedCover title="The Lantern Road" size="tiny" />);
    expect(screen.getByTestId('generated-cover')).toHaveTextContent(/^T$/);
  });
});
