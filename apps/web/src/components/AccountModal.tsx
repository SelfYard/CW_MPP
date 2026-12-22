import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Github, KeyRound, MailCheck, UserRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { useAuth } from '../store/auth';
import { Button, Field, Modal, Spinner } from './ui';

type Tab = 'profile' | 'security' | 'integrations';

export function AccountModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('profile');
  const [name, setName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (user && open) {
      setName(user.name);
      setAvatarUrl(user.avatarUrl ?? '');
    }
  }, [user, open]);

  const github = useQuery({
    queryKey: ['github-status'],
    queryFn: () => api.integrations.githubStatus(),
    enabled: open && tab === 'integrations',
  });

  if (!user) {
    return null;
  }

  const saveProfile = async () => {
    setSavingProfile(true);
    try {
      await api.users.updateProfile({ name: name.trim(), avatarUrl: avatarUrl.trim() || undefined });
      await refreshUser();
      toast.success('Profile updated');
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async () => {
    setChangingPassword(true);
    try {
      await api.auth.changePassword({ currentPassword, newPassword });
      toast.success('Password changed, please sign in again');
      await logout();
      onClose();
      navigate('/login');
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setChangingPassword(false);
    }
  };

  const tabs: Array<{ id: Tab; label: string; icon: React.ReactNode }> = [
    { id: 'profile', label: 'Profile', icon: <UserRound size={15} /> },
    { id: 'security', label: 'Security', icon: <KeyRound size={15} /> },
    { id: 'integrations', label: 'Integrations', icon: <Github size={15} /> },
  ];

  return (
    <Modal open={open} onClose={onClose} title="Account settings" description="Manage your profile and connected services." width="max-w-2xl">
      <div className="mb-6 flex gap-1 rounded-xl border border-white/5 bg-ink-900/60 p-1">
        {tabs.map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={cn(
              'flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm transition',
              tab === item.id ? 'bg-white/[0.07] text-white' : 'text-ink-300 hover:text-white',
            )}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'profile' ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Display name">
              <input className="field" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} />
            </Field>
            <Field label="Username">
              <input className="field opacity-60" value={user.username} disabled />
            </Field>
          </div>
          <Field label="Avatar URL" hint="Direct link to a PNG or JPEG image.">
            <input
              className="field"
              value={avatarUrl}
              onChange={(event) => setAvatarUrl(event.target.value)}
              placeholder="https://example.com/avatar.png"
            />
          </Field>
          <Field label="Email">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input className="field" value={user.email} disabled />
              {user.emailVerified ? (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-accent-500/20 bg-accent-500/10 px-3 text-xs text-accent-300">
                  <MailCheck size={14} /> Verified
                </span>
              ) : (
                <Button
                  variant="outline"
                  loading={resending}
                  onClick={async () => {
                    setResending(true);
                    try {
                      await api.auth.resendVerification();
                      toast.success('Verification email sent');
                    } catch (error) {
                      toast.error((error as Error).message);
                    } finally {
                      setResending(false);
                    }
                  }}
                >
                  Verify
                </Button>
              )}
            </div>
          </Field>
          <div className="flex justify-end pt-2">
            <Button loading={savingProfile} onClick={saveProfile}>
              Save changes
            </Button>
          </div>
        </div>
      ) : null}

      {tab === 'security' ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-white/5 bg-white/[0.02] p-4 text-sm text-ink-300">
            Changing the password signs out every active session, including this one.
          </div>
          <Field label="Current password">
            <input
              type="password"
              className="field"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
            />
          </Field>
          <Field label="New password" hint="At least 8 characters with letters and digits.">
            <input
              type="password"
              className="field"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
            />
          </Field>
          <div className="flex justify-end pt-2">
            <Button
              loading={changingPassword}
              disabled={!currentPassword || newPassword.length < 8}
              onClick={changePassword}
            >
              Update password
            </Button>
          </div>
        </div>
      ) : null}

      {tab === 'integrations' ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-white/5 bg-white/[0.02] p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/5 text-white">
                  <Github size={20} />
                </span>
                <div>
                  <div className="font-medium text-white">GitHub</div>
                  <p className="mt-1 max-w-sm text-sm text-ink-300">
                    Sign in with GitHub and push projects directly into a repository.
                  </p>
                  {github.isLoading ? (
                    <div className="mt-2 text-xs text-ink-400">
                      <Spinner className="inline" /> Checking connection...
                    </div>
                  ) : github.data?.connected ? (
                    <div className="mt-2 text-xs text-accent-300">Connected as @{github.data.login}</div>
                  ) : (
                    <div className="mt-2 text-xs text-ink-400">Not connected</div>
                  )}
                </div>
              </div>
              {github.data?.connected ? (
                <Button
                  variant="outline"
                  onClick={async () => {
                    await api.integrations.githubDisconnect();
                    queryClient.invalidateQueries({ queryKey: ['github-status'] });
                    await refreshUser();
                    toast.success('GitHub account disconnected');
                  }}
                >
                  Disconnect
                </Button>
              ) : (
                <Button
                  onClick={() => {
                    if (!github.data?.configured) {
                      toast.error('GitHub OAuth is not configured in .env');
                      return;
                    }
                    window.location.href = api.auth.githubUrl();
                  }}
                >
                  Connect
                </Button>
              )}
            </div>
            {github.data && !github.data.configured ? (
              <p className="mt-3 rounded-lg bg-amber-400/5 px-3 py-2 text-xs text-amber-200/80">
                Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET to enable OAuth sign-in.
              </p>
            ) : null}
          </div>

          <div className="rounded-xl border border-white/5 bg-white/[0.02] p-4">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/5 text-white">
                <MailCheck size={20} />
              </span>
              <div>
                <div className="font-medium text-white">Email delivery</div>
                <p className="mt-1 max-w-md text-sm text-ink-300">
                  Verification and invitation emails are sent through SMTP. In the Docker setup they are captured by
                  MailHog at{' '}
                  <a className="text-accent-300 hover:underline" href="http://localhost:8025" target="_blank" rel="noreferrer">
                    localhost:8025
                  </a>
                  .
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
