import { type RefObject, useEffect } from 'react';

/** How far from a board, in px, a mouse starts to light it, and a finger does. */
const MOUSE_REACH = 130;
const TOUCH_REACH = 48;
/** How long the glow stays after a finger lifts, so a quick tap still shows it. */
const LINGER_MS = 450;

interface Light {
  /** 0 to 1. Below or at 0 the board is dark. */
  strength: number;
  /** From the board's left edge, in px. */
  x: number;
}

function lightAt(board: HTMLElement, clientX: number, clientY: number, touch: boolean): Light {
  const { left, right, top, bottom } = board.getBoundingClientRect();
  const away = Math.hypot(Math.max(left - clientX, 0, clientX - right), Math.max(top - clientY, 0, clientY - bottom));
  const x = clientX - left;
  if (touch) return { strength: away < TOUCH_REACH ? 1 : 0, x };
  return { strength: 1 - away / MOUSE_REACH, x };
}

/**
 * Lights a shelf board where the pointer is near it: under a mouse, or a finger that taps or holds. The light
 * is a window that slides along the board while the picture inside slides back, so only transforms and
 * opacity change, written straight to the elements with no render per move.
 */
export function useShelfLight(boardRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const board = boardRef.current!;
    const light = board.firstElementChild as HTMLElement;
    const picture = light.firstElementChild as HTMLElement;
    let timer = 0;
    /** Where the mouse is, for when the page scrolls under it. */
    let mouse: PointerEvent | null = null;

    const goDark = () => {
      delete board.dataset.lit;
      light.style.opacity = '';
    };

    const shine = (e: PointerEvent) => {
      window.clearTimeout(timer);
      mouse = e.pointerType === 'mouse' ? e : null;
      const { strength, x } = lightAt(board, e.clientX, e.clientY, e.pointerType !== 'mouse');
      if (strength <= 0) return goDark();
      const appears = board.dataset.lit === undefined && getComputedStyle(light).opacity === '0';
      light.style.transform = `translateX(${x}px)`;
      picture.style.transform = `translateX(${-x}px)`;
      // A dark light is put in place first, so it comes up where the pointer is instead of sliding there.
      if (appears) light.getBoundingClientRect();
      board.dataset.lit = '';
      light.style.opacity = strength.toFixed(2);
    };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') shine(e);
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') timer = window.setTimeout(goDark, LINGER_MS);
    };

    const onLeave = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      mouse = null;
      goDark();
    };

    const listeners = new AbortController();
    const options = { signal: listeners.signal, passive: true };
    window.addEventListener('pointermove', shine, options);
    window.addEventListener('pointerdown', onDown, options);
    window.addEventListener('pointerup', onUp, options);
    // The finger turned out to be scrolling the page.
    window.addEventListener('pointercancel', goDark, options);
    window.addEventListener('scroll', () => mouse && shine(mouse), options);
    document.documentElement.addEventListener('pointerleave', onLeave, options);
    return () => {
      listeners.abort();
      window.clearTimeout(timer);
    };
  }, [boardRef]);
}
