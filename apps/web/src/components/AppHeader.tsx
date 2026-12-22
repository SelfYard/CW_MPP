import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../store/auth';
import { Logo } from './Logo';
import { NotificationsMenu } from './NotificationsMenu';
import { UserMenu } from './UserMenu';

export function AppHeader({
  center,
  right,
  onOpenSettings,
  bordered = true,
}: {
  center?: ReactNode;
  right?: ReactNode;
  onOpenSettings: () => void;
  bordered?: boolean;
}) {
  const { user } = useAuth();

  return (
    <header
      className={`sticky top-0 z-40 bg-ink-950/85 backdrop-blur-xl ${bordered ? 'border-b border-white/5' : ''}`}
    >
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-3 px-3 sm:px-5">
        <Link to={user ? '/dashboard' : '/'} className="shrink-0">
          <Logo />
        </Link>
        <div className="min-w-0 flex-1">{center}</div>
        <div className="flex items-center gap-1.5">
          {right}
          <NotificationsMenu />
          <UserMenu onOpenSettings={onOpenSettings} />
        </div>
      </div>
    </header>
  );
}
