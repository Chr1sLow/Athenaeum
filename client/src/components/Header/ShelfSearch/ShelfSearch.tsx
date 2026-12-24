import { useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useFocusShortcut } from '../../../lib/useFocusShortcut.ts';
import { SearchField } from '../../SearchField/SearchField.tsx';

/**
 * The header's search box. It filters the shelf as you type by keeping the text in the shelf's
 * address (?q=), which ShelfPage reads. Typing on any other page opens the shelf: its Collections
 * tab from a collection, its Books tab from anywhere else.
 */
export function ShelfSearch() {
  const inputRef = useRef<HTMLInputElement>(null);
  useFocusShortcut(inputRef, 'k');
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  // While you type, the box shows your own text: the address catches up a moment later, and showing
  // that instead would move the cursor. Once you leave the box, it shows the address's search again.
  const [draft, setDraft] = useState<string | null>(null);

  const isShelf = pathname === '/' || pathname === '/shelf';
  const query = isShelf ? (new URLSearchParams(search).get('q') ?? '') : '';

  function updateSearch(text: string) {
    setDraft(text);
    if (!isShelf && !text.trim()) return;
    const params = new URLSearchParams(isShelf ? search : '');
    if (pathname.startsWith('/collections')) params.set('tab', 'collections');
    if (text) params.set('q', text);
    else params.delete('q');
    // One history entry per search, not one per letter.
    navigate({ pathname: isShelf ? pathname : '/', search: params.toString() }, { replace: isShelf });
  }

  return (
    <SearchField
      ref={inputRef}
      label="Search your shelf"
      placeholder="Search"
      size="large"
      shortcutHint="Ctrl K"
      value={draft ?? query}
      onChange={updateSearch}
      onBlur={() => setDraft(null)}
    />
  );
}
