import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookMarked,
  Boxes,
  Check,
  FileText,
  Github,
  History,
  MonitorSmartphone,
  MousePointerClick,
  Terminal,
  Users,
  Zap,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { useAuth } from '../store/auth';

const FEATURES = [
  {
    icon: <Users size={19} />,
    title: 'Real-time co-editing',
    text: 'Yjs CRDT merges concurrent edits without conflicts, with remote carets and presence.',
  },
  {
    icon: <Terminal size={19} />,
    title: 'Server-side compilation',
    text: 'TeX Live runs on the server, so the browser never needs a local LaTeX installation.',
  },
  {
    icon: <History size={19} />,
    title: 'Version history',
    text: 'Automatic snapshots every ten minutes and manual milestones with one-click restore.',
  },
  {
    icon: <BookMarked size={19} />,
    title: 'Citation lookup',
    text: 'Search CrossRef by title, author or DOI and insert ready BibTeX entries.',
  },
  {
    icon: <Github size={19} />,
    title: 'GitHub export',
    text: 'Push the whole project into a private repository with a single click.',
  },
  {
    icon: <MonitorSmartphone size={19} />,
    title: 'Adaptive workspace',
    text: 'Three-pane desktop layout that becomes a tabbed editor on phones and tablets.',
  },
];

const CODE = [
  { text: '\\documentclass[12pt]{article}', tone: 'text-accent-300' },
  { text: '\\usepackage{amsmath, booktabs}', tone: 'text-accent-300' },
  { text: '', tone: '' },
  { text: '\\begin{document}', tone: 'text-sky-300' },
  { text: '\\section{Wave optics}', tone: 'text-accent-300' },
  { text: 'The intensity is given by', tone: 'text-ink-200' },
  { text: '\\begin{equation}', tone: 'text-sky-300' },
  { text: '  I(\\theta) = I_0 \\left(\\frac{\\sin \\alpha}{\\alpha}\\right)^2', tone: 'text-amber-300' },
  { text: '\\end{equation}', tone: 'text-sky-300' },
  { text: '\\bibliography{references}', tone: 'text-violet-300' },
  { text: '\\end{document}', tone: 'text-sky-300' },
];

