import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Github } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { Button } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../store/auth';

const GITHUB_ERRORS: Record<string, string> = {
  github_not_configured: 'GitHub sign-in is not configured on this server.',
  github_denied: 'GitHub authorization was cancelled.',
  github_state: 'The authorization session has expired, please try again.',
  github_failed: 'Unable to complete GitHub sign-in.',
};

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTo = searchParams.get('redirect');
  const [loginValue, setLoginValue] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const code = searchParams.get('error');
    if (code) {
      setError(GITHUB_ERRORS[code] ?? 'Sign-in failed, please try again.');
    }
    if (searchParams.get('reset') === '1') {
      setMessage('Password updated, sign in with the new credentials.');
    }
  }, [searchParams]);

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(loginValue.trim(), password);
      navigate(redirectTo || '/dashboard');
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Unable to sign in');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = () => {
    setLoginValue('demo@latex.studio');
    setPassword('Demo1234!');
    setError(null);
  };

  return (
    <AuthLayout>
      <div className="mb-8">
        <h1 className="text-2xl font-semibold text-white">Welcome back</h1>
        <p className="mt-1.5 text-sm text-ink-300">Sign in to continue working on your documents.</p>
      </div>

      {error ? (
        <div className="mb-4 rounded-xl border border-rose-500/20 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-200">
          {error}
        </div>
      ) : null}
      {message ? (
        <div className="mb-4 rounded-xl border border-accent-500/20 bg-accent-500/10 px-3.5 py-2.5 text-sm text-accent-200">
          {message}
        </div>
      ) : null}

      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label">Email or username</label>
          <input
            className="field"
            value={loginValue}
            onChange={(event) => setLoginValue(event.target.value)}
            placeholder="author@example.com"
            autoComplete="username"
            required
          />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <label className="label">Password</label>
            <Link to="/forgot-password" className="mb-1.5 text-xs text-ink-400 transition hover:text-accent-300">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              className="field pr-11"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              required
            />
            <button
              type="button"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-ink-400 hover:text-white"
              onClick={() => setShowPassword((value) => !value)}
              tabIndex={-1}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <Button type="submit" className="w-full" loading={loading}>
          Sign in <ArrowRight size={16} />
        </Button>
      </form>

      <div className="my-5 flex items-center gap-3 text-xs text-ink-500">
        <span className="h-px flex-1 bg-white/10" />
        or
        <span className="h-px flex-1 bg-white/10" />
      </div>

      <div className="space-y-2">
        <Button
          variant="outline"
          className="w-full"
          onClick={() => {
            window.location.href = api.auth.githubUrl();
          }}
        >
          <Github size={16} /> Continue with GitHub
        </Button>
        <button className="w-full text-center text-xs text-ink-500 transition hover:text-ink-300" onClick={fillDemo}>
          Use demo credentials (demo@latex.studio / Demo1234!)
        </button>
      </div>

      <p className="mt-8 text-center text-sm text-ink-400">
        New to LaTeX Studio?{' '}
        <Link
          to={redirectTo ? `/register?redirect=${encodeURIComponent(redirectTo)}` : '/register'}
          className="font-medium text-accent-300 hover:text-accent-200"
        >
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}
