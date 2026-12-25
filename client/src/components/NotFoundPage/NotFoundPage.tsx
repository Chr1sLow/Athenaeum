import { useDocumentTitle } from '../../lib/useDocumentTitle.ts';
import { ButtonLink } from '../Button/Button.tsx';
import { EmptyState } from '../EmptyState/EmptyState.tsx';
import { ColumnMark } from '../ColumnMark/ColumnMark.tsx';

/** Any URL the router doesn't know. */
export function NotFoundPage() {
  useDocumentTitle('Page not found');

  return (
    <EmptyState
      art={<ColumnMark height={96} />}
      title="Page not found"
      headingLevel={1}
      message="That page doesn’t exist."
      action={<ButtonLink to="/">Back to shelf</ButtonLink>}
    />
  );
}
