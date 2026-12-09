import { useEffect, useState } from 'react';

/**
 * Whether any part of `element` is on screen. Pass the element from a callback ref
 * (`ref={setElement}`) so the hook starts watching as soon as it mounts.
 */
export function useInView(element: Element | null): boolean {
  const [inView, setInView] = useState(false);

  useEffect(() => {
    if (!element || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      const entry = entries.at(-1);
      if (entry) setInView(entry.isIntersecting);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      setInView(false);
    };
  }, [element]);

  return inView;
}
