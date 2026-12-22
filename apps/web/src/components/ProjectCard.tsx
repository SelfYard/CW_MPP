import { Download, Files, MoreHorizontal, Star, Trash2, Copy, FolderOpen } from 'lucide-react';
import { cn, timeAgo } from '../lib/utils';
import type { ProjectSummary } from '../lib/types';
import { AvatarGroup, Menu, RoleBadge } from './ui';

export function ProjectCard({
  project,
  onOpen,
  onFavorite,
  onDuplicate,
  onDelete,
  onExport,
}: {
  project: ProjectSummary;
  onOpen: () => void;
  onFavorite: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onExport: () => void;
}) {
  return (
    <div
      className="group panel relative cursor-pointer overflow-hidden transition hover:-translate-y-0.5 hover:border-white/15"
      onClick={onOpen}
    >
      <div
        className="relative h-24 overflow-hidden"
        style={{ background: `linear-gradient(135deg, ${project.color}38 0%, ${project.color}0d 45%, transparent 75%), #0e1420` }}
      >
        <div className="absolute inset-0 bg-grid opacity-40" />
        <div
          className="absolute -right-6 -top-10 h-32 w-32 rounded-full blur-2xl"
          style={{ backgroundColor: `${project.color}30` }}
        />
        <div className="absolute left-4 top-4 flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-ink-950/70 text-[13px] font-semibold text-white backdrop-blur">
          TeX
        </div>
        <button
          className={cn(
            'absolute right-3 top-3 rounded-lg p-1.5 transition',
            project.favorite ? 'text-amber-300' : 'text-ink-400 opacity-0 hover:text-amber-300 group-hover:opacity-100',
          )}
          onClick={(event) => {
            event.stopPropagation();
            onFavorite();
          }}
          aria-label="Toggle favorite"
        >
          <Star size={16} fill={project.favorite ? 'currentColor' : 'none'} />
        </button>
        <div className="absolute bottom-2.5 left-4 flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-white/40">
          <Files size={11} /> {project.filesCount} files
        </div>
      </div>

      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-white">{project.name}</h3>
            <p className="mt-1 line-clamp-2 min-h-[32px] text-xs leading-relaxed text-ink-400">
              {project.description || 'No description'}
            </p>
          </div>
          <div onClick={(event) => event.stopPropagation()}>
            <Menu
              width="w-48"
              trigger={
                <button className="icon-btn h-8 w-8" aria-label="Project actions">
                  <MoreHorizontal size={16} />
                </button>
              }
              items={[
                { label: 'Open project', icon: <FolderOpen size={15} />, onClick: onOpen },
                { label: 'Duplicate', icon: <Copy size={15} />, onClick: onDuplicate },
                { label: 'Download .zip', icon: <Download size={15} />, onClick: onExport },
                { label: '', separator: true },
                { label: 'Delete', icon: <Trash2 size={15} />, danger: true, onClick: onDelete },
              ]}
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {project.tags.slice(0, 2).map((tag) => (
            <span key={tag} className="chip">
              #{tag}
            </span>
          ))}
          <RoleBadge role={project.role} />
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-white/5 pt-3">
          <AvatarGroup users={project.members.map((member) => member.user)} />
          <span className="text-[11px] text-ink-500">{timeAgo(project.updatedAt)}</span>
        </div>
      </div>
    </div>
  );
}
