import { Plus } from 'lucide-react';
import { Button } from '../Button/Button.tsx';
import { useUploads } from '../UploadProvider/UploadProvider.tsx';

export interface UploadButtonProps {
  /** `quiet` (default) beside the shelf tabs; `primary` when it is the only thing to do, as on an empty shelf. */
  variant?: 'quiet' | 'primary';
}

/** "Add book": opens the file picker to add books to the shelf. Must sit inside `<UploadProvider>`. */
export function UploadButton({ variant = 'quiet' }: UploadButtonProps) {
  const { pickFiles } = useUploads();
  const iconSize = variant === 'quiet' ? 16 : 18;

  return (
    <Button variant={variant} icon={<Plus size={iconSize} />} onClick={pickFiles}>
      Add book
    </Button>
  );
}
