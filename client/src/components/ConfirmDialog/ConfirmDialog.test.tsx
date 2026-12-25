import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog, type ConfirmDialogProps } from './ConfirmDialog.tsx';

function show(props: Partial<ConfirmDialogProps> = {}) {
  const onConfirm = vi.fn();
  const onClose = vi.fn();
  render(
    <ConfirmDialog
      title="Delete “Dune”?"
      message="Its reading progress will be lost too."
      confirmLabel="Delete book"
      pendingLabel="Deleting…"
      onConfirm={onConfirm}
      onClose={onClose}
      {...props}
    />,
  );
  return { onConfirm, onClose };
}

describe('ConfirmDialog', () => {
  it('says what will happen, and only acts on the named button', async () => {
    const { onConfirm, onClose } = show();
    expect(screen.getByRole('dialog', { name: 'Delete “Dune”?' })).toHaveTextContent('Its reading progress will be lost too.');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Delete book' }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it('starts on Cancel, so a stray Enter does no harm', async () => {
    const { onConfirm } = show();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('cannot be confirmed twice, and shows why it failed', () => {
    show({ pending: true, error: 'Couldn’t delete it.' });
    expect(screen.getByRole('button', { name: 'Deleting…' })).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t delete it.');
  });
});
