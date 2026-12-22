import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BookMarked,
  Download,
  FilePlus2,
  FileText,
  Github,
  History,
  MoreHorizontal,
  Play,
  Settings2,
  Share2,
  SlidersHorizontal,
  Trash2,
  Users,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AccountModal } from '../components/AccountModal';
import { Logo } from '../components/Logo';
import { NotificationsMenu } from '../components/NotificationsMenu';
import { UserMenu } from '../components/UserMenu';
import { Avatar, Button, EmptyState, Menu, Modal, RoleBadge, Spinner } from '../components/ui';
import { EditorPane, type EditorHandle } from '../editor/EditorPane';
import { FileTree, type FileAction } from '../editor/FileTree';
import { PreviewPane } from '../editor/PreviewPane';
import {
  CitationModal,
  FileDialog,
  GithubExportModal,
  HistoryModal,
  ProjectSettingsModal,
  ShareModal,
} from '../editor/modals';
import { api, downloadBlob } from '../lib/api';
import { connectSocket } from '../lib/socket';
import type { CompileError, CompileResult, FileNode, PresenceUser } from '../lib/types';
import { cn, fileExtension, safeFileName, timeAgo } from '../lib/utils';
import { useAuth } from '../store/auth';

interface FlatEntry {
  node: FileNode;
  path: string;
}

function flattenFiles(nodes: FileNode[], prefix = ''): FlatEntry[] {
  const result: FlatEntry[] = [];
  for (const node of nodes) {
    const path = prefix ? `${prefix}/${node.name}` : node.name;
    result.push({ node, path });
    if (node.children.length > 0) {
      result.push(...flattenFiles(node.children, path));
    }
  }
  return result;
}

type DialogState =
  | { mode: 'file'; parentId?: string }
  | { mode: 'folder'; parentId?: string }
  | { mode: 'rename'; target: FileNode };

