import type { CollectionDetail } from '@athenaeum/shared';
import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useDeleteCollection } from '../../../api/collections.ts';
import { Button } from '../../../components/Button/Button.tsx';
import { ConfirmDialog } from '../../../components/ConfirmDialog/ConfirmDialog.tsx';

export interface CollectionActionsProps {
  collection: Pick<CollectionDetail, 'id' | 'name'>;
  onEdit(): void;
}

/** The Edit and Delete buttons beside a collection's title. Delete asks first, then returns to the shelf. */
export function CollectionActions({ collection, onEdit }: CollectionActionsProps) {
  const remove = useDeleteCollection(collection.id);
  const navigate = useNavigate();

  const [confirming, setConfirming] = useState(false);

  const deleteCollection = () => remove.mutate(undefined, { onSuccess: () => navigate('/', { replace: true }) });
  const closeConfirm = () => {
    setConfirming(false);
    remove.reset();
  };

  return (
    <>
      <Button variant="quiet" icon={<Pencil size={16} />} onClick={onEdit}>
        Edit
      </Button>
      <Button variant="quiet" icon={<Trash2 size={16} />} onClick={() => setConfirming(true)}>
        Delete
      </Button>
      {confirming && (
        <ConfirmDialog
          title={`Delete “${collection.name}”?`}
          message="The books stay on your shelf."
          confirmLabel="Delete collection"
          pendingLabel="Deleting…"
          pending={remove.isPending}
          error={remove.error && `Couldn’t delete this collection. ${remove.error.message}`}
          onConfirm={deleteCollection}
          onClose={closeConfirm}
        />
      )}
    </>
  );
}
