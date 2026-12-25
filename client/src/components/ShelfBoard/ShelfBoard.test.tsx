import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ShelfBoard } from './ShelfBoard.tsx';

/** A board 1000px wide whose top edge is 300px down the screen. */
function renderBoard() {
  const { container, unmount } = render(<ShelfBoard />);
  const board = container.firstElementChild as HTMLElement;
  board.getBoundingClientRect = () => new DOMRect(100, 300, 1000, 16);
  return { board, light: board.firstElementChild as HTMLElement, unmount };
}

describe('ShelfBoard', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('is decoration, and dark until something comes near', () => {
    const { board } = renderBoard();
    expect(board).toHaveAttribute('aria-hidden', 'true');
    expect(board).not.toHaveAttribute('data-lit');
  });

  it('lights up under a mouse that is near, brighter the closer it gets', () => {
    const { board, light } = renderBoard();
    fireEvent.pointerMove(window, { pointerType: 'mouse', clientX: 400, clientY: 220 });
    expect(board).toHaveAttribute('data-lit');
    expect(light.style.transform).toBe('translateX(300px)');
    const far = Number(light.style.opacity);
    fireEvent.pointerMove(window, { pointerType: 'mouse', clientX: 450, clientY: 305 });
    expect(light.style.transform).toBe('translateX(350px)');
    expect(Number(light.style.opacity)).toBeGreaterThan(far);
  });

  it('goes dark when the mouse moves away or leaves the window', () => {
    const { board } = renderBoard();
    fireEvent.pointerMove(window, { pointerType: 'mouse', clientX: 400, clientY: 300 });
    fireEvent.pointerMove(window, { pointerType: 'mouse', clientX: 400, clientY: 700 });
    expect(board).not.toHaveAttribute('data-lit');
    fireEvent.pointerMove(window, { pointerType: 'mouse', clientX: 400, clientY: 300 });
    fireEvent.pointerLeave(document.documentElement, { pointerType: 'mouse' });
    expect(board).not.toHaveAttribute('data-lit');
  });

  it('follows the page when it scrolls under a still mouse', () => {
    const { board } = renderBoard();
    fireEvent.pointerMove(window, { pointerType: 'mouse', clientX: 400, clientY: 300 });
    board.getBoundingClientRect = () => new DOMRect(100, -200, 1000, 16);
    fireEvent.scroll(window);
    expect(board).not.toHaveAttribute('data-lit');
    board.getBoundingClientRect = () => new DOMRect(100, 280, 1000, 16);
    fireEvent.scroll(window);
    expect(board).toHaveAttribute('data-lit');
  });

  it('glows while a finger holds it, and for a moment after a tap', () => {
    const { board } = renderBoard();
    fireEvent.pointerDown(window, { pointerType: 'touch', clientX: 400, clientY: 310 });
    act(() => void vi.advanceTimersByTime(5000));
    expect(board).toHaveAttribute('data-lit');
    fireEvent.pointerUp(window, { pointerType: 'touch', clientX: 400, clientY: 310 });
    expect(board).toHaveAttribute('data-lit');
    act(() => void vi.advanceTimersByTime(1000));
    expect(board).not.toHaveAttribute('data-lit');
  });

  it('goes dark when the finger turns out to be scrolling', () => {
    const { board } = renderBoard();
    fireEvent.pointerDown(window, { pointerType: 'touch', clientX: 400, clientY: 310 });
    fireEvent.pointerCancel(window, { pointerType: 'touch' });
    expect(board).not.toHaveAttribute('data-lit');
  });

  it('ignores a tap somewhere else', () => {
    const { board } = renderBoard();
    fireEvent.pointerDown(window, { pointerType: 'touch', clientX: 400, clientY: 100 });
    expect(board).not.toHaveAttribute('data-lit');
  });
});
