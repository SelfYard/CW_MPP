import { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { setStoredAuth } from '../lib/api';
import { api } from '../lib/api';
import { useAuth } from '../store/auth';
import { Spinner } from '../components/ui';

export function AuthCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { applyAuth } = useAuth();
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) {
      return;
    }
    handled.current = true;

    const accessToken = params.get('accessToken');
    const refreshToken = params.get('refreshToken');

    if (!accessToken || !refreshToken) {
      navigate('/login?error=github_failed', { replace: true });
      return;
    }

    (async () => {
      try {
        setStoredAuth({ accessToken, refreshToken, user: {} as never });
        const user = await api.auth.me();
        applyAuth({ accessToken, refreshToken, user, expiresIn: 0 });
        navigate('/dashboard', { replace: true });
      } catch {
        navigate('/login?error=github_failed', { replace: true });
      }
    })();
  }, [applyAuth, navigate, params]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-ink-950 text-ink-300">
      <div className="flex items-center gap-3 text-sm">
        <Spinner /> Completing sign-in...
      </div>
    </div>
  );
}
