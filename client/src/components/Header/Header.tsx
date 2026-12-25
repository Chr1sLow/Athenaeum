import { Link, NavLink } from 'react-router';
import { useMe } from '../../api/auth.ts';
import { AccountMenu } from '../AccountMenu/AccountMenu.tsx';
import { ColumnMark } from '../ColumnMark/ColumnMark.tsx';
import styles from './Header.module.scss';
import { ShelfSearch } from './ShelfSearch/ShelfSearch.tsx';

export interface HeaderProps {
  /** Show the shelf search box (default). Off on pages it can't search, like /admin. */
  search?: boolean;
}

/** The bar across the top: logo, then search + account menu when signed in, or Login / Sign up. */
export function Header({ search = true }: HeaderProps) {
  const me = useMe();
  const user = me.data;

  return (
    <header className={styles.header}>
      <div className={`wrapper ${styles.inner}`}>
        <Link to="/" className={styles.logo}>
          <ColumnMark height={24} />
          <span className={styles.name}>Athenaeum</span>
        </Link>

        {user && (
          <>
            {search && (
              <div className={styles.search}>
                <ShelfSearch />
              </div>
            )}
            <nav className={styles.actions} aria-label="Account">
              <AccountMenu user={user} />
            </nav>
          </>
        )}

        {!user && me.isSuccess && (
          <nav className={styles.actions} aria-label="Account">
            <NavLink to="/login" className={styles.textLink}>
              Log in
            </NavLink>
            <NavLink to="/signup" className={styles.textLink}>
              Sign up
            </NavLink>
          </nav>
        )}
      </div>
    </header>
  );
}
