import { ButtonLink } from '../Button/Button.tsx';
import { EmptyState } from '../EmptyState/EmptyState.tsx';
import { Spines } from '../Spines/Spines.tsx';

/** Any URL the router doesn't know. */
export function NotFoundPage() {
  return (
    <EmptyState
      art={<Spines missing />}
      title="Page not found"
      headingLevel={1}
      message="That page doesn’t exist."
      action={<ButtonLink to="/">Back to shelf</ButtonLink>}
    />
  );
}
