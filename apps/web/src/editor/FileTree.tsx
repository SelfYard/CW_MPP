import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  File,
  FileCode2,
  FileImage,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  MoreHorizontal,
  PenLine,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { FileNode } from '../lib/types';
import { cn, fileExtension } from '../lib/utils';
import { Menu } from '../components/ui';

export type FileAction =
  | 'new-file'
  | 'new-folder'
  | 'upload'
  | 'rename'
  | 'delete'
  | 'download';

function iconFor(file: FileNode, expanded: boolean) {
  if (file.type === 'FOLDER') {
    return expanded ? <FolderOpen size={15} className="text-sky-300/80" /> : <Folder size={15} className="text-sky-300/80" />;
  }
  const extension = fileExtension(file.name);
  if (extension === 'bib') {
    return <FileCode2 size={15} className="text-violet-300/80" />;
  }
  if (['tex', 'cls', 'sty', 'ltx'].includes(extension)) {
    return <FileText size={15} className="text-accent-300/90" />;
  }
  if (['png', 'jpg', 'jpeg', 'gif', 'svg', 'pdf'].includes(extension)) {
    return <FileImage size={15} className="text-amber-300/80" />;
  }
  return <File size={15} className="text-ink-400" />;
}

export function FileTree({
  nodes,
  activeFileId,
  onSelect,
  onAction,
  canEdit,
  query,
  onQueryChange,
}: {
  nodes: FileNode[];
  activeFileId: string | null;
  onSelect: (file: FileNode) => void;
  onAction: (action: FileAction, file?: FileNode) => void;
  canEdit: boolean;
  query: string;
  onQueryChange: (value: string) => void;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  useEffect(() => {
    const folders = new Set<string>();
    const walk = (items: FileNode[]) => {
      for (const item of items) {
        if (item.type === 'FOLDER') {
          folders.add(item.id);
          walk(item.children);
        }
      }
    };
    walk(nodes);
    setExpanded((current) => (current.size === 0 ? folders : new Set([...current, ...folders])));
  }, [nodes]);

  const toggle = (id: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const renderRow = (file: FileNode, depth: number) => {
    const isFolder = file.type === 'FOLDER';
    const isExpanded = expanded.has(file.id);
    const isActive = file.id === activeFileId;

    return (
      <div key={file.id}>
        <div
          className={cn(
            'group flex items-center gap-1.5 rounded-lg pr-1 text-[13px] transition',
            isActive ? 'bg-accent-500/10 text-white' : 'text-ink-200 hover:bg-white/[0.04]',
          )}
          style={{ paddingLeft: 6 + depth * 12 }}
        >
          <button
            className="flex min-w-0 flex-1 items-center gap-1.5 py-1.5 text-left"
            onClick={() => {
              if (isFolder) {
                toggle(file.id);
              } else {
                onSelect(file);
              }
            }}
          >
            {isFolder ? (
              <span className="text-ink-500">{isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}</span>
            ) : (
              <span className="w-[13px]" />
            )}
            {iconFor(file, isExpanded)}
            <span className="truncate">{file.name}</span>
          </button>

          <div className="opacity-0 transition group-hover:opacity-100">
            <Menu
              width="w-52"
              trigger={
                <button className="rounded p-1 text-ink-400 hover:bg-white/10 hover:text-white" aria-label="File actions">
                  <MoreHorizontal size={14} />
                </button>
              }
              items={[
                ...(isFolder && canEdit
                  ? [
                      { label: 'New file here', icon: <FilePlus2 size={15} />, onClick: () => onAction('new-file', file) },
                      { label: 'New folder here', icon: <FolderPlus size={15} />, onClick: () => onAction('new-folder', file) },
                      { label: '', separator: true },
                    ]
                  : []),
                ...(!isFolder
                  ? [{ label: 'Download', icon: <Download size={15} />, onClick: () => onAction('download', file) }]
                  : []),
                ...(canEdit
                  ? [
                      { label: 'Rename', icon: <PenLine size={15} />, onClick: () => onAction('rename', file) },
                      { label: 'Delete', icon: <Trash2 size={15} />, danger: true, onClick: () => onAction('delete', file) },
                    ]
                  : []),
              ]}
            />
          </div>
        </div>

        {isFolder && isExpanded ? <div>{file.children.map((child) => renderRow(child, depth + 1))}</div> : null}
      </div>
    );
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-3 pb-2 pt-3">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-500">Explorer</span>
        {canEdit ? (
          <div className="flex items-center">
            <button className="icon-btn h-7 w-7" title="New file" onClick={() => onAction('new-file')}>
              <FilePlus2 size={15} />
            </button>
            <button className="icon-btn h-7 w-7" title="New folder" onClick={() => onAction('new-folder')}>
              <FolderPlus size={15} />
            </button>
            <button className="icon-btn h-7 w-7" title="Upload file" onClick={() => onAction('upload')}>
              <Upload size={15} />
            </button>
          </div>
        ) : null}
      </div>

      <div className="px-2.5 pb-2">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-500" />
          <input
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Find file"
            className="h-8 w-full rounded-lg border border-white/5 bg-white/[0.03] pl-7 pr-2 text-xs text-ink-200 placeholder:text-ink-500 outline-none focus:border-accent-500/40"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-1.5 pb-4">
        {nodes.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-ink-500">No files match the search.</p>
        ) : (
          nodes.map((node) => renderRow(node, 0))
        )}
      </div>
    </div>
  );
}
