import {
  cloneElement,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactElement,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn, initials, avatarColor } from '../lib/utils';
import type { PublicUser, Role } from '../lib/types';

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cn('h-4 w-4 animate-spin', className)} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Button({
  variant = 'primary',
  loading,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'outline' | 'ghost' | 'danger';
  loading?: boolean;
}) {
  const variantClass = {
    primary: 'btn-primary',
    outline: 'btn-outline',
    ghost: 'btn-ghost',
    danger: 'btn-danger',
  }[variant];

  return (
    <button className={cn(variantClass, className)} disabled={props.disabled || loading} {...props}>
      {loading ? <Spinner /> : null}
      {children}
    </button>
  );
}

export function Avatar({
  user,
  size = 32,
  className,
}: {
  user: Pick<PublicUser, 'id' | 'name' | 'avatarUrl'>;
  size?: number;
  className?: string;
}) {
  const color = avatarColor(user.id || user.name);
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/10 text-[11px] font-semibold',
        className,
      )}
      style={{
        width: size,
        height: size,
        backgroundColor: `${color}22`,
        color,
        fontSize: Math.max(10, Math.round(size * 0.36)),
      }}
      title={user.name}
    >
      {user.avatarUrl ? (
        <img src={user.avatarUrl} alt={user.name} className="h-full w-full object-cover" />
      ) : (
        initials(user.name)
      )}
    </span>
  );
}

export function AvatarGroup({ users, limit = 3 }: { users: PublicUser[]; limit?: number }) {
  const visible = users.slice(0, limit);
  const rest = users.length - visible.length;
  return (
    <div className="flex items-center gap-1.5">
      {visible.map((user) => (
        <Avatar key={user.id} user={user} size={26} />
      ))}
      {rest > 0 ? (
        <span className="ml-1 rounded-full border border-white/10 bg-ink-800 px-1.5 py-0.5 text-[10px] text-ink-300">
          +{rest}
        </span>
      ) : null}
    </div>
  );
}

const ROLE_STYLES: Record<Role, string> = {
  OWNER: 'border-accent-500/30 bg-accent-500/10 text-accent-300',
  EDITOR: 'border-sky-400/30 bg-sky-400/10 text-sky-300',
  VIEWER: 'border-white/10 bg-white/5 text-ink-300',
};

export function RoleBadge({ role }: { role: Role }) {
  const label = { OWNER: 'Owner', EDITOR: 'Editor', VIEWER: 'Viewer' }[role];
  return (
    <span className={cn('rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide', ROLE_STYLES[role])}>
      {label}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  useEffect(() => {
    if (!open) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-ink-950/80 backdrop-blur-sm" onClick={onClose} />
      <div
        className={cn(
          'panel relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-b-none sm:rounded-2xl animate-fade-in',
          width,
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/5 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-white">{title}</h2>
            {description ? <p className="mt-0.5 text-sm text-ink-300">{description}</p> : null}
          </div>
          <button className="icon-btn -mr-2 -mt-1" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer ? <div className="flex items-center justify-end gap-2 border-t border-white/5 px-6 py-4">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
  separator?: boolean;
}

export function Menu({
  trigger,
  items,
  align = 'right',
  header,
  width = 'w-56',
}: {
  trigger: ReactElement;
  items: MenuItem[];
  align?: 'left' | 'right';
  header?: ReactNode;
  width?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      {cloneElement(trigger, {
        onClick: (event: MouseEvent) => {
          event?.stopPropagation();
          setOpen((value) => !value);
        },
      })}
      {open ? (
        <div
          className={cn(
            'absolute z-50 mt-2 overflow-hidden rounded-xl border border-white/10 bg-ink-850 p-1.5 shadow-2xl animate-fade-in',
            width,
            align === 'right' ? 'right-0' : 'left-0',
          )}
          onClick={(event) => event.stopPropagation()}
        >
          {header ? <div className="border-b border-white/5 px-3 py-2.5">{header}</div> : null}
          {items.map((item, index) =>
            item.separator ? (
              <div key={`sep-${index}`} className="my-1 h-px bg-white/5" />
            ) : (
              <button
                key={item.label}
                className={cn('menu-item', item.danger && 'text-rose-300 hover:text-rose-200', item.disabled && 'opacity-40')}
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  item.onClick?.();
                }}
              >
                {item.icon}
                {item.label}
              </button>
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.01] px-6 py-14 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/5 text-ink-300">{icon}</div>
      <h3 className="text-base font-semibold text-white">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-ink-300">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
      {error ? <p className="mt-1.5 text-xs text-rose-300">{error}</p> : hint ? <p className="mt-1.5 text-xs text-ink-400">{hint}</p> : null}
    </div>
  );
}
