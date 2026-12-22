import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  Download,
  FileWarning,
  Loader2,
  Maximize2,
  Minus,
  Plus,
  RefreshCw,
  ScrollText,
  XCircle,
} from 'lucide-react';
import { fetchBlob } from '../lib/api';
import type { CompileError, CompileResult } from '../lib/types';
import { cn } from '../lib/utils';
import { EmptyState } from '../components/ui';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

function PdfPage({ pdf, pageNumber, scale }: { pdf: PDFDocumentProxy; pageNumber: number; scale: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    let task: { cancel: () => void } | null = null;

    (async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled) {
          return;
        }
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) {
          return;
        }
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        const context = canvas.getContext('2d');
        if (!context) {
          return;
        }
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        const renderTask = page.render({ canvasContext: context, viewport });
        task = renderTask;
        await renderTask.promise.catch(() => undefined);
      } catch {
      }
    })();

    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdf, pageNumber, scale]);

  return <canvas ref={canvasRef} className="pdf-canvas mx-auto mb-4 rounded-sm bg-white" />;
}

export function PdfViewer({
  pdfUrl,
  compiling,
  onCompile,
}: {
  pdfUrl: string | null;
  compiling: boolean;
  onCompile: () => void;
}) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [pages, setPages] = useState(0);
  const [scale, setScale] = useState(1.1);
  const [baseWidth, setBaseWidth] = useState(595);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  useEffect(() => {
    if (!pdfUrl) {
      setPdf(null);
      setPages(0);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);

    (async () => {
      try {
        const blob = await fetchBlob(pdfUrl.replace(/^\/api/, ''));
        const data = await blob.arrayBuffer();
        const document = await pdfjsLib.getDocument({ data: new Uint8Array(data) }).promise;
        if (cancelled) {
          document.destroy();
          return;
        }
        setPdf(document);
        setPages(document.numPages);
        setCurrentPage(1);
        const firstPage = await document.getPage(1);
        const viewport = firstPage.getViewport({ scale: 1 });
        setBaseWidth(viewport.width);
      } catch {
        if (!cancelled) {
          setError('Unable to load the compiled PDF');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdfUrl]);

  useEffect(() => {
    return () => {
      pdf?.destroy();
    };
  }, [pdf]);

  const fitWidth = useCallback(() => {
    const width = containerRef.current?.clientWidth ?? 0;
    if (width > 0 && baseWidth > 0) {
      setScale(Math.max(0.4, Math.min(2.5, (width - 48) / baseWidth)));
    }
  }, [baseWidth]);

  useEffect(() => {
    if (!pdf || !containerRef.current) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .map((entry) => Number((entry.target as HTMLElement).dataset.page))
          .filter(Boolean);
        if (visible.length > 0) {
          setCurrentPage(Math.min(...visible));
        }
      },
      { root: containerRef.current, threshold: 0.25 },
    );

    pageRefs.current.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [pdf, pages, scale]);

  const scrollToPage = (page: number) => {
    const target = pageRefs.current.get(page);
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (!pdfUrl && !compiling) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <EmptyState
          icon={<ScrollText size={22} />}
          title="No PDF yet"
          description="Compile the project to render the document with TeX Live on the server."
          action={
            <button className="btn-primary" onClick={onCompile}>
              <RefreshCw size={15} /> Compile document
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-white/5 px-3 py-2">
        <div className="flex items-center gap-1">
          <button className="icon-btn h-8 w-8" onClick={() => scrollToPage(Math.max(1, currentPage - 1))} disabled={currentPage <= 1}>
            <ChevronLeft size={15} />
          </button>
          <span className="min-w-[54px] text-center text-xs text-ink-300">
            {pages > 0 ? `${currentPage} / ${pages}` : '-'}
          </span>
          <button
            className="icon-btn h-8 w-8"
            onClick={() => scrollToPage(Math.min(pages, currentPage + 1))}
            disabled={currentPage >= pages}
          >
            <ChevronRight size={15} />
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button className="icon-btn h-8 w-8" onClick={() => setScale((value) => Math.max(0.4, value - 0.15))}>
            <Minus size={15} />
          </button>
          <span className="min-w-[46px] text-center text-xs text-ink-300">{Math.round(scale * 100)}%</span>
          <button className="icon-btn h-8 w-8" onClick={() => setScale((value) => Math.min(2.5, value + 0.15))}>
            <Plus size={15} />
          </button>
          <button className="icon-btn h-8 w-8" title="Fit width" onClick={fitWidth}>
            <Maximize2 size={14} />
          </button>
        </div>
      </div>

      <div ref={containerRef} className="relative flex-1 overflow-auto bg-ink-900/40 px-3 py-4">
        {loading || compiling ? (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-ink-900/60 backdrop-blur-[1px]">
            <div className="flex items-center gap-2 rounded-full border border-white/10 bg-ink-900/90 px-4 py-2 text-xs text-ink-200">
              <Loader2 size={14} className="animate-spin text-accent-300" />
              {compiling ? 'Compiling with TeX Live...' : 'Rendering PDF...'}
            </div>
          </div>
        ) : null}

        {error ? (
          <div className="flex h-full items-center justify-center text-sm text-rose-300">{error}</div>
        ) : pdf ? (
          Array.from({ length: Math.min(pages, 60) }, (_, index) => index + 1).map((page) => (
            <div
              key={page}
              data-page={page}
              ref={(element) => {
                if (element) {
                  pageRefs.current.set(page, element);
                } else {
                  pageRefs.current.delete(page);
                }
              }}
            >
              <PdfPage pdf={pdf} pageNumber={page} scale={scale} />
            </div>
          ))
        ) : null}
      </div>
    </div>
  );
}

function ErrorRow({ error, onJump }: { error: CompileError; onJump: (error: CompileError) => void }) {
  return (
    <button
      onClick={() => onJump(error)}
      className="flex w-full items-start gap-2.5 border-b border-white/5 px-4 py-2.5 text-left transition hover:bg-white/[0.03]"
    >
      <XCircle size={15} className="mt-0.5 shrink-0 text-rose-400" />
      <span className="min-w-0">
        <span className="block text-xs leading-relaxed text-ink-200">{error.message}</span>
        {error.file || error.line ? (
          <span className="mt-0.5 block font-mono text-[11px] text-ink-500">
            {error.file || 'document'}
            {error.line ? `:${error.line}` : ''}
          </span>
        ) : null}
      </span>
    </button>
  );
}

export function LogsPanel({
  result,
  compiling,
  onJump,
}: {
  result: CompileResult | null;
  compiling: boolean;
  onJump: (error: CompileError) => void;
}) {
  const [copied, setCopied] = useState(false);

  const summary = useMemo(() => {
    if (compiling) {
      return { icon: <Loader2 size={15} className="animate-spin text-accent-300" />, text: 'Compilation in progress', tone: 'text-ink-200' };
    }
    if (!result) {
      return { icon: <FileWarning size={15} className="text-ink-400" />, text: 'No builds yet', tone: 'text-ink-300' };
    }
    if (result.ok) {
      return {
        icon: <CheckCircle2 size={15} className="text-accent-400" />,
        text: `Compiled successfully in ${(result.durationMs / 1000).toFixed(1)} s`,
        tone: 'text-accent-200',
      };
    }
    return {
      icon: <AlertTriangle size={15} className="text-amber-400" />,
      text: result.summary,
      tone: 'text-amber-200',
    };
  }, [result, compiling]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-white/5 px-4 py-2.5">
        <div className={cn('flex items-center gap-2 text-xs', summary.tone)}>
          {summary.icon}
          {summary.text}
        </div>
        {result?.log ? (
          <button
            className="flex items-center gap-1.5 text-[11px] text-ink-400 transition hover:text-white"
            onClick={async () => {
              await navigator.clipboard.writeText(result.log);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            <ClipboardCopy size={13} /> {copied ? 'Copied' : 'Copy log'}
          </button>
        ) : null}
      </div>

      <div className="flex-1 overflow-y-auto">
        {result && result.errors.length > 0 ? (
          <div>
            <div className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-ink-500">
              Problems ({result.errors.length})
            </div>
            {result.errors.map((error, index) => (
              <ErrorRow key={`${error.message}-${index}`} error={error} onJump={onJump} />
            ))}
          </div>
        ) : null}

        {result?.log ? (
          <div className="p-4">
            <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-ink-500">
              <ScrollText size={12} /> LaTeX log
              {result.warnings > 0 ? <span className="chip ml-1">{result.warnings} warnings</span> : null}
            </div>
            <pre className="whitespace-pre-wrap break-words rounded-xl bg-ink-950/70 p-3 font-mono text-[11px] leading-relaxed text-ink-300">
              {result.log}
            </pre>
          </div>
        ) : (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-ink-400">
            The compiler output will appear here.
          </div>
        )}
      </div>
    </div>
  );
}

export function PreviewPane({
  pdfUrl,
  compiling,
  result,
  tab,
  onTabChange,
  onCompile,
  onJump,
  onDownload,
}: {
  pdfUrl: string | null;
  compiling: boolean;
  result: CompileResult | null;
  tab: 'pdf' | 'logs';
  onTabChange: (tab: 'pdf' | 'logs') => void;
  onCompile: () => void;
  onJump: (error: CompileError) => void;
  onDownload: () => void;
}) {
  const problems = result?.errors.length ?? 0;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-white/5 px-2">
        <div className="flex items-center">
          <button
            onClick={() => onTabChange('pdf')}
            className={cn(
              'border-b-2 px-3 py-2.5 text-xs font-medium transition',
              tab === 'pdf' ? 'border-accent-400 text-white' : 'border-transparent text-ink-400 hover:text-white',
            )}
          >
            PDF preview
          </button>
          <button
            onClick={() => onTabChange('logs')}
            className={cn(
              'flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium transition',
              tab === 'logs' ? 'border-accent-400 text-white' : 'border-transparent text-ink-400 hover:text-white',
            )}
          >
            Compiler output
            {problems > 0 ? <span className="rounded-full bg-rose-500/20 px-1.5 text-[10px] text-rose-300">{problems}</span> : null}
          </button>
        </div>
        <button className="icon-btn mr-1 h-8 w-8" onClick={onDownload} title="Download PDF">
          <Download size={15} />
        </button>
      </div>

      <div className="min-h-0 flex-1">
        {tab === 'pdf' ? (
          <PdfViewer pdfUrl={pdfUrl} compiling={compiling} onCompile={onCompile} />
        ) : (
          <LogsPanel result={result} compiling={compiling} onJump={onJump} />
        )}
      </div>
    </div>
  );
}
