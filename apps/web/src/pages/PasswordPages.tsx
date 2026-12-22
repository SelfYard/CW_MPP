import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { MailCheck, ShieldCheck } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { Button } from '../components/ui';
import { api, ApiError } from '../lib/api';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    try {
      await api.auth.forgotPassword(email.trim());
      setSent(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <div className="mb-7">
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-500/10 text-accent-300">
          <MailCheck size={20} />
        </div>
        <h1 className="text-2xl font-semibold text-white">Reset your password</h1>
        <p className="mt-1.5 text-sm text-ink-300">
          Enter the email address of your account. If it exists, we will send a reset link valid for one hour.
        </p>
      </div>

      {sent ? (
        <div className="rounded-xl border border-accent-500/20 bg-accent-500/10 px-4 py-3 text-sm text-accent-200">
          Check your inbox. In the local Docker environment letters are captured by MailHog on port 8025.
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="label">Email</label>
            <input
              className="field"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="author@example.com"
              required
            />
          </div>
          <Button type="submit" className="w-full" loading={loading}>
            Send reset link
          </Button>
        </form>
      )}

      <p className="mt-8 text-center text-sm text-ink-400">
        <Link to="/login" className="text-accent-300 hover:text-accent-200">
          Back to sign in
        </Link>
      </p>
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await api.auth.resetPassword({ token, password });
      navigate('/login?reset=1');
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Unable to reset the password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <div className="mb-7">
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-500/10 text-accent-300">
          <ShieldCheck size={20} />
        </div>
        <h1 className="text-2xl font-semibold text-white">Choose a new password</h1>
        <p className="mt-1.5 text-sm text-ink-300">Use at least 8 characters with letters and digits.</p>
      </div>

      {!token ? (
        <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          The reset link is incomplete. Request a new one from the sign-in page.
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {error ? (
            <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-200">
              {error}
            </div>
          ) : null}
          <div>
            <label className="label">New password</label>
            <input
              className="field"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              required
            />
          </div>
          <div>
            <label className="label">Confirm password</label>
            <input
              className="field"
              type="password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              autoComplete="new-password"
              required
            />
          </div>
          <Button type="submit" className="w-full" loading={loading}>
            Set new password
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [state, setState] = useState<'loading' | 'success' | 'error'>('loading');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) {
      setState('error');
      setError('The verification link is invalid.');
      return;
    }
    api.auth
      .verifyEmail(token)
      .then(() => setState('success'))
      .catch((requestError) => {
        setState('error');
        setError(requestError instanceof ApiError ? requestError.message : 'Unable to verify the email');
      });
  }, [token]);

  return (
    <AuthLayout>
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-500/10 text-accent-300">
          <MailCheck size={22} />
        </div>
        <h1 className="text-2xl font-semibold text-white">
          {state === 'loading' ? 'Verifying email' : state === 'success' ? 'Email confirmed' : 'Verification failed'}
        </h1>
        <p className="mt-2 text-sm text-ink-300">
          {state === 'loading'
            ? 'Please wait a moment.'
            : state === 'success'
              ? 'Your email address is now verified. You can close this page.'
              : error}
        </p>
        <Link to="/dashboard" className="btn-primary mt-6 w-full">
          Go to dashboard
        </Link>
      </div>
    </AuthLayout>
  );
}
