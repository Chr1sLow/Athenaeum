import { House, Info, List, Maximize, Minimize } from 'lucide-react';
import type { FocusEvent } from 'react';
import { Link } from 'react-router';
import { useFullscreen } from '../../../lib/useFullscreen.ts';
import styles from './ReaderToolbar.module.scss';

export interface ReaderToolbarProps {
  bookId: string;
  /** False until the book has loaded. */
  canOpenChapters: boolean;
  visible: boolean;
  onOpenChapters(): void;
  onPauseHide(): void;
  onResumeHide(): void;
}

/** The vertical icon rail in the top-right corner: chapters, full screen, book details, home. */
export function ReaderToolbar({ bookId, canOpenChapters, visible, onOpenChapters, onPauseHide, onResumeHide }: ReaderToolbarProps) {
  const { fullscreen, supported, toggleFullscreen } = useFullscreen();
  // Only for the keyboard: after a mouse click the clicked button keeps focus, and shouldn't keep these on screen.
  const holdForKeyboard = (e: FocusEvent) => {
    if (e.target.matches(':focus-visible')) onPauseHide();
  };

  return (
    <nav
      className={`${styles.toolbar} ${visible ? '' : styles.hidden}`}
      aria-label="Reader"
      onMouseEnter={onPauseHide}
      onMouseLeave={onResumeHide}
      onFocus={holdForKeyboard}
      onBlur={onResumeHide}
    >
      <button type="button" className={styles.item} onClick={onOpenChapters} aria-label="Chapters" disabled={!canOpenChapters}>
        <List size={18} />
      </button>
      {supported && (
        <button type="button" className={styles.item} onClick={toggleFullscreen} aria-label={fullscreen ? 'Exit full screen' : 'Full screen'}>
          {fullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
        </button>
      )}
      <Link to={`/book/${bookId}`} className={styles.item} aria-label="Book details" title="Book details">
        <Info size={18} />
      </Link>
      <Link to="/" className={styles.item} aria-label="Home" title="Home">
        <House size={18} />
      </Link>
    </nav>
  );
}
