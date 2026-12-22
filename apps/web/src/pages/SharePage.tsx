import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, FileText, Lock, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Logo } from '../components/Logo';
import { Avatar, Button, Spinner } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { timeAgo } from '../lib/utils';
import { useAuth } from '../store/auth';

export function SharePage() {
  const { token } = useParams<{ token: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const share = useQuery({
    queryKey: ['share', token],
    queryFn: () => api.projects.resolveShare(token as string),
    enabled: Boolean(token),
    retry: false,
  });

  const join = async () => {
    try {
      const result = await api.projects.joinShare(token as string);
      toast.success(result.joined ? 'You joined the project' : 'Opening the project');
      navigate(`/projects/${result.projectId}`);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : 'Unable to join the project');
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-ink-950 bg-grid">
      <header className="flex h-16 items-center justify-between px-5 sm:px-8">
        <Link to="/">
          <Logo />
        </Link>
        {user ? (
          <Link to="/dashboard" className="btn-ghost text-sm">
            Dashboard
          </Link>
        ) : (
          <div className="flex items-center gap-2">
            <Link to={`/login?redirect=/share/${token}`} className="btn-ghost text-sm">
              Sign in
            </Link>
            <Link to={`/register?redirect=/share/${token}`} className="btn-primary text-sm">
              Create account
            </Link>
          </div>
        )}
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        {share.isLoading ? (
          <Spinner className="h-6 w-6 text-accent-300" />
        ) : share.isError || !share.data ? (
          <div className="panel max-w-md p-8 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-300">
              <Lock size={22} />
            </div>
            <h1 className="text-lg font-semibold text-white">Link is not available</h1>
            <p className="mt-2 text-sm text-ink-400">
              The owner may have revoked this link or the project no longer exists.
            </p>
            <Link to="/" className="btn-outline mt-6">
              Back to home
            </Link>
          </div>
        ) : (
          <div className="panel w-full max-w-lg overflow-hidden">
            <div
              className="relative h-28"
              style={{ background: `linear-gradient(135deg, ${share.data.color}40, transparent 70%), #0e1420` }}
            >
              <div className="absolute inset-0 bg-grid opacity-40" />
              <div className="absolute bottom-4 left-6 flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-white/50">
                <FileText size={13} /> Shared LaTeX project
              </div>
            </div>
            <div className="p-6">
              <h1 className="text-xl font-semibold text-white">{share.data.name}</h1>
              {share.data.description ? (
                <p className="mt-1.5 text-sm leading-relaxed text-ink-300">{share.data.description}</p>
              ) : null}

              <div className="mt-5 flex flex-wrap items-center gap-4 text-xs text-ink-400">
                <span className="flex items-center gap-2">
                  <Avatar user={share.data.owner} size={24} />
                  {share.data.owner.name}
                </span>
                <span className="flex items-center gap-1.5">
                  <Users size={13} /> {share.data.filesCount} files
                </span>
                <span>updated {timeAgo(share.data.updatedAt)}</span>
              </div>

              <div className="mt-6 rounded-xl border border-white/5 bg-white/[0.02] px-4 py-3 text-xs text-ink-400">
                Access level:{' '}
                <span className="font-medium text-ink-200">
                  {share.data.role === 'EDITOR' ? 'can edit' : 'read only'}
                </span>
              </div>

              <div className="mt-6">
                {user ? (
                  <Button className="w-full" onClick={join}>
                    Open project <ArrowRight size={16} />
                  </Button>
                ) : (
                  <div className="space-y-2">
                    <Link to={`/login?redirect=/share/${token}`} className="btn-primary w-full">
                      Sign in to open <ArrowRight size={16} />
                    </Link>
                    <Link to={`/register?redirect=/share/${token}`} className="btn-outline w-full">
                      Create a free account
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
