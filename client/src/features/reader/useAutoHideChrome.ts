import { useCallback, useEffect, useRef, useState } from 'react';

/** How long the toolbar stays up after you tap the page. */
const HIDE_DELAY_MS = 3000;
/** Scrolling less than this (a tap that nudges the page) doesn't hide it. */
const SCROLL_HIDE_PX = 24;

/**
 * Show/hide state for the reader's toolbar and floating pager. They show when you tap the page,
 * then hide after a few seconds or as soon as you scroll. While `pinned` (the chapter panel is
 * open) they stay up.
 */
export function useAutoHideChrome(pinned: boolean) {
  const [visible, setVisible] = useState(true);
  const hideTimer = useRef<number | undefined>(undefined);
  // Where the page was when the toolbar last appeared; scrolling away from it hides the toolbar.
  const shownAt = useRef(0);
  const pinnedRef = useRef(pinned);
  pinnedRef.current = pinned;

  const pauseHide = useCallback(() => {
    window.clearTimeout(hideTimer.current);
  }, []);

  const resumeHide = useCallback(() => {
    if (pinnedRef.current) return;
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setVisible(false), HIDE_DELAY_MS);
  }, []);

  const show = useCallback(() => {
    shownAt.current = window.scrollY;
    setVisible(true);
    resumeHide();
  }, [resumeHide]);

  useEffect(() => {
    if (pinned) {
      setVisible(true);
      pauseHide();
      return;
    }
    shownAt.current = window.scrollY;
    resumeHide();
    return pauseHide;
  }, [pinned, pauseHide, resumeHide]);

  useEffect(() => {
    const onScroll = () => {
      if (pinnedRef.current || Math.abs(window.scrollY - shownAt.current) < SCROLL_HIDE_PX) return;
      pauseHide();
      setVisible(false);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [pauseHide]);

  return { visible, show, pauseHide, resumeHide };
}
