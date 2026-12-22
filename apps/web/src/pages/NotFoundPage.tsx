import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { Logo } from '../components/Logo';

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col bg-ink-950 bg-grid">
      <div className="p-6">
        <Link to="/">
          <Logo />
        </Link>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/5 text-ink-300">
          <Compass size={26} />
        </div>
        <h1 className="text-2xl font-semibold text-white">Page not found</h1>
        <p className="mt-2 max-w-sm text-sm text-ink-400">
          The page you are looking for does not exist or has been moved.
        </p>
        <Link to="/dashboard" className="btn-primary mt-6">
          Go to dashboard
        </Link>
      </div>
    </div>
  );
}
