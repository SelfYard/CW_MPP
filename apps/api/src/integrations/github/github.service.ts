import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { File } from '@prisma/client';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { decryptSecret } from '../../common/utils/crypto';
import { NotificationsService } from '../../notifications/notifications.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ExportToGithubDto } from './github.dto';

interface GithubRepo {
  html_url: string;
  full_name: string;
}

interface GithubBlob {
  sha: string;
}

interface GithubTree {
  sha: string;
}

interface GithubCommit {
  sha: string;
}

@Injectable()
export class GithubService {
  private readonly logger = new Logger(GithubService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly notifications: NotificationsService,
  ) {}

  async status(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { githubId: true, githubLogin: true },
    });

    return {
      configured: Boolean(this.config.get('GITHUB_CLIENT_ID') && this.config.get('GITHUB_CLIENT_SECRET')),
      connected: Boolean(user?.githubId),
      login: user?.githubLogin ?? null,
    };
  }

  async disconnect(userId: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { githubId: null, githubLogin: null, githubToken: null },
    });
    return { connected: false };
  }

  async exportProject(userId: string, dto: ExportToGithubDto) {
    const membership = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: dto.projectId, userId } },
      include: { project: { include: { files: true } } },
    });
    if (!membership) {
      throw new NotFoundException('Project not found');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { githubToken: true, githubLogin: true, email: true },
    });
    if (!user?.githubToken || !user.githubLogin) {
      throw new BadRequestException('Connect a GitHub account before exporting a project');
    }

    const token = decryptSecret(user.githubToken, this.encryptionKey);
    const project = membership.project;
    const repository = dto.repository ?? this.slug(project.name);

    const blobs = await this.collectFiles(project.files);
    if (blobs.length === 0) {
      throw new BadRequestException('The project does not contain any files');
    }

    const existing = await fetch(`https://api.github.com/repos/${user.githubLogin}/${repository}`, {
      headers: this.headers(token),
    });
    if (existing.ok) {
      throw new ConflictException(`Repository "${repository}" already exists, choose another name`);
    }

    const repo = await this.api<GithubRepo>(token, '/user/repos', {
      method: 'POST',
      body: JSON.stringify({
        name: repository,
        description: dto.description ?? project.description ?? 'LaTeX document',
        private: dto.private ?? true,
        auto_init: false,
      }),
    });

    const treeItems = [];
    for (const blob of blobs) {
      const created = await this.api<GithubBlob>(token, `/repos/${user.githubLogin}/${repository}/git/blobs`, {
        method: 'POST',
        body: JSON.stringify({ content: blob.content, encoding: 'base64' }),
      });
      treeItems.push({ path: blob.path, mode: '100644', type: 'blob', sha: created.sha });
    }

    const tree = await this.api<GithubTree>(token, `/repos/${user.githubLogin}/${repository}/git/trees`, {
      method: 'POST',
      body: JSON.stringify({ tree: treeItems }),
    });

    const commit = await this.api<GithubCommit>(token, `/repos/${user.githubLogin}/${repository}/git/commits`, {
      method: 'POST',
      body: JSON.stringify({
        message: 'Initial commit from LaTeX Studio',
        tree: tree.sha,
      }),
    });

    await this.api(token, `/repos/${user.githubLogin}/${repository}/git/refs`, {
      method: 'POST',
      body: JSON.stringify({ ref: 'refs/heads/main', sha: commit.sha }),
    });

    await this.notifications.create({
      userId,
      type: 'SYSTEM',
      title: `Project "${project.name}" exported to GitHub`,
      body: `${blobs.length} files pushed to ${repo.full_name}`,
      link: repo.html_url,
    });

    this.logger.log(`Project ${project.id} exported to ${repo.full_name}`);
    return {
      url: repo.html_url,
      repository: repo.full_name,
      branch: 'main',
      files: blobs.length,
      commit: commit.sha.slice(0, 7),
    };
  }

  private async collectFiles(files: File[]) {
    const byId = new Map(files.map((file) => [file.id, file]));
    const entries = files.filter((file) => file.type === 'FILE');
    const result: Array<{ path: string; content: string }> = [];
    let totalBytes = 0;

    for (const file of entries.slice(0, 150)) {
      const path = this.relativePath(file, byId);
      const buffer =
        file.storagePath && existsSync(file.storagePath)
          ? await readFile(file.storagePath)
          : Buffer.from(file.content ?? '', 'utf8');

      totalBytes += buffer.byteLength;
      if (totalBytes > 8 * 1024 * 1024) {
        throw new BadRequestException('The project is too large to export to GitHub');
      }

      result.push({ path, content: buffer.toString('base64') });
    }

    return result;
  }

  private async api<T>(token: string, path: string, init: RequestInit): Promise<T> {
    const response = await fetch(`https://api.github.com${path}`, {
      ...init,
      headers: { ...this.headers(token), 'Content-Type': 'application/json' },
    });

    if (!response.ok) {
      const body = await response.text();
      let message = body;
      try {
        message = (JSON.parse(body) as { message?: string }).message ?? body;
      } catch {
        message = body;
      }
      throw new BadGatewayException(`GitHub API error (${response.status}): ${message}`);
    }

    return (await response.json()) as T;
  }

  private headers(token: string) {
    return {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'latex-studio',
    };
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

  private slug(value: string): string {
    const base = value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 90);
    return base || 'latex-project';
  }

  private get encryptionKey(): string {
    const key = this.config.get<string>('ENCRYPTION_KEY');
    if (!key) {
      throw new BadRequestException('ENCRYPTION_KEY is not configured');
    }
    return key;
  }
}
