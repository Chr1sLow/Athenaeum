import { describe, expect, it } from 'vitest';
import { flow } from './shelfLayout.ts';

const shelf = { left: 20, right: 320, gap: 10, rowTops: [0, 200] };

describe('flow', () => {
  it('stands books of different widths side by side with the same gap between them', () => {
    expect(flow([50, 100, 50], shelf)).toEqual([
      { x: 20, y: 0 },
      { x: 80, y: 0 },
      { x: 190, y: 0 },
    ]);
  });

  it('starts the next shelf when one is full, and fills a shelf exactly to its edge', () => {
    expect(flow([145, 145, 145], shelf)).toEqual([
      { x: 20, y: 0 },
      { x: 175, y: 0 },
      { x: 20, y: 200 },
    ]);
  });

  it('puts a shelf that is not there yet as far below the last as the others are apart', () => {
    expect(flow([300, 300, 300], shelf).map((place) => place.y)).toEqual([0, 200, 400]);
  });
});
