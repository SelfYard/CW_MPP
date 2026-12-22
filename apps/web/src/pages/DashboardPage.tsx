import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  FilePlus2,
  FolderPlus,
  LayoutGrid,
  Plus,
  Search,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { AccountModal } from '../components/AccountModal';
import { AppHeader } from '../components/AppHeader';
import { NewProjectModal } from '../components/NewProjectModal';
import { ProjectCard } from '../components/ProjectCard';
import { Button, EmptyState, Modal, Spinner } from '../components/ui';
import { api, downloadBlob } from '../lib/api';
import type { ProjectSummary } from '../lib/types';
import { cn, debounce } from '../lib/utils';
import { useAuth } from '../store/auth';

type Scope = 'all' | 'owned' | 'shared';

const SORT_OPTIONS = [
  { value: 'updatedAt:desc', label: 'Last modified' },
  { value: 'createdAt:desc', label: 'Newest first' },
  { value: 'name:asc', label: 'Name A → Z' },
  { value: 'name:desc', label: 'Name Z → A' },
  { value: 'lastActivityAt:desc', label: 'Recently active' },
];

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<Scope>('all');
  const [favorites, setFavorites] = useState(false);
  const [sort, setSort] = useState('updatedAt:desc');
  const [tag, setTag] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<ProjectSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const applySearch = useMemo(
    () =>
      debounce((value: string) => {
        setQuery(value);
        setPage(1);
      }, 350),
    [],
  );

  useEffect(() => {
    applySearch(search);
  }, [search, applySearch]);

  const [sortField, sortOrder] = sort.split(':');

  const projectsQuery = useQuery({
    queryKey: ['projects', { query, scope, favorites, sort, tag, page }],
    queryFn: () =>
      api.projects.list({
        q: query || undefined,
        scope,
        favorite: favorites || undefined,
        sort: sortField,
        order: sortOrder,
        tag: tag ?? undefined,
        page,
        limit: 9,
      }),
  });

  const items = projectsQuery.data?.items ?? [];
  const tags = useMemo(() => {
    const set = new Set<string>();
    items.forEach((project) => project.tags.forEach((item) => set.add(item)));
    return [...set].slice(0, 8);
  }, [items]);

  const greeting = (() => {
    const hour = new Date().getHours();
    if (hour < 6) return 'Working late';
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  })();

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['projects'] });

  const toggleFavorite = async (project: ProjectSummary) => {
    try {
      await api.projects.favorite(project.id, !project.favorite);
      refresh();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const duplicate = async (project: ProjectSummary) => {
    try {
      await api.projects.duplicate(project.id);
      toast.success('Project duplicated');
      refresh();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const exportArchive = async (project: ProjectSummary) => {
    try {
      await downloadBlob(`/projects/${project.id}/archive`, `${project.name}.zip`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    setDeleting(true);
    try {
      await api.projects.remove(deleteTarget.id);
      toast.success('Project deleted');
      setDeleteTarget(null);
      refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setDeleting(false);
    }
  };

  const scopeTabs: Array<{ id: Scope; label: string; icon: React.ReactNode }> = [
    { id: 'all', label: 'All projects', icon: <LayoutGrid size={14} /> },
    { id: 'owned', label: 'Owned', icon: <Star size={14} /> },
    { id: 'shared', label: 'Shared with me', icon: <Users size={14} /> },
  ];

  return (
    <div className="min-h-screen bg-ink-950">
      <AppHeader
        onOpenSettings={() => setSettingsOpen(true)}
        center={
          <div className="relative mx-auto hidden w-full max-w-md md:block">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-500" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search projects..."
              className="field h-9 rounded-full border-white/5 bg-white/[0.03] pl-9 text-[13px]"
            />
          </div>
        }
        right={
          <Button className="hidden h-9 sm:inline-flex" onClick={() => setNewProjectOpen(true)}>
            <Plus size={16} /> New project
          </Button>
        }
      />

      <main className="mx-auto max-w-[1600px] px-4 pb-20 pt-8 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-accent-500/20 bg-accent-500/[0.07] px-3 py-1 text-[11px] font-medium text-accent-300">
              <Sparkles size={12} /> {greeting}, {user?.name.split(' ')[0]}
            </div>
            <h1 className="text-2xl font-semibold text-white sm:text-3xl">Your documents</h1>
            <p className="mt-1 text-sm text-ink-400">
              {projectsQuery.data ? `${projectsQuery.data.total} project${projectsQuery.data.total === 1 ? '' : 's'}` : 'Loading workspace'}
              {user?.stats ? ` · ${user.stats.projects - user.stats.owned} shared with you` : ''}
            </p>
          </div>
          <Button className="sm:hidden" onClick={() => setNewProjectOpen(true)}>
            <Plus size={16} /> New project
          </Button>
        </div>

        <div className="mt-5 md:hidden">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-500" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search projects..."
              className="field h-10 rounded-xl pl-9 text-sm"
            />
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 border-b border-white/5 pb-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1">
            {scopeTabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setScope(tab.id);
                  setPage(1);
                }}
                className={cn(
                  'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] transition',
                  scope === tab.id ? 'bg-white/[0.07] text-white' : 'text-ink-400 hover:text-white',
                )}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
            <button
              onClick={() => {
                setFavorites((value) => !value);
                setPage(1);
              }}
              className={cn(
                'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] transition',
                favorites ? 'bg-amber-400/10 text-amber-300' : 'text-ink-400 hover:text-white',
              )}
            >
              <Star size={14} fill={favorites ? 'currentColor' : 'none'} />
              Favorites
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tags.map((item) => (
              <button
                key={item}
                onClick={() => {
                  setTag(tag === item ? null : item);
                  setPage(1);
                }}
                className={cn(
                  'rounded-full border px-2.5 py-1 text-[11px] transition',
                  tag === item
                    ? 'border-accent-500/40 bg-accent-500/10 text-accent-300'
                    : 'border-white/10 text-ink-400 hover:text-white',
                )}
              >
                #{item}
              </button>
            ))}
            <div className="relative">
              <ArrowUpDown size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-500" />
              <select
                value={sort}
                onChange={(event) => {
                  setSort(event.target.value);
                  setPage(1);
                }}
                className="h-8 rounded-lg border border-white/10 bg-ink-900 pl-7 pr-2 text-xs text-ink-200 outline-none"
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="mt-6">
          {projectsQuery.isLoading ? (
            <div className="flex justify-center py-24 text-ink-400">
              <Spinner className="h-6 w-6" />
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={query ? <Search size={22} /> : <FolderPlus size={22} />}
              title={query || tag || favorites ? 'Nothing found' : 'Create your first project'}
              description={
                query || tag || favorites
                  ? 'Try a different query, tag or filter combination.'
                  : 'Start from a template with equations, tables and a bibliography already wired up.'
              }
              action={
                query || tag || favorites ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearch('');
                      setQuery('');
                      setTag(null);
                      setFavorites(false);
                    }}
                  >
                    Reset filters
                  </Button>
                ) : (
                  <Button onClick={() => setNewProjectOpen(true)}>
                    <FilePlus2 size={16} /> New project
                  </Button>
                )
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((project) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  onOpen={() => navigate(`/projects/${project.id}`)}
                  onFavorite={() => toggleFavorite(project)}
                  onDuplicate={() => duplicate(project)}
                  onDelete={() => setDeleteTarget(project)}
                  onExport={() => exportArchive(project)}
                />
              ))}
            </div>
          )}
        </div>

        {projectsQuery.data && projectsQuery.data.pages > 1 ? (
          <div className="mt-8 flex items-center justify-center gap-3">
            <button
              className="icon-btn border border-white/10"
              disabled={page <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              <ChevronLeft size={16} />
            </button>
            <span className="text-xs text-ink-400">
              Page {projectsQuery.data.page} of {projectsQuery.data.pages}
            </span>
            <button
              className="icon-btn border border-white/10"
              disabled={page >= projectsQuery.data.pages}
              onClick={() => setPage((value) => value + 1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        ) : null}
      </main>

      <NewProjectModal open={newProjectOpen} onClose={() => setNewProjectOpen(false)} />
      <AccountModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete project"
        description={`"${deleteTarget?.name}" and all its files will be permanently removed.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={confirmDelete}>
              Delete project
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-300">
          This action cannot be undone. Collaborators will lose access immediately and open editor sessions will be
          closed.
        </p>
      </Modal>
    </div>
  );
}