export function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-ink-950">
      <header className="sticky top-0 z-40 border-b border-white/5 bg-ink-950/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Logo />
          <nav className="hidden items-center gap-7 text-sm text-ink-300 md:flex">
            <a href="#features" className="transition hover:text-white">
              Features
            </a>
            <a href="#workspace" className="transition hover:text-white">
              Workspace
            </a>
            <a href="#stack" className="transition hover:text-white">
              Stack
            </a>
          </nav>
          <div className="flex items-center gap-2">
            {user ? (
              <Link to="/dashboard" className="btn-primary text-sm">
                Open dashboard <ArrowRight size={15} />
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn-ghost hidden text-sm sm:inline-flex">
                  Sign in
                </Link>
                <Link to="/register" className="btn-primary text-sm">
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div className="absolute inset-0 bg-grid opacity-90" />
          <div className="relative mx-auto grid max-w-6xl gap-12 px-5 pb-20 pt-16 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pt-24">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-accent-500/20 bg-accent-500/[0.07] px-3 py-1 text-xs text-accent-300">
                <span className="h-1.5 w-1.5 rounded-full bg-accent-400 live-dot" />
                Self-hosted collaborative LaTeX editor
              </div>
              <h1 className="text-4xl font-semibold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[3.05rem]">
                Write LaTeX together,
                <br />
                <span className="bg-gradient-to-r from-accent-300 to-sky-300 bg-clip-text text-transparent">
                  compile in real time.
                </span>
              </h1>
              <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-ink-300">
                LaTeX Studio combines an Overleaf-style workspace with a modern REST API: live co-editing, PDF
                preview, version history, citations and GitHub export — deployed with a single Docker Compose command.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link to={user ? '/dashboard' : '/register'} className="btn-primary px-5 py-2.5">
                  {user ? 'Open dashboard' : 'Start writing'} <ArrowRight size={16} />
                </Link>
                <Link to="/login" className="btn-outline px-5 py-2.5">
                  <MousePointerClick size={16} /> Try the demo account
                </Link>
              </div>

              <div className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-white/5 pt-6 text-sm">
                {[
                  ['9', 'course requirements covered'],
                  ['1', 'command to deploy'],
                  ['0', 'local TeX installs needed'],
                ].map(([value, label]) => (
                  <div key={label}>
                    <div className="text-xl font-semibold text-white">{value}</div>
                    <div className="mt-0.5 text-[11px] leading-tight text-ink-400">{label}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="relative">
              <div className="absolute -inset-6 rounded-[2rem] bg-accent-500/5 blur-2xl" />
              <div className="panel relative overflow-hidden">
                <div className="flex items-center gap-2 border-b border-white/5 px-4 py-2.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400/60" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/60" />
                  <span className="h-2.5 w-2.5 rounded-full bg-accent-400/60" />
                  <span className="ml-3 text-[11px] text-ink-400">wave-optics-report</span>
                  <span className="ml-auto flex items-center gap-1.5 text-[10px] text-accent-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-accent-400" /> 3 online
                  </span>
                </div>
                <div className="grid grid-cols-[110px_1fr]">
                  <div className="border-r border-white/5 p-2 text-[10px] text-ink-400">
                    {['main.tex', 'references.bib', 'chapters', '  introduction.tex', '  conclusion.tex', 'figures'].map(
                      (file, index) => (
                        <div
                          key={file}
                          className={`mb-0.5 truncate rounded px-1.5 py-1 ${index === 0 ? 'bg-accent-500/10 text-accent-200' : ''}`}
                        >
                          {file}
                        </div>
                      ),
                    )}
                  </div>
                  <div className="p-3">
                    <pre className="font-mono text-[9.5px] leading-[1.55]">
                      {CODE.map((line, index) => (
                        <div key={index} className="flex gap-2">
                          <span className="w-3 text-right text-ink-600">{index + 1}</span>
                          <span className={line.tone}>{line.text || ' '}</span>
                        </div>
                      ))}
                    </pre>
                  </div>
                </div>
                <div className="border-t border-white/5 p-3">
                  <div className="mx-auto w-[74%] rounded-sm bg-white px-4 py-3 shadow-2xl">
                    <div className="text-[7px] font-semibold text-ink-900">Wave Optics: Interference and Diffraction</div>
                    <div className="mt-1 text-[5.5px] text-ink-700">Demo Author · December 2026</div>
                    <div className="mt-2 h-1 w-full rounded bg-ink-200" />
                    <div className="mt-1 h-1 w-[88%] rounded bg-ink-200" />
                    <div className="mt-1 h-1 w-[64%] rounded bg-ink-200" />
                    <div className="mx-auto mt-2 w-[45%] text-center font-serif text-[8px] italic text-ink-900">
                      I(θ) = I₀ (sin α / α)²
                    </div>
                  </div>
                </div>
              </div>

              <div className="absolute -left-4 bottom-10 hidden rounded-xl border border-white/10 bg-ink-850/95 px-3 py-2 text-[11px] text-ink-200 shadow-xl backdrop-blur sm:flex sm:items-center sm:gap-2">
                <Zap size={13} className="text-accent-300" /> Compiled in 1.4 s
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="mx-auto max-w-6xl px-5 py-20">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-semibold text-white sm:text-3xl">Everything a LaTeX team needs</h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-400">
              The editor is built around a single idea: the document should live on your infrastructure while the
              experience feels as smooth as a hosted product.
            </p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <div key={feature.title} className="panel p-5 transition hover:border-white/15">
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-accent-500/10 text-accent-300">
                  {feature.icon}
                </div>
                <h3 className="text-sm font-semibold text-white">{feature.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-400">{feature.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="workspace" className="border-y border-white/5 bg-ink-900/30">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 lg:grid-cols-[1fr_1.1fr] lg:items-center">
            <div>
              <h2 className="text-2xl font-semibold text-white sm:text-3xl">A workspace that feels familiar</h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-400">
                A file explorer on the left, code in the middle and the compiled PDF on the right. On narrow screens the
                panes become tabs, so the editor stays usable on a phone.
              </p>
              <ul className="mt-6 space-y-3">
                {[
                  'Monaco editor with LaTeX syntax highlighting and command snippets',
                  'Cursor and selection sharing between collaborators',
                  'Clickable compiler errors jump straight to the source line',
                  'Keyboard-friendly menus and a mobile tab bar',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-ink-300">
                    <span className="mt-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-accent-500/15 text-accent-300">
                      <Check size={11} />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { icon: <FileText size={18} />, title: 'Explorer', text: 'Folders, uploads and rename operations with validation.' },
                { icon: <Users size={18} />, title: 'Collaboration', text: 'Presence, roles and instant notifications.' },
                { icon: <History size={18} />, title: 'Snapshots', text: 'Restore any version, every change is attributable.' },
                { icon: <Boxes size={18} />, title: 'Open API', text: 'Swagger docs for every REST endpoint.' },
              ].map((item) => (
                <div key={item.title} className="rounded-xl border border-white/5 bg-white/[0.02] p-4">
                  <div className="mb-2 text-accent-300">{item.icon}</div>
                  <div className="text-sm font-medium text-white">{item.title}</div>
                  <p className="mt-1 text-xs leading-relaxed text-ink-400">{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="stack" className="mx-auto max-w-6xl px-5 py-20">
          <div className="grid gap-8 lg:grid-cols-[1fr_1.2fr] lg:items-center">
            <div>
              <h2 className="text-2xl font-semibold text-white sm:text-3xl">Built on a production stack</h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-400">
                NestJS and PostgreSQL on the server, React and Monaco in the browser, Redis for sessions and rate
                limits, Socket.IO and Yjs for the real-time layer. Everything ships as a Docker Compose bundle.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                {['TypeScript', 'NestJS', 'Prisma', 'PostgreSQL', 'Redis', 'Socket.IO', 'Yjs', 'React', 'Vite', 'TeX Live'].map(
                  (item) => (
                    <span key={item} className="chip">
                      {item}
                    </span>
                  ),
                )}
              </div>
            </div>
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-ink-950">
              <div className="flex items-center gap-2 border-b border-white/5 px-4 py-2.5 text-[11px] text-ink-400">
                <Terminal size={13} /> terminal
              </div>
              <pre className="overflow-x-auto p-5 font-mono text-[12px] leading-relaxed text-ink-300">
                <span className="text-ink-500">$</span> git clone https://github.com/your-name/latex-studio.git{'\n'}
                <span className="text-ink-500">$</span> cd latex-studio{'\n'}
                <span className="text-ink-500">$</span> docker compose up --build{'\n\n'}
                <span className="text-accent-400">✓</span> postgres ready{'\n'}
                <span className="text-accent-400">✓</span> redis ready{'\n'}
                <span className="text-accent-400">✓</span> migrations applied{'\n'}
                <span className="text-accent-400">✓</span> api listening on :4000{'\n'}
                <span className="text-sky-300">→</span> open http://localhost:4000
              </pre>
            </div>
          </div>
        </section>

        <section className="border-t border-white/5 bg-gradient-to-b from-ink-900/40 to-ink-950">
          <div className="mx-auto max-w-3xl px-5 py-20 text-center">
            <h2 className="text-2xl font-semibold text-white sm:text-3xl">Ready to write your next paper?</h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-ink-400">
              Create an account, pick a template and share the link with your co-authors. The demo account is available
              on the sign-in page.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link to={user ? '/dashboard' : '/register'} className="btn-primary px-5 py-2.5">
                {user ? 'Open dashboard' : 'Create free account'} <ArrowRight size={16} />
              </Link>
              <Link to="/login" className="btn-outline px-5 py-2.5">
                Sign in
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/5">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 py-6 text-xs text-ink-500 sm:flex-row">
          <Logo compact />
          <span>Course project · Belarusian State University of Informatics and Radioelectronics · 2026</span>
        </div>
      </footer>
    </div>
  );
}
