import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BookMarked,
  Check,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Github,
  History,
  Link2,
  Loader2,
  Lock,
  Search,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, Field, Modal, Spinner, Avatar, RoleBadge } from '../components/ui';
import { api, ApiError } from '../lib/api';
import type { FileNode, ProjectDetail, Role, CrossrefWork, Version } from '../lib/types';
import { cn, debounce, formatDate, formatBytes, slugify, timeAgo } from '../lib/utils';

function flatten(nodes: FileNode[], prefix = ''): Array<{ node: FileNode; path: string }> {
  const result: Array<{ node: FileNode; path: string }> = [];
  for (const node of nodes) {
    const path = prefix ? `${prefix}/${node.name}` : node.name;
    result.push({ node, path });
    if (node.children.length > 0) {
      result.push(...flatten(node.children, path));
    }
  }
  return result;
}

export function ShareModal({
  open,
  onClose,
  project,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  project: ProjectDetail;
  onChanged: () => void;
}) {
  const [identifier, setIdentifier] = useState('');
  const [role, setRole] = useState<'EDITOR' | 'VIEWER'>('EDITOR');
  const [inviting, setInviting] = useState(false);
  const [linkRole, setLinkRole] = useState<Role>(project.share.role);
  const [busy, setBusy] = useState(false);
  const canManage = project.permissions.canManage;

  const [debouncedIdentifier, setDebouncedIdentifier] = useState('');
  const updateIdentifier = useMemo(
    () => debounce((value: string) => setDebouncedIdentifier(value), 300),
    [],
  );

  useEffect(() => {
    updateIdentifier(identifier);
  }, [identifier, updateIdentifier]);

  const suggestions = useQuery({
    queryKey: ['user-search', debouncedIdentifier],
    queryFn: () => api.users.search(debouncedIdentifier),
    enabled: open && canManage && debouncedIdentifier.trim().length >= 2,
  });

  const invite = async (value?: string) => {
    const target = (value ?? identifier).trim();
    if (!target) {
      return;
    }
    setInviting(true);
    try {
      await api.projects.addMember(project.id, { identifier: target, role });
      toast.success('Invitation sent');
      setIdentifier('');
      setDebouncedIdentifier('');
      onChanged();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : 'Unable to invite the user');
    } finally {
      setInviting(false);
    }
  };

  const createLink = async () => {
    setBusy(true);
    try {
      const result = await api.projects.shareLink(project.id, linkRole);
      await navigator.clipboard.writeText(`${window.location.origin}/share/${result.token}`).catch(() => undefined);
      toast.success('Share link created and copied');
      onChanged();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Share project"
      description="Invite collaborators or publish a read-only link."
      width="max-w-2xl"
    >
      <div className="space-y-6">
        <div>
          <div className="mb-3 flex items-center gap-2 text-sm font-medium text-white">
            <Users size={16} /> Collaborators
          </div>
          <div className="divide-y divide-white/5 rounded-xl border border-white/5 bg-white/[0.01]">
            {project.members.map((member) => (
              <div key={member.id} className="flex items-center gap-3 px-3 py-2.5">
                <Avatar user={member.user} size={30} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm text-ink-100">{member.user.name}</div>
                  <div className="truncate text-xs text-ink-500">@{member.user.username}</div>
                </div>
                {canManage && member.role !== 'OWNER' ? (
                  <select
                    className="h-8 rounded-lg border border-white/10 bg-ink-900 px-2 text-xs text-ink-200"
                    value={member.role}
                    onChange={async (event) => {
                      try {
                        await api.projects.updateMemberRole(project.id, member.id, event.target.value);
                        toast.success('Role updated');
                        onChanged();
                      } catch (error) {
                        toast.error((error as Error).message);
                      }
                    }}
                  >
                    <option value="EDITOR">Editor</option>
                    <option value="VIEWER">Viewer</option>
                  </select>
                ) : (
                  <RoleBadge role={member.role} />
                )}
                {canManage && member.role !== 'OWNER' ? (
                  <button
                    className="icon-btn h-8 w-8 text-ink-400 hover:text-rose-300"
                    onClick={async () => {
                      try {
                        await api.projects.removeMember(project.id, member.id);
                        toast.success('Member removed');
                        onChanged();
                      } catch (error) {
                        toast.error((error as Error).message);
                      }
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </div>

        {canManage ? (
          <div className="rounded-xl border border-white/5 bg-white/[0.01] p-3">
            <div className="mb-2 flex items-center gap-2 text-sm font-medium text-white">
              <UserPlus size={16} /> Invite by username or email
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <input
                  className="field h-9"
                  placeholder="alice or alice@example.com"
                  value={identifier}
                  onChange={(event) => setIdentifier(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      invite();
                    }
                  }}
                />
                {suggestions.data && suggestions.data.length > 0 && identifier.length >= 2 ? (
                  <div className="absolute left-0 right-0 top-10 z-20 overflow-hidden rounded-lg border border-white/10 bg-ink-850 shadow-xl">
                    {suggestions.data.map((user) => (
                      <button
                        key={user.id}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-ink-200 hover:bg-white/5"
                        onClick={() => {
                          setIdentifier(user.username);
                          setDebouncedIdentifier('');
                          invite(user.username);
                        }}
                      >
                        <Avatar user={user} size={22} />
                        <span className="truncate">{user.name}</span>
                        <span className="truncate text-xs text-ink-500">@{user.username}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              <select
                className="h-9 rounded-xl border border-white/10 bg-ink-900 px-2 text-xs text-ink-200"
                value={role}
                onChange={(event) => setRole(event.target.value as 'EDITOR' | 'VIEWER')}
              >
                <option value="EDITOR">Editor</option>
                <option value="VIEWER">Viewer</option>
              </select>
              <Button className="h-9" loading={inviting} onClick={() => invite()}>
                Invite
              </Button>
            </div>
          </div>
        ) : null}

        <div className="rounded-xl border border-white/5 bg-white/[0.01] p-3">
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-white">
            <Link2 size={16} /> Share link
          </div>
          {project.share.token ? (
            <div className="space-y-2">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  className="field h-9 font-mono text-xs"
                  readOnly
                  value={`${window.location.origin}/share/${project.share.token}`}
                />
                <Button
                  variant="outline"
                  className="h-9"
                  onClick={async () => {
                    await navigator.clipboard.writeText(`${window.location.origin}/share/${project.share.token}`);
                    toast.success('Link copied');
                  }}
                >
                  <Copy size={14} /> Copy
                </Button>
              </div>
              <Button
                variant="ghost"
                className="text-rose-300 hover:text-rose-200"
                onClick={async () => {
                  try {
                    await api.projects.revokeShareLink(project.id);
                    toast.success('Share link revoked');
                    onChanged();
                  } catch (error) {
                    toast.error((error as Error).message);
                  }
                }}
              >
                Revoke link
              </Button>
            </div>
          ) : project.share.enabled ? (
            <p className="flex items-center gap-2 text-xs text-ink-400">
              <Lock size={13} /> A share link is active, only the owner can view it.
            </p>
          ) : canManage ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <select
                className="h-9 rounded-xl border border-white/10 bg-ink-900 px-2 text-xs text-ink-200"
                value={linkRole}
                onChange={(event) => setLinkRole(event.target.value as Role)}
              >
                <option value="VIEWER">Anyone with the link can view</option>
                <option value="EDITOR">Anyone with the link can edit</option>
              </select>
              <Button className="h-9" loading={busy} onClick={createLink}>
                Create link
              </Button>
            </div>
          ) : (
            <p className="text-xs text-ink-500">Only the owner can create a share link.</p>
          )}
        </div>
      </div>
    </Modal>
  );
}

export function HistoryModal({
  open,
  onClose,
  fileId,
  fileName,
  onRestored,
}: {
  open: boolean;
  onClose: () => void;
  fileId: string | null;
  fileName: string;
  onRestored: () => void;
}) {
  const [selected, setSelected] = useState<Version | null>(null);
  const [restoring, setRestoring] = useState(false);

  const versions = useQuery({
    queryKey: ['versions', fileId],
    queryFn: () => api.files.versions(fileId as string),
    enabled: open && Boolean(fileId),
  });

  const preview = useQuery({
    queryKey: ['version', fileId, selected?.id],
    queryFn: () => api.files.getVersion(fileId as string, selected!.id),
    enabled: Boolean(selected && fileId),
  });

  useEffect(() => {
    if (!open) {
      setSelected(null);
    }
  }, [open]);

  const restore = async () => {
    if (!fileId || !selected) {
      return;
    }
    setRestoring(true);
    try {
      await api.files.restoreVersion(fileId, selected.id);
      toast.success('Version restored');
      onRestored();
      onClose();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setRestoring(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Version history"
      description={fileName ? `Snapshots of ${fileName}` : undefined}
      width="max-w-4xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button disabled={!selected} loading={restoring} onClick={restore}>
            <History size={15} /> Restore selected
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-[240px_1fr]">
        <div className="max-h-[420px] overflow-y-auto rounded-xl border border-white/5">
          {versions.isLoading ? (
            <div className="flex justify-center py-8">
              <Spinner />
            </div>
          ) : versions.data && versions.data.length > 0 ? (
            versions.data.map((version) => (
              <button
                key={version.id}
                onClick={() => setSelected(version)}
                className={cn(
                  'flex w-full flex-col gap-0.5 border-b border-white/5 px-3 py-2.5 text-left transition hover:bg-white/5',
                  selected?.id === version.id && 'bg-accent-500/10',
                )}
              >
                <span className="text-xs font-medium text-ink-100">{version.label ?? 'Autosave'}</span>
                <span className="text-[11px] text-ink-500">
                  {formatDate(version.createdAt)} · {formatBytes(version.size)}
                </span>
                {version.createdBy ? (
                  <span className="text-[11px] text-ink-500">{version.createdBy.name}</span>
                ) : null}
              </button>
            ))
          ) : (
            <p className="p-4 text-xs text-ink-500">No versions yet. Snapshots are created automatically every ten minutes and on restore.</p>
          )}
        </div>

        <div className="min-h-[260px] rounded-xl border border-white/5 bg-ink-950/60">
          {selected ? (
            preview.isLoading ? (
              <div className="flex h-full items-center justify-center">
                <Spinner />
              </div>
            ) : (
              <div className="flex h-full flex-col">
                <div className="flex items-center justify-between border-b border-white/5 px-3 py-2 text-[11px] text-ink-400">
                  <span>{selected.label ?? 'Autosave'}</span>
                  <span>{timeAgo(selected.createdAt)}</span>
                </div>
                <pre className="max-h-[360px] flex-1 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-ink-300">
                  {preview.data?.content ?? ''}
                </pre>
              </div>
            )
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-xs text-ink-500">
              <Clock size={20} />
              Select a snapshot to preview its content.
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

export function CitationModal({
  open,
  onClose,
  project,
  onInserted,
}: {
  open: boolean;
  onClose: () => void;
  project: ProjectDetail;
  onInserted: () => void;
}) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [insertingDoi, setInsertingDoi] = useState<string | null>(null);

  useEffect(() => {
    const handler = debounce((value: string) => setDebouncedQuery(value), 400);
    handler(query);
  }, [query]);

  const search = useQuery({
    queryKey: ['crossref', debouncedQuery],
    queryFn: () => api.integrations.crossrefSearch(debouncedQuery),
    enabled: open && debouncedQuery.trim().length >= 3,
  });

  const bibFile = useMemo(() => {
    return flatten(project.files).find((item) => item.node.type === 'FILE' && item.node.name.endsWith('.bib'));
  }, [project.files]);

  const insert = async (work: CrossrefWork) => {
    setInsertingDoi(work.doi);
    try {
      const { bibtex } = await api.integrations.crossrefBibtex(work.doi);

      if (bibFile) {
        const current = await api.files.get(bibFile.node.id);
        const content = `${current.content ?? ''}\n\n${bibtex}`.trim();
        await api.files.update(bibFile.node.id, { content });
      } else {
        await api.files.create(project.id, { name: 'references.bib', type: 'FILE', content: bibtex });
      }

      toast.success(`BibTeX entry for ${work.title.slice(0, 48)} added`);
      onInserted();
      onClose();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : 'Unable to build the BibTeX entry');
    } finally {
      setInsertingDoi(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add a citation"
      description="Search CrossRef by title, author or DOI and append a BibTeX entry to your bibliography."
      width="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-500" />
          <input
            className="field pl-9"
            placeholder="e.g. Principles of Optics Born Wolf"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoFocus
          />
        </div>

        <div className="text-xs text-ink-500">
          Entries will be written to{' '}
          <span className="font-mono text-ink-300">{bibFile?.path ?? 'references.bib (new file)'}</span>
        </div>

        <div className="max-h-[420px] space-y-2 overflow-y-auto">
          {search.isFetching ? (
            <div className="flex justify-center py-8 text-ink-400">
              <Spinner />
            </div>
          ) : search.data?.items.length ? (
            search.data.items.map((work) => (
              <div key={work.doi} className="rounded-xl border border-white/5 bg-white/[0.02] p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="text-sm font-medium leading-snug text-ink-100">{work.title}</h4>
                    <p className="mt-1 text-xs text-ink-400">
                      {work.authors.slice(0, 3).join(', ')}
                      {work.authors.length > 3 ? ' et al.' : ''}
                      {work.year ? ` · ${work.year}` : ''}
                    </p>
                    <p className="mt-1 line-clamp-1 text-[11px] italic text-ink-500">
                      {work.container ?? work.publisher ?? work.type}
                    </p>
                    <p className="mt-1 font-mono text-[10px] text-ink-600">{work.doi}</p>
                  </div>
                  <Button
                    variant="outline"
                    className="h-8 shrink-0 px-2.5 text-xs"
                    loading={insertingDoi === work.doi}
                    onClick={() => insert(work)}
                  >
                    <BookMarked size={13} /> BibTeX
                  </Button>
                </div>
              </div>
            ))
          ) : debouncedQuery.length >= 3 && !search.isFetching ? (
            <p className="py-8 text-center text-sm text-ink-500">Nothing found in CrossRef.</p>
          ) : (
            <p className="py-8 text-center text-sm text-ink-500">Start typing to search the CrossRef database.</p>
          )}
        </div>
      </div>
    </Modal>
  );
}

export function GithubExportModal({
  open,
  onClose,
  project,
}: {
  open: boolean;
  onClose: () => void;
  project: ProjectDetail;
}) {
  const [repository, setRepository] = useState(slugify(project.name));
  const [description, setDescription] = useState(project.description ?? '');
  const [isPrivate, setIsPrivate] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [result, setResult] = useState<{ url: string; repository: string; commit: string; files: number } | null>(null);

  const status = useQuery({
    queryKey: ['github-status'],
    queryFn: () => api.integrations.githubStatus(),
    enabled: open,
  });

  useEffect(() => {
    if (open) {
      setRepository(slugify(project.name));
      setResult(null);
    }
  }, [open, project.name]);

  const run = async () => {
    setExporting(true);
    try {
      const response = await api.integrations.githubExport({
        projectId: project.id,
        repository: repository.trim() || undefined,
        description: description.trim() || undefined,
        private: isPrivate,
      });
      setResult(response);
      toast.success('Project exported to GitHub');
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Export to GitHub"
      description="Push the current files into a brand new repository."
      width="max-w-xl"
    >
      {status.isLoading ? (
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      ) : !status.data?.connected ? (
        <div className="space-y-4 text-sm text-ink-300">
          <p>Connect your GitHub account to export projects. The access token is stored encrypted on the server.</p>
          <Button onClick={() => (window.location.href = api.auth.githubUrl())}>
            <Github size={16} /> Connect GitHub
          </Button>
        </div>
      ) : result ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-accent-500/20 bg-accent-500/10 p-4">
            <Check size={18} className="mt-0.5 text-accent-300" />
            <div>
              <div className="text-sm font-medium text-white">{result.repository}</div>
              <div className="mt-1 text-xs text-ink-300">
                {result.files} files pushed · commit {result.commit} · branch main
              </div>
              <a
                href={result.url}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1.5 text-xs text-accent-300 hover:underline"
              >
                Open repository <ExternalLink size={12} />
              </a>
            </div>
          </div>
          <Button variant="outline" onClick={onClose}>
            Done
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <Field label="Repository name">
            <input className="field" value={repository} onChange={(event) => setRepository(event.target.value)} maxLength={100} />
          </Field>
          <Field label="Description">
            <input className="field" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={350} />
          </Field>
          <label className="flex items-center gap-2 text-sm text-ink-300">
            <input
              type="checkbox"
              checked={isPrivate}
              onChange={(event) => setIsPrivate(event.target.checked)}
              className="h-4 w-4 rounded border-white/20 bg-ink-900 accent-emerald-500"
            />
            Private repository
          </label>
          <div className="flex justify-end">
            <Button loading={exporting} onClick={run}>
              <Github size={16} /> Export {project.filesCount} files
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

export function ProjectSettingsModal({
  open,
  onClose,
  project,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  project: ProjectDetail;
  onSaved: () => void;
}) {
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description ?? '');
  const [tags, setTags] = useState(project.tags.join(', '));
  const [compiler, setCompiler] = useState(project.compiler);
  const [mainFilePath, setMainFilePath] = useState(project.mainFilePath);
  const [saving, setSaving] = useState(false);

  const texFiles = useMemo(
    () => flatten(project.files).filter((item) => item.node.type === 'FILE' && item.path.endsWith('.tex')),
    [project.files],
  );

  useEffect(() => {
    if (open) {
      setName(project.name);
      setDescription(project.description ?? '');
      setTags(project.tags.join(', '));
      setCompiler(project.compiler);
      setMainFilePath(project.mainFilePath);
    }
  }, [open, project]);

  const save = async () => {
    setSaving(true);
    try {
      await api.projects.update(project.id, {
        name: name.trim(),
        description: description.trim(),
        tags: tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean)
          .slice(0, 8),
        compiler,
        mainFilePath,
      });
      toast.success('Project settings saved');
      onSaved();
      onClose();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Project settings"
      width="max-w-xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={saving} onClick={save}>
            Save settings
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Name">
          <input className="field" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} />
        </Field>
        <Field label="Description">
          <textarea
            className="field min-h-[70px] resize-none"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={500}
          />
        </Field>
        <Field label="Tags" hint="Comma separated, up to 8 tags.">
          <input className="field" value={tags} onChange={(event) => setTags(event.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Compiler">
            <select className="field" value={compiler} onChange={(event) => setCompiler(event.target.value)}>
              <option value="pdflatex">pdfLaTeX</option>
              <option value="xelatex">XeLaTeX</option>
              <option value="lualatex">LuaLaTeX</option>
            </select>
          </Field>
          <Field label="Main file">
            <select className="field" value={mainFilePath} onChange={(event) => setMainFilePath(event.target.value)}>
              {texFiles.map((item) => (
                <option key={item.node.id} value={item.path}>
                  {item.path}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <p className="flex items-center gap-1.5 text-[11px] text-ink-500">
          <FileText size={12} /> Only owners can change project settings.
        </p>
      </div>
    </Modal>
  );
}

export function FileDialog({
  open,
  onClose,
  title,
  initialValue,
  submitLabel,
  loading,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  initialValue: string;
  submitLabel: string;
  loading: boolean;
  onSubmit: (value: string) => void;
}) {
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    if (open) {
      setValue(initialValue);
    }
  }, [open, initialValue]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      width="max-w-md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={loading} disabled={!value.trim()} onClick={() => onSubmit(value.trim())}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <input
        className="field"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        autoFocus
        onKeyDown={(event) => {
          if (event.key === 'Enter' && value.trim()) {
            onSubmit(value.trim());
          }
        }}
      />
    </Modal>
  );
}

export function SpinnerBlock() {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-ink-400">
      <Loader2 className="h-4 w-4 animate-spin" /> Loading...
    </div>
  );
}
