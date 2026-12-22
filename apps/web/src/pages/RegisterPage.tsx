import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { Button } from '../components/ui';
import { ApiError } from '../lib/api';
import { useAuth } from '../store/auth';

export function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTo = searchParams.get('redirect');
  const [form, setForm] = useState({ name: '', username: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const update = (field: keyof typeof form, value: string) => setForm((current) => ({ ...current, [field]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!/^[a-zA-Z0-9_]{3,24}$/.test(form.username)) {
      setError('Username must be 3-24 characters: letters, digits and underscores.');
      return;
    }
    if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) {
      setError('Password must be at least 8 characters and contain a letter and a digit.');
      return;
    }
    if (form.password !== form.confirm) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await register({
        email: form.email.trim(),
        username: form.username.trim().toLowerCase(),
        name: form.name.trim() || undefined,
        password: form.password,
      });
      navigate(redirectTo || '/dashboard');
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Unable to create an account');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <div className="mb-7">
        <h1 className="text-2xl font-semibold text-white">Create your workspace</h1>
        <p className="mt-1.5 text-sm text-ink-300">Start writing and collaborating in a couple of seconds.</p>
      </div>

      {error ? (
        <div className="mb-4 rounded-xl border border-rose-500/20 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-200">
          {error}
        </div>
      ) : null}

      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Full name</label>
            <input className="field" value={form.name} onChange={(event) => update('name', event.target.value)} placeholder="Denis Yarokhovich" />
          </div>
          <div>
            <label className="label">Username</label>
            <input
              className="field"
              value={form.username}
              onChange={(event) => update('username', event.target.value)}
              placeholder="author"
              autoComplete="username"
              required
            />
          </div>
        </div>
        <div>
          <label className="label">Email</label>
          <input
            className="field"
            type="email"
            value={form.email}
            onChange={(event) => update('email', event.target.value)}
            placeholder="author@example.com"
            autoComplete="email"
            required
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Password</label>
            <input
              className="field"
              type="password"
              value={form.password}
              onChange={(event) => update('password', event.target.value)}
              autoComplete="new-password"
              required
            />
          </div>
          <div>
            <label className="label">Confirm password</label>
            <input
              className="field"
              type="password"
              value={form.confirm}
              onChange={(event) => update('confirm', event.target.value)}
              autoComplete="new-password"
              required
            />
          </div>
        </div>

        <Button type="submit" className="w-full" loading={loading}>
          Create account <ArrowRight size={16} />
        </Button>
      </form>

      <p className="mt-6 text-xs leading-relaxed text-ink-500">
        By creating an account you agree to keep your documents appropriate for an academic environment. Passwords are
        hashed with bcrypt and never stored in plain text.
      </p>

      <p className="mt-6 text-center text-sm text-ink-400">
        Already have an account?{' '}
        <Link
          to={redirectTo ? `/login?redirect=${encodeURIComponent(redirectTo)}` : '/login'}
          className="font-medium text-accent-300 hover:text-accent-200"
        >
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
