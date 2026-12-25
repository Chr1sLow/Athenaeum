import type { BookSummary } from '@athenaeum/shared';
import { Ellipsis, Trash2, Pin, PinOff } from 'lucide-react';
import { useState } from 'react';
import { useDeleteBook, usePinBook } from '../../../api/books.ts';
import { ConfirmDialog } from '../../../components/ConfirmDialog/ConfirmDialog.tsx';
import { type MenuItem, Menu } from '../../../components/Menu/Menu.tsx';

export interface BookCardMenuProps {
  book: Pick<BookSummary, 'id' | 'title' | 'pinned'>;
}

/** The "…" on a shelf card's cover: Pin/Unpin (pinned books come first on the shelf), and Delete, which asks first. */
export function BookCardMenu({ book }: BookCardMenuProps) {
  const remove = useDeleteBook(book.id);
  const pin = usePinBook(book.id);

  const [confirming, setConfirming] = useState(false);

  const closeConfirm = () => {
    setConfirming(false);
    remove.reset();
  };

  const handlePin = () => {
    pin.mutate({ pinned: !book.pinned });
  };

  const items: MenuItem[] = [
    {
      label: book.pinned ? 'Unpin' : 'Pin',
      icon: book.pinned ? <PinOff size={16} /> : <Pin size={16} />,
      onSelect: handlePin,
    },
    {
      label: 'Delete',
      icon: <Trash2 size={16} />,
      danger: true,
      onSelect: () => setConfirming(true),
    },
  ];

  return (
    <>
      <Menu label={`Options for ${book.title}`} icon={<Ellipsis size={18} />} look="overlay" items={items} />
      {confirming && (
        <ConfirmDialog
          title={`Delete “${book.title}”?`}
          message="The book, its file and your reading progress will be gone for good."
          confirmLabel="Delete book"
          pendingLabel="Deleting…"
          pending={remove.isPending}
          error={remove.error && `Couldn’t delete this book. ${remove.error.message}`}
          onConfirm={() => remove.mutate(undefined)}
          onClose={closeConfirm}
        />
      )}
    </>
  );
}
