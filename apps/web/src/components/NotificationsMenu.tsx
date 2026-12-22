import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, Inbox } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { getSocket } from '../lib/socket';
import { cn, timeAgo } from '../lib/utils';
import type { NotificationItem } from '../lib/types';
import { Avatar, EmptyState, Spinner } from './ui';

export function NotificationsMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const { data, isLoading } = useQuery({
    queryKey: ['notifications', 'preview'],
    queryFn: () => api.notifications.list({ limit: 10 }),
    refetchInterval: open ? 30_000 : false,
  });

  useEffect(() => {
    const socket = getSocket();
    const onNotification = (notification: NotificationItem) => {
      queryClient.setQueryData<typeof data>(['notifications', 'preview'], (current) =>
        current
          ? {
              ...current,
              items: [notification, ...current.items].slice(0, 10),
              unreadCount: current.unreadCount + 1,
              total: current.total + 1,
            }
          : current,
      );
    };
    socket.on('notification', onNotification);
    return () => {
      socket.off('notification', onNotification);
    };
  }, [queryClient]);

  const unread = data?.unreadCount ?? 0;

  const openNotification = async (notification: NotificationItem) => {
    setOpen(false);
    if (!notification.readAt) {
      await api.notifications.markRead(notification.id).catch(() => undefined);
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    }
    if (notification.link) {
      if (notification.link.startsWith('http')) {
        window.open(notification.link, '_blank');
      } else {
        navigate(notification.link);
      }
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        className={cn('icon-btn relative', open && 'bg-white/5 text-white')}
        onClick={() => setOpen((value) => !value)}
        aria-label="Notifications"
      >
        <Bell size={18} />
        {unread > 0 ? (
          <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-500 px-1 text-[10px] font-semibold text-ink-950">
            {unread > 9 ? '9+' : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-[340px] overflow-hidden rounded-xl border border-white/10 bg-ink-850 shadow-2xl animate-fade-in sm:w-[380px]">
            <div className="flex items-center justify-between border-b border-white/5 px-4 py-3">
              <span className="text-sm font-semibold text-white">Notifications</span>
              {unread > 0 ? (
                <button
                  className="flex items-center gap-1 text-xs text-ink-300 transition hover:text-accent-300"
                  onClick={async () => {
                    await api.notifications.markAllRead();
                    queryClient.invalidateQueries({ queryKey: ['notifications'] });
                  }}
                >
                  <CheckCheck size={14} /> Mark all read
                </button>
              ) : null}
            </div>

            <div className="max-h-[60vh] overflow-y-auto">
              {isLoading ? (
                <div className="flex justify-center py-8 text-ink-300">
                  <Spinner />
                </div>
              ) : data && data.items.length > 0 ? (
                data.items.map((notification) => (
                  <button
                    key={notification.id}
                    onClick={() => openNotification(notification)}
                    className={cn(
                      'flex w-full items-start gap-3 border-b border-white/5 px-4 py-3 text-left transition hover:bg-white/[0.03]',
                      !notification.readAt && 'bg-accent-500/[0.04]',
                    )}
                  >
                    {notification.actor ? (
                      <Avatar user={notification.actor} size={30} />
                    ) : (
                      <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-white/5 text-accent-300">
                        <Bell size={14} />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm leading-snug text-ink-100">{notification.title}</span>
                      {notification.body ? (
                        <span className="mt-0.5 block truncate text-xs text-ink-400">{notification.body}</span>
                      ) : null}
                      <span className="mt-1 block text-[11px] text-ink-500">{timeAgo(notification.createdAt)}</span>
                    </span>
                    {!notification.readAt ? <span className="mt-1.5 h-2 w-2 rounded-full bg-accent-400" /> : null}
                  </button>
                ))
              ) : (
                <div className="px-4 py-6">
                  <EmptyState icon={<Inbox size={20} />} title="All caught up" description="You have no notifications yet." />
                </div>
              )}
            </div>
        </div>
      ) : null}
    </div>
  );
}
