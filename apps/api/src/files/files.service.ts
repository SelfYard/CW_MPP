import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { File, Prisma, ProjectRole } from '@prisma/client';
import archiver from 'archiver';
import { Response } from 'express';
import { randomUUID } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { CollabGateway } from '../collab/collab.gateway';
import { AuthUser } from '../common/decorators/public.decorator';
import { assertValidFileName, buildFileTree, mimeForFile } from '../common/utils/files';
import { projectUploadDir } from '../common/utils/storage';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { FileVersionsService } from '../versions/versions.service';
import { CreateFileDto, ListFilesDto, UpdateFileDto } from './dto/files.dto';

@Injectable()
export class FilesService {
  private readonly maxUploadBytes: number;
  private readonly maxContentBytes = 2_000_000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: ProjectsService,
    private readonly versions: FileVersionsService,
    private readonly notifications: NotificationsService,
    private readonly gateway: CollabGateway,
    private readonly config: ConfigService,
  ) {
    this.maxUploadBytes = Number(this.config.get('MAX_UPLOAD_MB') ?? 10) * 1024 * 1024;
  }

  async list(userId: string, projectId: string, query: ListFilesDto) {
    await this.projects.assertAccess(projectId, userId);
    const files = await this.prisma.file.findMany({ where: { projectId } });
    const filtered = query.q ? this.filterByQuery(files, query.q.trim()) : files;
    return buildFileTree(
      filtered.map((file) => ({
        id: file.id,
        projectId: file.projectId,
        parentId: file.parentId,
        name: file.name,
        type: file.type,
        size: file.size,
        mimeType: file.mimeType,
        updatedAt: file.updatedAt,
      })),
    );
  }

  async create(userId: string, projectId: string, dto: CreateFileDto) {
    await this.projects.assertAccess(projectId, userId, 'EDITOR');
    const name = assertValidFileName(dto.name);
    const parent = await this.assertParent(projectId, dto.parentId);
    await this.assertNameAvailable(projectId, parent?.id ?? null, name);

    const content = dto.type === 'FILE' ? dto.content ?? '' : null;
    const file = await this.prisma.file.create({
      data: {
        projectId,
        parentId: parent?.id ?? null,
        name,
        type: dto.type,
        content,
        size: content ? Buffer.byteLength(content, 'utf8') : 0,
        mimeType: dto.type === 'FILE' ? mimeForFile(name) : null,
        createdById: userId,
      },
    });

    await this.touch(projectId);
    this.gateway.emitProjectEvent(
      projectId,
      'file:created',
      { fileId: file.id, parentId: file.parentId, name: file.name, type: file.type },
      userId,
    );

    return this.serialize(file);
  }

  async get(userId: string, fileId: string) {
    const file = await this.assertFileAccess(userId, fileId);
    return {
      ...this.serialize(file),
      content: file.content,
      downloadUrl: file.storagePath ? `/api/files/${file.id}/download` : null,
    };
  }

  async update(userId: string, fileId: string, dto: UpdateFileDto) {
    const file = await this.assertFileAccess(userId, fileId, 'EDITOR');
    const data: Prisma.FileUncheckedUpdateInput = {};
    let renamed = false;
    let moved = false;

    if (dto.name !== undefined) {
      const name = assertValidFileName(dto.name);
      if (name !== file.name) {
        await this.assertNameAvailable(file.projectId, file.parentId, name, file.id);
        data.name = name;
        renamed = true;
      }
    }

    if (dto.parentId !== undefined) {
      const parent = await this.assertParent(file.projectId, dto.parentId);
      if (parent && parent.id === file.id) {
        throw new BadRequestException('A folder cannot be moved into itself');
      }
      if (parent) {
        await this.assertNotDescendant(file.id, parent.id);
      }
      await this.assertNameAvailable(
        file.projectId,
        parent?.id ?? null,
        (data.name as string | undefined) ?? file.name,
        file.id,
      );
      data.parentId = parent?.id ?? null;
      moved = true;
    }

    if (dto.content !== undefined) {
      if (file.type !== 'FILE') {
        throw new BadRequestException('Folders cannot store content');
      }
      const size = Buffer.byteLength(dto.content, 'utf8');
      if (size > this.maxContentBytes) {
        throw new PayloadTooLargeException('Document content is too large');
      }
      data.content = dto.content;
      data.size = size;
    }

    const updated = await this.prisma.file.update({ where: { id: fileId }, data });

    if (dto.content !== undefined) {
      await this.gateway.applyExternalContent(fileId, dto.content);
      await this.touch(file.projectId);
    }
    if (renamed || moved) {
      await this.touch(file.projectId);
      this.gateway.emitProjectEvent(
        file.projectId,
        'file:updated',
        { fileId, name: updated.name, parentId: updated.parentId },
        userId,
      );
    }

    return this.serialize(updated);
  }

  async remove(userId: string, fileId: string) {
    const file = await this.assertFileAccess(userId, fileId, 'EDITOR');
    const allFiles = await this.prisma.file.findMany({ where: { projectId: file.projectId } });
    const byId = new Map(allFiles.map((item) => [item.id, item]));

    const descendants: File[] = [];
    const collect = (parentId: string) => {
      for (const item of allFiles) {
        if (item.parentId === parentId) {
          descendants.push(item);
          collect(item.id);
        }
      }
    };
    collect(fileId);

    await this.prisma.file.delete({ where: { id: fileId } });

    for (const item of [file, ...descendants]) {
      if (item.storagePath && existsSync(item.storagePath)) {
        await rm(item.storagePath, { force: true });
      }
    }

    await this.touch(file.projectId);
    this.gateway.emitProjectEvent(
      file.projectId,
      'file:deleted',
      { fileId, parentId: file.parentId, name: file.name, descendants: descendants.map((item) => item.id) },
      userId,
    );

    return { deleted: true, fileId };
  }

  async upload(userId: string, projectId: string, file: Express.Multer.File | undefined, parentId?: string) {
    await this.projects.assertAccess(projectId, userId, 'EDITOR');
    if (!file) {
      throw new BadRequestException('File is required');
    }
    if (file.size > this.maxUploadBytes) {
      throw new PayloadTooLargeException(`File exceeds the ${Math.round(this.maxUploadBytes / 1024 / 1024)} MB limit`);
    }

    const parent = await this.assertParent(projectId, parentId);
    const originalName = assertValidFileName(file.originalname);
    const name = await this.uniqueName(projectId, parent?.id ?? null, originalName);

    const directory = projectUploadDir(projectId);
    await mkdir(directory, { recursive: true });
    const storagePath = join(directory, `${randomUUID()}${extname(name)}`);
    await writeFile(storagePath, file.buffer);

    const created = await this.prisma.file.create({
      data: {
        projectId,
        parentId: parent?.id ?? null,
        name,
        type: 'FILE',
        content: null,
        storagePath,
        mimeType: file.mimetype || mimeForFile(name),
        size: file.size,
        createdById: userId,
      },
    });

    await this.touch(projectId);
    this.gateway.emitProjectEvent(
      projectId,
      'file:created',
      { fileId: created.id, parentId: created.parentId, name: created.name, type: created.type },
      userId,
    );

    return this.serialize(created);
  }

  async download(userId: string, fileId: string, res: Response) {
    const file = await this.assertFileAccess(userId, fileId);
    const encodedName = encodeURIComponent(file.name);

    res.setHeader('Content-Type', file.mimeType ?? mimeForFile(file.name));
    res.setHeader('Content-Disposition', `attachment; filename="${encodedName}"; filename*=UTF-8''${encodedName}`);

    if (file.storagePath && existsSync(file.storagePath)) {
      return createReadStream(file.storagePath).pipe(res);
    }
    return res.send(Buffer.from(file.content ?? '', 'utf8'));
  }

  async archive(userId: string, projectId: string, res: Response) {
    const membership = await this.projects.assertAccess(projectId, userId);
    const files = await this.prisma.file.findMany({ where: { projectId } });
    const byId = new Map(files.map((file) => [file.id, file]));

    const archive = archiver('zip', { zlib: { level: 9 } });
    const fileName = encodeURIComponent(`${membership.project.name}.zip`);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);

    archive.on('error', (error) => res.destroy(error));
    archive.pipe(res);

    for (const file of files) {
      if (file.type !== 'FILE') {
        continue;
      }
      const path = this.relativePath(file, byId);
      if (file.storagePath && existsSync(file.storagePath)) {
        archive.file(file.storagePath, { name: path });
      } else {
        archive.append(file.content ?? '', { name: path });
      }
    }

    await archive.finalize();
  }

  async listVersions(userId: string, fileId: string) {
    await this.assertFileAccess(userId, fileId);
    return this.versions.list(fileId);
  }

  async createVersion(userId: string, fileId: string, label?: string) {
    const file = await this.assertFileAccess(userId, fileId, 'EDITOR');
    const version = await this.versions.create(fileId, file.content ?? '', userId, label ?? 'Manual save');
    if (!version) {
      throw new BadRequestException('Nothing has changed since the last version');
    }
    return version;
  }

  async getVersion(userId: string, fileId: string, versionId: string) {
    await this.assertFileAccess(userId, fileId);
    const version = await this.versions.get(fileId, versionId);
    return { id: version.id, content: version.content, label: version.label, createdAt: version.createdAt, size: version.size };
  }

  async restoreVersion(userId: string, fileId: string, versionId: string, actor: AuthUser) {
    const file = await this.assertFileAccess(userId, fileId, 'EDITOR');
    const version = await this.versions.get(fileId, versionId);

    if ((file.content ?? '') !== version.content) {
      await this.versions.create(fileId, file.content ?? '', userId, 'Before restore');
    }

    await this.gateway.replaceFileContent(fileId, version.content, userId, 'Restored version');

    await this.notifications.notifyMembers(file.projectId, userId, {
      actorId: userId,
      type: 'VERSION_RESTORED',
      title: `${actor.name} restored a version of ${file.name}`,
      link: `/projects/${file.projectId}`,
    });

    this.gateway.emitProjectEvent(
      file.projectId,
      'version:restored',
      { fileId, name: file.name },
      userId,
    );

    return { restored: true, content: version.content };
  }

  async assertFileAccess(userId: string, fileId: string, minRole: ProjectRole = 'VIEWER') {
    const file = await this.prisma.file.findUnique({ where: { id: fileId } });
    if (!file) {
      throw new NotFoundException('File not found');
    }
    await this.projects.assertAccess(file.projectId, userId, minRole);
    return file;
  }

  private async assertParent(projectId: string, parentId?: string | null) {
    if (!parentId) {
      return null;
    }
    const parent = await this.prisma.file.findUnique({ where: { id: parentId } });
    if (!parent || parent.projectId !== projectId) {
      throw new BadRequestException('Parent folder not found');
    }
    if (parent.type !== 'FOLDER') {
      throw new BadRequestException('Files can only be placed inside folders');
    }
    return parent;
  }

  private async assertNameAvailable(
    projectId: string,
    parentId: string | null,
    name: string,
    excludeId?: string,
  ) {
    const duplicate = await this.prisma.file.findFirst({
      where: {
        projectId,
        parentId,
        name: { equals: name, mode: 'insensitive' },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException('An item with this name already exists in the folder');
    }
  }

  private async assertNotDescendant(fileId: string, targetParentId: string) {
    let current: string | null = targetParentId;
    while (current) {
      if (current === fileId) {
        throw new BadRequestException('A folder cannot be moved into its own subfolder');
      }
      const parent: { parentId: string | null } | null = await this.prisma.file.findUnique({
        where: { id: current },
        select: { parentId: true },
      });
      current = parent?.parentId ?? null;
    }
  }

  private async uniqueName(projectId: string, parentId: string | null, name: string): Promise<string> {
    let candidate = name;
    let counter = 1;
    while (
      await this.prisma.file.findFirst({
        where: { projectId, parentId, name: { equals: candidate, mode: 'insensitive' } },
        select: { id: true },
      })
    ) {
      counter += 1;
      const extension = extname(name);
      const base = extension ? name.slice(0, -extension.length) : name;
      candidate = `${base} (${counter})${extension}`;
    }
    return candidate;
  }

  private filterByQuery(files: File[], query: string): File[] {
    const search = query.toLowerCase();
    const byId = new Map(files.map((file) => [file.id, file]));
    const keep = new Set<string>();

    for (const file of files) {
      if (!file.name.toLowerCase().includes(search)) {
        continue;
      }
      let current: File | undefined = file;
      while (current) {
        keep.add(current.id);
        current = current.parentId ? byId.get(current.parentId) : undefined;
      }
    }

    return files.filter((file) => keep.has(file.id));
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

  private async touch(projectId: string): Promise<void> {
    await this.prisma.project.update({
      where: { id: projectId },
      data: { lastActivityAt: new Date() },
    });
  }

  private serialize(file: File) {
    return {
      id: file.id,
      projectId: file.projectId,
      parentId: file.parentId,
      name: file.name,
      type: file.type,
      size: file.size,
      mimeType: file.mimeType,
      createdAt: file.createdAt,
      updatedAt: file.updatedAt,
    };
  }
}
