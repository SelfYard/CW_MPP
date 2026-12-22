import { cn } from '../lib/utils';

export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <span className="relative flex h-8 w-8 items-center justify-center rounded-xl border border-accent-500/30 bg-accent-500/10">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="#34d399" strokeWidth="2" strokeLinecap="round">
          <path d="M12 5v4M12 15v4M5 12h4M15 12h4" />
          <circle cx="12" cy="12" r="2.4" fill="#34d399" stroke="none" />
        </svg>
      </span>
      {compact ? null : (
        <span className="text-[15px] font-semibold tracking-tight text-white">
          LaTeX <span className="text-accent-400">Studio</span>
        </span>
      )}
    </span>
  );
}
