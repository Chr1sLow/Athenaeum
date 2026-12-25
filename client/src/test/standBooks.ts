import { vi } from 'vitest';

/** jsdom does no layout: stand a shelf's children 100px apart in rows 200px apart, in the order they are in the page. */
export function standBooks(perRow = Infinity) {
  const indexOf = (el: HTMLElement) => [...(el.parentElement?.children ?? [])].indexOf(el);
  vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
    return (indexOf(this) % perRow) * 100;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
    return Math.floor(indexOf(this) / perRow) * 200;
  });
}

export const mouse = { pointerId: 1, pointerType: 'mouse', button: 0, clientY: 300 };
export const touch = { pointerId: 2, pointerType: 'touch', button: 0, clientY: 300 };
