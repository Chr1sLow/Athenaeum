import { AuthForm } from '../AuthForm/AuthForm.tsx';
import { AuthModeSwitch } from '../AuthModeSwitch/AuthModeSwitch.tsx';
import { type AuthMode, AUTH_COPY } from '../authCopy.ts';
import styles from './AuthPage.module.scss';

export interface AuthPageProps {
  mode: AuthMode;
}

/** /login and /signup: a title, the form, and a link to the other page, centered on the page. */
export function AuthPage({ mode }: AuthPageProps) {
  const copy = AUTH_COPY[mode];

  return (
    <section className={styles.page}>
      <div className={styles.column}>
        <h1 className={styles.title}>{copy.title}</h1>
        <AuthForm mode={mode} />
        <AuthModeSwitch mode={mode} />
      </div>
    </section>
  );
}
