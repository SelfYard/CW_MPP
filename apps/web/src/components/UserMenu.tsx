import { LogOut, Settings, LayoutGrid, NotebookPen } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../store/auth';
import { Avatar, Menu } from './ui';

export function UserMenu({ onOpenSettings }: { onOpenSettings: () => void }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  if (!user) {
    return null;
  }

  return (
    <Menu
      width="w-64"
      header={
        <div className="flex items-center gap-3">
          <Avatar user={user} size={36} />
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-white">{user.name}</div>
            <div className="truncate text-xs text-ink-400">@{user.username}</div>
          </div>
        </div>
      }
      items={[
        { label: 'Dashboard', icon: <LayoutGrid size={16} />, onClick: () => navigate('/dashboard') },
        { label: 'Account settings', icon: <Settings size={16} />, onClick: onOpenSettings },
        { label: 'Documentation', icon: <NotebookPen size={16} />, onClick: () => window.open('/api/docs', '_blank') },
        { label: '', separator: true },
        {
          label: 'Sign out',
          icon: <LogOut size={16} />,
          danger: true,
          onClick: async () => {
            await logout();
            navigate('/login');
          },
        },
      ]}
      trigger={
        <button className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] py-1 pl-1 pr-3 transition hover:border-white/20">
          <Avatar user={user} size={28} />
          <span className="hidden max-w-[120px] truncate text-sm text-ink-200 sm:block">{user.name}</span>
        </button>
      }
    />
  );
}
