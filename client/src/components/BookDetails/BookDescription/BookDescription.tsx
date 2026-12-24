import { useId, useLayoutEffect, useRef, useState } from 'react';
import styles from './BookDescription.module.scss';

export interface BookDescriptionProps {
  text: string;
}

/** While cut, a blank line could be the last one showing, leaving a "…" on its own. */
const withoutBlankLines = (text: string) => text.replace(/\n\s*\n/g, '\n');

/** The book's blurb. A long one is cut to a few lines with "Show more", so it never pushes the chapters far down. */
export function BookDescription({ text }: BookDescriptionProps) {
  const textId = useId();
  const textRef = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [tooLong, setTooLong] = useState(false);

  // Whether it fits depends on the width, so measure again when the window changes. While open
  // there is nothing cut off to measure, and the button has to stay.
  useLayoutEffect(() => {
    if (open) return;
    const measure = () => {
      const el = textRef.current;
      if (el) setTooLong(el.scrollHeight > el.clientHeight + 1);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [open, text]);

  return (
    <div>
      <p ref={textRef} id={textId} className={open ? styles.text : `${styles.text} ${styles.cut}`}>
        {open ? text : withoutBlankLines(text)}
      </p>
      {tooLong && (
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={open}
          aria-controls={textId}
          onClick={() => setOpen(!open)}
        >
          {open ? 'Show less' : 'Show more'}
        </button>
      )}
    </div>
  );
}
