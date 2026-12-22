import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from './Logo';

const CODE_LINES = [
  { text: '\\documentclass{article}', className: 'text-accent-300' },
  { text: '\\usepackage{amsmath}', className: 'text-accent-300' },
  { text: '', className: '' },
  { text: '\\begin{document}', className: 'text-sky-300' },
  { text: '  \\section{Introduction}', className: 'text-accent-300' },
  { text: '  The wave equation is', className: 'text-ink-200' },
  { text: '  \\begin{equation}', className: 'text-sky-300' },
  { text: '    \\nabla^2 E = \\frac{1}{c^2}', className: 'text-amber-300' },
  { text: '      \\frac{\\partial^2 E}{\\partial t^2}', className: 'text-amber-300' },
  { text: '  \\end{equation}', className: 'text-sky-300' },
  { text: '\\end{document}', className: 'text-sky-300' },
];

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <Link to="/" className="w-fit">
          <Logo />
        </Link>
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-[400px] py-8">{children}</div>
        </div>
        <p className="text-xs text-ink-500">© 2026 LaTeX Studio. Built for collaborative scientific writing.</p>
      </div>

      <div className="relative hidden overflow-hidden border-l border-white/5 bg-ink-900 lg:block">
        <div className="absolute inset-0 bg-grid opacity-80" />
        <div className="relative flex h-full flex-col justify-center px-16">
          <div className="mb-8 max-w-md">
            <h2 className="text-3xl font-semibold leading-tight text-white">
              Write LaTeX together,
              <br />
              compile in real time.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-ink-300">
              A self-hosted collaborative editor with CRDT synchronization, PDF preview, version history and
              reference lookup — no local TeX installation required.
            </p>
          </div>

          <div className="relative rounded-2xl border border-white/10 bg-ink-950/80 p-5 shadow-2xl">
            <div className="mb-4 flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400/70" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
              <span className="h-2.5 w-2.5 rounded-full bg-accent-400/70" />
              <span className="ml-3 font-mono text-[11px] text-ink-400">main.tex</span>
              <span className="ml-auto flex items-center gap-1.5 text-[11px] text-accent-300">
                <span className="h-1.5 w-1.5 rounded-full bg-accent-400 live-dot" />
                live
              </span>
            </div>
            <pre className="overflow-hidden font-mono text-[12px] leading-6">
              {CODE_LINES.map((line, index) => (
                <div key={index} className="flex gap-4">
                  <span className="w-4 select-none text-right text-ink-600">{index + 1}</span>
                  <span className={line.className}>{line.text || ' '}</span>
                </div>
              ))}
            </pre>
          </div>

          <div className="mt-8 grid grid-cols-3 gap-3 text-xs">
            {[
              ['Real-time', 'Yjs CRDT'],
              ['Server-side', 'TeX Live'],
              ['Open API', 'Swagger'],
            ].map(([title, subtitle]) => (
              <div key={title} className="rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2.5">
                <div className="font-medium text-ink-100">{title}</div>
                <div className="text-ink-400">{subtitle}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