export function EditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [citationOpen, setCitationOpen] = useState(false);
  const [githubOpen, setGithubOpen] = useState(false);
  const [projectSettingsOpen, setProjectSettingsOpen] = useState(false);
  const [deleteProjectOpen, setDeleteProjectOpen] = useState(false);
  const [deleteFileOpen, setDeleteFileOpen] = useState<FileNode | null>(null);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [dialogLoading, setDialogLoading] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const [activeFileId, setActiveFileId] = useState<string | null>(null);
  const [mobilePane, setMobilePane] = useState<'files' | 'code' | 'pdf'>('code');
  const [rightTab, setRightTab] = useState<'pdf' | 'logs'>('pdf');
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [compileResult, setCompileResult] = useState<CompileResult | null>(null);
  const [compiling, setCompiling] = useState(false);
  const [autoCompile, setAutoCompile] = useState(false);
  const [presence, setPresence] = useState<PresenceUser[]>([]);
  const [syncStatus, setSyncStatus] = useState<'connecting' | 'live' | 'offline'>('connecting');
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const [treeQuery, setTreeQuery] = useState('');
  const [deletingProject, setDeletingProject] = useState(false);

  const editorHandle = useRef<EditorHandle | null>(null);
  const pendingPosition = useRef<{ fileId: string; line: number } | null>(null);
  const initialCompiled = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadParent = useRef<string | undefined>(undefined);
  const presenceRef = useRef<PresenceUser[]>([]);
  const activeFileRef = useRef<string | null>(null);

  const projectQuery = useQuery({
    queryKey: ['project', id],
    queryFn: () => api.projects.get(id as string),
    enabled: Boolean(id),
  });
  const project = projectQuery.data;

  const filteredTree = useQuery({
    queryKey: ['files', id, treeQuery],
    queryFn: () => api.files.tree(id as string, treeQuery),
    enabled: Boolean(id) && treeQuery.trim().length > 0,
  });

  const capabilities = useQuery({
    queryKey: ['compile-capabilities'],
    queryFn: () => api.compile.capabilities(),
    staleTime: 5 * 60 * 1000,
  });

  const tree = treeQuery.trim() ? filteredTree.data ?? [] : project?.files ?? [];
  const flatFiles = useMemo(() => flattenFiles(project?.files ?? []), [project?.files]);
  const activeFile = flatFiles.find((item) => item.node.id === activeFileId);
  const canEdit = project?.permissions.canEdit ?? false;

  useEffect(() => {
    presenceRef.current = presence;
  }, [presence]);

  useEffect(() => {
    activeFileRef.current = activeFileId;
  }, [activeFileId]);

  const refreshProject = useCallback(() => {
    if (id) {
      queryClient.invalidateQueries({ queryKey: ['project', id] });
      queryClient.invalidateQueries({ queryKey: ['files', id] });
    }
  }, [id, queryClient]);

  useEffect(() => {
    document.title = project ? `${project.name} — LaTeX Studio` : 'LaTeX Studio';
  }, [project]);

  useEffect(() => {
    if (!project) {
      return;
    }
    if (activeFileId && flatFiles.some((item) => item.node.id === activeFileId)) {
      return;
    }
    const main =
      flatFiles.find((item) => item.path === project.mainFilePath) ??
      flatFiles.find((item) => item.node.name.endsWith('.tex')) ??
      flatFiles[0];
    setActiveFileId(main?.node.id ?? null);
  }, [project, flatFiles, activeFileId]);

  const compile = useCallback(
    async (silent = false) => {
      if (!id) {
        return;
      }
      setCompiling(true);
      try {
        const response = await api.compile.run(id);
        setCompileResult(response);
        if (response.pdfUrl) {
          setPdfUrl(response.pdfUrl);
          setRightTab('pdf');
        } else {
          setRightTab('logs');
        }
        if (!silent) {
          if (response.ok) {
            toast.success(`Compiled in ${(response.durationMs / 1000).toFixed(1)} s`);
          } else {
            toast.error('Compilation failed, open the compiler output');
          }
        }
      } catch (error) {
        toast.error((error as Error).message);
      } finally {
        setCompiling(false);
      }
    },
    [id],
  );

  useEffect(() => {
    if (project && capabilities.data?.available && !initialCompiled.current) {
      initialCompiled.current = true;
      void compile(true);
    }
  }, [project, capabilities.data, compile]);

  useEffect(() => {
    if (!autoCompile || !savedAt) {
      return;
    }
    const timer = setTimeout(() => void compile(true), 2200);
    return () => clearTimeout(timer);
  }, [savedAt, autoCompile, compile]);

  useEffect(() => {
    if (!id || !user) {
      return;
    }
    const socket = connectSocket();

    const join = () => socket.emit('project:join', { projectId: id });
    if (socket.connected) {
      join();
    } else {
      socket.once('connect', join);
    }

    const onPresence = (payload: { projectId: string; users: PresenceUser[] }) => {
      if (payload.projectId === id) {
        setPresence(payload.users);
      }
    };

    const onSaved = (payload: { fileId: string; savedAt: string }) => {
      if (payload.fileId === activeFileRef.current) {
        setSavedAt(new Date(payload.savedAt));
      }
    };

    const onEvent = (event: {
      type: string;
      payload: Record<string, unknown>;
      actorId: string | null;
    }) => {
      if (['file:created', 'file:updated', 'file:deleted', 'version:restored', 'members:changed', 'project:updated'].includes(event.type)) {
        refreshProject();
      }
      if (event.type === 'file:deleted' && event.payload.fileId === activeFileRef.current) {
        setActiveFileId(null);
      }
      if (event.type === 'project:compiled' && event.actorId !== user.id) {
        const ok = Boolean(event.payload.ok);
        const actor = presenceRef.current.find((item) => item.id === event.actorId)?.name ?? 'A collaborator';
        if (ok && typeof event.payload.pdfUrl === 'string') {
          setPdfUrl(event.payload.pdfUrl);
          toast.info(`${actor} recompiled the document`);
        }
      }
    };

    const onDeleted = () => {
      toast.info('This project was deleted by its owner');
      navigate('/dashboard');
    };

    socket.on('presence:update', onPresence);
    socket.on('doc:saved', onSaved);
    socket.on('project:event', onEvent);
    socket.on('project:deleted', onDeleted);

    return () => {
      socket.emit('project:leave', { projectId: id });
      socket.off('presence:update', onPresence);
      socket.off('doc:saved', onSaved);
      socket.off('project:event', onEvent);
      socket.off('project:deleted', onDeleted);
    };
  }, [id, user, refreshProject, navigate]);

  const handleEditorReady = (handle: EditorHandle | null) => {
    editorHandle.current = handle;
    if (!handle) {
      return;
    }
    if (pendingPosition.current && activeFileId && pendingPosition.current.fileId === activeFileId) {
      handle.goToLine(pendingPosition.current.line);
      pendingPosition.current = null;
    }
  };

  const jumpToError = (error: CompileError) => {
    const normalized = error.file?.replace(/^\.\//, '') ?? '';
    const name = normalized.split('/').pop();
    const match =
      flatFiles.find((item) => item.path === normalized) ?? flatFiles.find((item) => item.node.name === name);

    if (match && match.node.id !== activeFileId) {
      pendingPosition.current = { fileId: match.node.id, line: error.line ?? 1 };
      setActiveFileId(match.node.id);
      setMobilePane('code');
      return;
    }

    if (editorHandle.current && error.line) {
      editorHandle.current.goToLine(error.line);
    }
  };

  const onFileAction = (action: FileAction, file?: FileNode) => {
    if (!project) {
      return;
    }
    switch (action) {
      case 'new-file':
        setDialogError(null);
        setDialog({ mode: 'file', parentId: file?.type === 'FOLDER' ? file.id : undefined });
        break;
      case 'new-folder':
        setDialogError(null);
        setDialog({ mode: 'folder', parentId: file?.type === 'FOLDER' ? file.id : undefined });
        break;
      case 'rename':
        if (file) {
          setDialogError(null);
          setDialog({ mode: 'rename', target: file });
        }
        break;
      case 'delete':
        if (file) {
          setDeleteFileOpen(file);
        }
        break;
      case 'download':
        if (file) {
          downloadBlob(`/files/${file.id}/download`, file.name).catch((error) => toast.error((error as Error).message));
        }
        break;
      case 'upload':
        uploadParent.current = file?.id;
        fileInputRef.current?.click();
        break;
    }
  };

  const submitDialog = async (value: string) => {
    if (!project || !dialog) {
      return;
    }
    setDialogLoading(true);
    setDialogError(null);
    try {
      if (dialog.mode === 'file') {
        const created = await api.files.create(project.id, {
          name: value,
          type: 'FILE',
          parentId: dialog.parentId,
          content: '',
        });
        refreshProject();
        setActiveFileId(created.id);
        setMobilePane('code');
      } else if (dialog.mode === 'folder') {
        await api.files.create(project.id, { name: value, type: 'FOLDER', parentId: dialog.parentId });
        refreshProject();
      } else {
        await api.files.update(dialog.target.id, { name: value });
        refreshProject();
      }
      setDialog(null);
    } catch (error) {
      setDialogError((error as Error).message);
    } finally {
      setDialogLoading(false);
    }
  };

  const confirmDeleteFile = async () => {
    if (!deleteFileOpen) {
      return;
    }
    try {
      await api.files.remove(deleteFileOpen.id);
      if (deleteFileOpen.id === activeFileId) {
        setActiveFileId(null);
      }
      setDeleteFileOpen(null);
      refreshProject();
      toast.success('File deleted');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const uploadFiles = async (files: FileList | null) => {
    if (!project || !files || files.length === 0) {
      return;
    }
    for (const file of Array.from(files)) {
      try {
        await api.files.upload(project.id, file, uploadParent.current);
      } catch (error) {
        toast.error(`${file.name}: ${(error as Error).message}`);
      }
    }
    uploadParent.current = undefined;
    refreshProject();
  };

  const confirmDeleteProject = async () => {
    if (!project) {
      return;
    }
    setDeletingProject(true);
    try {
      await api.projects.remove(project.id);
      toast.success('Project deleted');
      navigate('/dashboard');
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setDeletingProject(false);
    }
  };

  const downloadPdf = async () => {
    if (!project) {
      return;
    }
    try {
      await downloadBlob(`/projects/${project.id}/pdf`, `${safeFileName(project.name)}.pdf`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  if (projectQuery.isLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-ink-950 text-ink-400">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  if (projectQuery.isError || !project) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 bg-ink-950 text-center">
        <EmptyState
          icon={<FileText size={22} />}
          title="Project unavailable"
          description="The project was deleted or you do not have access to it."
          action={
            <button className="btn-primary" onClick={() => navigate('/dashboard')}>
              Back to dashboard
            </button>
          }
        />
      </div>
    );
  }

  const fileName = activeFile?.node.name ?? '';

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-ink-950">
      <header className="relative z-40 flex h-14 shrink-0 items-center gap-2 border-b border-white/5 bg-ink-950/90 px-2 backdrop-blur sm:px-3">
        <Link to="/dashboard" className="icon-btn" title="Back to dashboard">
          <ArrowLeft size={17} />
        </Link>
        <div className="hidden sm:block">
          <Logo compact />
        </div>

        <div className="ml-1 min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="max-w-[160px] truncate text-sm font-medium text-white sm:max-w-[320px]">{project.name}</h1>
            <span className="hidden sm:inline-flex">
              <RoleBadge role={project.role} />
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-500">
            {syncStatus === 'live' ? (
              <span className="h-1.5 w-1.5 rounded-full bg-accent-400 live-dot" />
            ) : (
              <span className={cn('h-1.5 w-1.5 rounded-full', syncStatus === 'connecting' ? 'bg-amber-400' : 'bg-rose-400')} />
            )}
            <span>
              {syncStatus === 'live' ? 'Live' : syncStatus === 'connecting' ? 'Connecting' : 'Offline'}
              {savedAt ? ` · saved ${timeAgo(savedAt)}` : ''}
            </span>
          </div>
        </div>

        <div className="flex-1" />

        <div className="hidden items-center lg:flex">
          {presence.slice(0, 4).map((member) => (
            <span key={member.id} className="-ml-1.5 rounded-full ring-2 ring-ink-950 first:ml-0" title={member.name}>
              <Avatar user={member} size={26} />
            </span>
          ))}
          {presence.length > 4 ? <span className="ml-1 text-[11px] text-ink-400">+{presence.length - 4}</span> : null}
        </div>

        <button
          className={cn(
            'hidden items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition md:flex',
            autoCompile
              ? 'border-accent-500/30 bg-accent-500/10 text-accent-300'
              : 'border-white/10 text-ink-400 hover:text-white',
          )}
          onClick={() => setAutoCompile((value) => !value)}
          title="Compile automatically after edits"
        >
          <Zap size={13} /> Auto
        </button>

        <Button variant="outline" className="hidden h-9 md:inline-flex" onClick={() => setShareOpen(true)}>
          <Share2 size={15} /> Share
        </Button>

        <Button className="h-9" loading={compiling} onClick={() => compile()}>
          <Play size={15} />
          <span className="hidden sm:inline">Recompile</span>
        </Button>

        <Menu
          width="w-60"
          trigger={
            <button className="icon-btn" aria-label="Project actions">
              <MoreHorizontal size={18} />
            </button>
          }
          items={[
            { label: 'Version history', icon: <History size={15} />, onClick: () => setHistoryOpen(true), disabled: !activeFile },
            { label: 'Add citation', icon: <BookMarked size={15} />, onClick: () => setCitationOpen(true), disabled: !canEdit },
            { label: 'Export to GitHub', icon: <Github size={15} />, onClick: () => setGithubOpen(true) },
            {
              label: 'Download .zip',
              icon: <Download size={15} />,
              onClick: () =>
                downloadBlob(`/projects/${project.id}/archive`, `${safeFileName(project.name)}.zip`).catch((error) =>
                  toast.error((error as Error).message),
                ),
            },
            { label: '', separator: true },
            { label: 'Share settings', icon: <Users size={15} />, onClick: () => setShareOpen(true) },
            {
              label: 'Project settings',
              icon: <Settings2 size={15} />,
              onClick: () => setProjectSettingsOpen(true),
              disabled: !project.permissions.canManage,
            },
            {
              label: 'Delete project',
              icon: <Trash2 size={15} />,
              danger: true,
              onClick: () => setDeleteProjectOpen(true),
              disabled: !project.permissions.canManage,
            },
          ]}
        />

        <NotificationsMenu />
        <UserMenu onOpenSettings={() => setSettingsOpen(true)} />
      </header>

      <div className="flex min-h-0 flex-1">
        <aside
          className={cn(
            'w-full shrink-0 flex-col border-r border-white/5 bg-ink-900/30 lg:flex lg:w-[252px]',
            mobilePane === 'files' ? 'flex' : 'hidden',
          )}
        >
          <FileTree
            nodes={tree}
            activeFileId={activeFileId}
            onSelect={(file) => {
              setActiveFileId(file.id);
              setMobilePane('code');
            }}
            onAction={onFileAction}
            canEdit={canEdit}
            query={treeQuery}
            onQueryChange={setTreeQuery}
          />
          <div className="space-y-1 border-t border-white/5 px-3 py-2.5 text-[11px] text-ink-500">
            <div className="flex items-center justify-between">
              <span>Engine</span>
              <span className="font-mono text-ink-300">{project.compiler}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Main</span>
              <span className="truncate font-mono text-ink-300">{project.mainFilePath}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>TeX Live</span>
              <span className="text-ink-300">
                {capabilities.data?.available ? `v${capabilities.data.version ?? 'ok'}` : 'unavailable'}
              </span>
            </div>
          </div>
        </aside>

        <main className={cn('min-w-0 flex-1 flex-col lg:flex', mobilePane === 'code' ? 'flex' : 'hidden')}>
          <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/5 bg-ink-900/40 px-3">
            <div className="flex min-w-0 items-center gap-2 text-[11px] text-ink-400">
              <FileText size={13} className="text-accent-300/80" />
              <span className="truncate font-mono">{activeFile?.path ?? 'no file selected'}</span>
            </div>
            <div className="flex items-center gap-0.5">
              <button
                className="icon-btn h-7 w-7"
                title="Version history"
                disabled={!activeFile}
                onClick={() => setHistoryOpen(true)}
              >
                <History size={13} />
              </button>
              <button
                className="icon-btn h-7 w-7"
                title="Download file"
                disabled={!activeFile}
                onClick={() => {
                  if (activeFile) {
                    downloadBlob(`/files/${activeFile.node.id}/download`, activeFile.node.name).catch((error) =>
                      toast.error((error as Error).message),
                    );
                  }
                }}
              >
                <Download size={13} />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1">
            {activeFile ? (
              <EditorPane
                key={activeFile.node.id}
                fileId={activeFile.node.id}
                fileName={activeFile.node.name}
                user={user!}
                socket={connectSocket()}
                readOnly={!canEdit}
                onReady={handleEditorReady}
                onStatusChange={setSyncStatus}
                onCursorChange={setCursor}
              />
            ) : (
              <div className="flex h-full items-center justify-center p-6">
                <EmptyState
                  icon={<FilePlus2 size={22} />}
                  title="No file open"
                  description="Pick a file in the explorer or create a new .tex document."
                  action={
                    canEdit ? (
                      <button className="btn-primary" onClick={() => setDialog({ mode: 'file' })}>
                        <FilePlus2 size={15} /> New file
                      </button>
                    ) : undefined
                  }
                />
              </div>
            )}
          </div>

          <div className="flex h-7 shrink-0 items-center justify-between border-t border-white/5 bg-ink-900/60 px-3 text-[11px] text-ink-500">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1.5">
                {syncStatus === 'offline' ? <WifiOff size={11} /> : <Wifi size={11} />}
                {syncStatus === 'live' ? 'Connected' : syncStatus === 'connecting' ? 'Connecting' : 'Offline'}
              </span>
              <span className="hidden items-center gap-1 sm:flex">
                <Users size={11} /> {presence.length} online
              </span>
              <span className="hidden sm:inline">{activeFile ? fileExtension(activeFile.node.name).toUpperCase() || 'TEXT' : '—'}</span>
            </div>
            <div className="flex items-center gap-3">
              {compileResult ? (
                <span className={compileResult.ok ? 'text-accent-300/80' : 'text-rose-300/80'}>
                  build {(compileResult.durationMs / 1000).toFixed(1)}s
                </span>
              ) : null}
              <span>
                Ln {cursor.line}, Col {cursor.column}
              </span>
              <span className="hidden sm:inline">UTF-8</span>
            </div>
          </div>
        </main>

        <aside
          className={cn(
            'w-full shrink-0 flex-col border-l border-white/5 bg-ink-900/20 lg:flex lg:w-[42%] lg:min-w-[360px] lg:max-w-[760px]',
            mobilePane === 'pdf' ? 'flex' : 'hidden',
          )}
        >
          <PreviewPane
            pdfUrl={pdfUrl}
            compiling={compiling}
            result={compileResult}
            tab={rightTab}
            onTabChange={setRightTab}
            onCompile={() => compile()}
            onJump={jumpToError}
            onDownload={downloadPdf}
          />
        </aside>
      </div>

      <nav className="flex h-12 shrink-0 items-center justify-around border-t border-white/5 bg-ink-950 lg:hidden">
        {[
          { id: 'files' as const, label: 'Files', icon: <SlidersHorizontal size={16} /> },
          { id: 'code' as const, label: 'Code', icon: <FileText size={16} /> },
          { id: 'pdf' as const, label: 'PDF', icon: <Play size={16} /> },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setMobilePane(item.id)}
            className={cn(
              'flex flex-1 flex-col items-center gap-0.5 py-1 text-[10px] transition',
              mobilePane === item.id ? 'text-accent-300' : 'text-ink-500',
            )}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </nav>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(event) => {
          void uploadFiles(event.target.files);
          event.target.value = '';
        }}
      />

      <ShareModal open={shareOpen} onClose={() => setShareOpen(false)} project={project} onChanged={refreshProject} />
      <HistoryModal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        fileId={activeFile?.node.id ?? null}
        fileName={fileName}
        onRestored={refreshProject}
      />
      <CitationModal
        open={citationOpen}
        onClose={() => setCitationOpen(false)}
        project={project}
        onInserted={refreshProject}
      />
      <GithubExportModal open={githubOpen} onClose={() => setGithubOpen(false)} project={project} />
      <ProjectSettingsModal
        open={projectSettingsOpen}
        onClose={() => setProjectSettingsOpen(false)}
        project={project}
        onSaved={refreshProject}
      />
      <AccountModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      <FileDialog
        open={Boolean(dialog)}
        onClose={() => setDialog(null)}
        title={dialog?.mode === 'file' ? 'New file' : dialog?.mode === 'folder' ? 'New folder' : 'Rename'}
        initialValue={dialog?.mode === 'rename' ? dialog.target.name : ''}
        submitLabel={dialog?.mode === 'rename' ? 'Rename' : 'Create'}
        loading={dialogLoading}
        onSubmit={submitDialog}
      />
      {dialogError ? (
        <div className="fixed bottom-16 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-rose-500/20 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
          {dialogError}
        </div>
      ) : null}

      <Modal
        open={Boolean(deleteFileOpen)}
        onClose={() => setDeleteFileOpen(null)}
        title="Delete file"
        description={`"${deleteFileOpen?.name}" will be removed from the project.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteFileOpen(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmDeleteFile}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-300">
          {deleteFileOpen?.type === 'FOLDER'
            ? 'All nested files will be deleted as well. This action cannot be undone.'
            : 'This action cannot be undone. Previous snapshots remain available in the project history.'}
        </p>
      </Modal>

      <Modal
        open={deleteProjectOpen}
        onClose={() => setDeleteProjectOpen(false)}
        title="Delete project"
        description={`"${project.name}" will be permanently removed.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteProjectOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={deletingProject} onClick={confirmDeleteProject}>
              Delete project
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-300">
          Collaborators will lose access immediately. The repository export on GitHub is not affected.
        </p>
      </Modal>
    </div>
  );
}
