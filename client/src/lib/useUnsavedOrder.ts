import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

/**
 * The order you just made, to show until the server has it (or has refused it). `save` must stay
 * pending until the list has been fetched again, so nothing jumps back in between.
 */
export function useUnsavedOrder(save: Pick<UseMutationResult<void, Error, string[]>, 'mutate'>) {
  const [unsaved, setUnsaved] = useState<string[] | null>(null);

  const saveOrder = (ids: string[]) => {
    setUnsaved(ids);
    save.mutate(ids, { onSettled: () => setUnsaved((current) => (current === ids ? null : current)) });
  };

  return { unsaved, saveOrder, discard: () => setUnsaved(null) };
}
