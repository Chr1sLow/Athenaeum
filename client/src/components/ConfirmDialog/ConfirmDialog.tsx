import { Button } from '../Button/Button.tsx';
import { FormError } from '../FormError/FormError.tsx';
import { Modal } from '../Modal/Modal.tsx';
import styles from './ConfirmDialog.module.scss';

export interface ConfirmDialogProps {
  /** The action as a question: "Delete “Dune”?" */
  title: string;
  /** What is lost, or kept. */
  message: string;
  /** The action again, on its button: "Delete book". */
  confirmLabel: string;
  /** The button's label while it is happening: "Deleting…". */
  pendingLabel: string;
  pending?: boolean;
  /** Why it failed. The dialog stays open, so it can be tried again. */
  error?: string | null;
  onConfirm(): void;
  onClose(): void;
}

/** Asks before something that can't be undone. Focus starts on Cancel. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const { title, message, confirmLabel, pendingLabel, pending = false, error, onConfirm, onClose } = props;

  const footer = (
    <>
      <Button autoFocus onClick={onClose}>
        Cancel
      </Button>
      <Button variant="danger" onClick={onConfirm} disabled={pending}>
        {pending ? pendingLabel : confirmLabel}
      </Button>
    </>
  );

  return (
    <Modal title={title} size="small" onClose={onClose} footer={footer}>
      <FormError message={error} />
      <p className={styles.message}>{message}</p>
    </Modal>
  );
}
