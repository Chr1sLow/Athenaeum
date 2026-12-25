import { type RefObject, useEffect, useState } from 'react';

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select, textarea, [tabindex="0"]';

/**
 * Keyboard focus for an open dialog: it moves to the first field (or the dialog itself, which needs
 * `tabIndex={-1}`) unless something inside already has it, Tab stays inside, and closing gives it back
 * to whatever opened the dialog.
 */
export function useDialogFocus(ref: RefObject<HTMLElement | null>) {
  // Read while rendering: by the time effects run, an `autoFocus` field has already taken focus.
  const [opener] = useState(() => document.activeElement);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.contains(document.activeElement)) {
      (dialog.querySelector<HTMLElement>('input, select, textarea') ?? dialog).focus();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const stops = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const at = stops.indexOf(document.activeElement as HTMLElement);
      const leaving = e.shiftKey ? at <= 0 : at === -1 || at === stops.length - 1;
      if (!leaving) return;
      e.preventDefault();
      (e.shiftKey ? stops.at(-1) : stops[0])?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [ref, opener]);
}
