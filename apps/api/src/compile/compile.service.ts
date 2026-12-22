import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { File } from '@prisma/client';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, join } from 'node:path';
import { CollabGateway } from '../collab/collab.gateway';
import { buildPdfPath } from '../common/utils/storage';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';

export interface CompileError {
  file: string;
  line: number | null;
  message: string;
}

interface ProcessResult {
  stdout: string;
  stderr: string;
  code: number;
  timedOut: boolean;
  notInstalled: boolean;
}

@Injectable()
export class CompileService {
  private readonly logger = new Logger(CompileService.name);
  private readonly timeoutMs: number;
  private capabilitiesCache: { available: boolean; version: string | null; checkedAt: number } | null = null;
  private readonly locks = new Map<string, Promise<unknown>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: ProjectsService,
    private readonly gateway: CollabGateway,
    private readonly config: ConfigService,
  ) {
    this.timeoutMs = Number(this.config.get('COMPILE_TIMEOUT_MS') ?? 60000);
  }

  async capabilities() {
    if (this.capabilitiesCache && Date.now() - this.capabilitiesCache.checkedAt < 5 * 60 * 1000) {
      return this.capabilitiesCache;
    }

    const result = await this.run('latexmk', ['-v'], process.cwd(), 10000);
    const version = result.notInstalled ? null : (result.stdout.match(/Version\s+([\d.]+)/)?.[1] ?? null);
    this.capabilitiesCache = {
      available: !result.notInstalled && result.code === 0,
      version,
      checkedAt: Date.now(),
    };
    return this.capabilitiesCache;
  }

  async compile(userId: string, projectId: string) {
    const previous = this.locks.get(projectId) ?? Promise.resolve();
    const task = previous.catch(() => undefined).then(() => this.runCompile(userId, projectId));
    this.locks.set(projectId, task);
    try {
      return await task;
    } finally {
      if (this.locks.get(projectId) === task) {
        this.locks.delete(projectId);
      }
    }
  }

  private async runCompile(userId: string, projectId: string) {
    await this.projects.assertAccess(projectId, userId);

    const capabilities = await this.capabilities();
    if (!capabilities.available) {
      throw new BadRequestException('TeX Live (latexmk) is not installed on the server');
    }

    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: { files: true },
    });
    if (!project) {
      throw new NotFoundException('Project not found');
    }

    const byId = new Map(project.files.map((file) => [file.id, file]));
    const withPaths = project.files
      .filter((file) => file.type === 'FILE')
      .map((file) => ({ file, path: this.relativePath(file, byId) }));

    const main =
      withPaths.find((item) => item.path === project.mainFilePath) ??
      withPaths.find((item) => item.path === 'main.tex') ??
      withPaths.find((item) => extname(item.path) === '.tex');

    if (!main) {
      throw new BadRequestException('The project does not contain a LaTeX entry point (.tex file)');
    }

    const workDir = await mkdtemp(join(tmpdir(), 'latex-studio-'));
    const startedAt = Date.now();

    try {
      for (const item of withPaths) {
        const target = join(workDir, item.path);
        await mkdir(dirname(target), { recursive: true });
        if (item.file.storagePath && existsSync(item.file.storagePath)) {
          await copyFile(item.file.storagePath, target);
        } else {
          await writeFile(target, item.file.content ?? '', 'utf8');
        }
      }

      const args = ['-interaction=nonstopmode', '-halt-on-error', '-file-line-error', '-no-shell-escape'];
      if (project.compiler === 'xelatex') {
        args.push('-xelatex');
      } else if (project.compiler === 'lualatex') {
        args.push('-lualatex');
      } else {
        args.push('-pdf');
      }
      args.push(main.path);

      const result = await this.run('latexmk', args, workDir, this.timeoutMs);
      const durationMs = Date.now() - startedAt;
      const rawLog = [result.stdout, result.stderr].filter(Boolean).join('\n');
      const log = this.sanitizeLog(rawLog, workDir).split('\n').slice(-400).join('\n');
      const errors = this.parseErrors(log);

      const producedPdf = join(workDir, main.path.replace(/\.tex$/i, '.pdf'));
      let pdfUrl: string | null = null;

      if (existsSync(producedPdf)) {
        const target = buildPdfPath(projectId);
        await mkdir(dirname(target), { recursive: true });
        await copyFile(producedPdf, target);
        pdfUrl = `/api/projects/${projectId}/pdf?v=${Date.now()}`;
      }

      const ok = result.code === 0 && Boolean(pdfUrl);
      const summary = result.timedOut
        ? `Compilation exceeded the ${Math.round(this.timeoutMs / 1000)} s limit`
        : ok
          ? 'Compiled successfully'
          : 'Compilation failed';

      this.logger.log(`Compile ${projectId}: ${summary} in ${durationMs} ms`);
      this.gateway.emitProjectEvent(
        projectId,
        'project:compiled',
        { ok, durationMs, pdfUrl, userId },
        userId,
      );

      return {
        ok,
        summary,
        pdfUrl,
        mainFile: main.path,
        durationMs,
        errors,
        warnings: (log.match(/LaTeX Warning|Package \w+ Warning/g) ?? []).length,
        log,
      };
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  }

  async readPdf(userId: string, projectId: string) {
    await this.projects.assertAccess(projectId, userId);
    const path = buildPdfPath(projectId);
    if (!existsSync(path)) {
      throw new NotFoundException('The project has not been compiled yet');
    }
    const buffer = await readFile(path);
    return buffer;
  }

  private parseErrors(log: string): CompileError[] {
    const errors: CompileError[] = [];
    const seen = new Set<string>();
    const lines = log.split('\n');

    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      const match = line.match(/^(.+?\.(?:tex|sty|cls|bib)):(\d+):\s*(.+)$/);
      if (match) {
        const key = `${match[1]}:${match[2]}:${match[3]}`;
        if (!seen.has(key)) {
          seen.add(key);
          errors.push({ file: match[1], line: Number(match[2]), message: match[3].trim() });
        }
        continue;
      }

      if (line.startsWith('! ')) {
        const message = line.slice(2).trim();
        const context = lines[index + 1]?.match(/^l\.(\d+)/)?.[1];
        const key = `${message}:${context ?? ''}`;
        if (!seen.has(key)) {
          seen.add(key);
          errors.push({ file: '', line: context ? Number(context) : null, message });
        }
      }
    }

    return errors.slice(0, 50);
  }

  private sanitizeLog(log: string, workDir: string): string {
    return log.split(workDir).join('').replace(/\n{3,}/g, '\n\n');
  }

  private relativePath(file: File, byId: Map<string, File>): string {
    const segments = [file.name];
    let parentId = file.parentId;
    while (parentId) {
      const parent = byId.get(parentId);
      if (!parent) {
        break;
      }
      segments.unshift(parent.name);
      parentId = parent.parentId;
    }
    return segments.join('/');
  }

  private run(command: string, args: string[], cwd: string, timeout: number): Promise<ProcessResult> {
    return new Promise((resolve) => {
      execFile(
        command,
        args,
        {
          cwd,
          timeout,
          maxBuffer: 20 * 1024 * 1024,
          env: {
            ...process.env,
            HOME: cwd,
            TEXMFVAR: join(cwd, '.texmf-var'),
            TEXMFCONFIG: join(cwd, '.texmf-config'),
            openout_any: 'p',
            openin_any: 'r',
          },
        },
        (error, stdout, stderr) => {
          const errorCode = (error as NodeJS.ErrnoException | null)?.code;
          resolve({
            stdout: stdout?.toString() ?? '',
            stderr: stderr?.toString() ?? '',
            code: error ? (typeof errorCode === 'number' ? errorCode : 1) : 0,
            timedOut: Boolean((error as { killed?: boolean } | null)?.killed),
            notInstalled: errorCode === 'ENOENT',
          });
        },
      );
    });
  }
}
