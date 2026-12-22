import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { File, ProjectRole, Prisma, Project } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { copyFile, mkdir, rm } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { CollabGateway } from '../collab/collab.gateway';
import { AuthUser } from '../common/decorators/public.decorator';
import { buildFileTree } from '../common/utils/files';
import { publicUserSelect } from '../common/utils/serializers';
import { projectUploadDir, storageRoot } from '../common/utils/storage';
import { MailService } from '../mail/mail.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { projectTemplates } from '../templates/project-templates';
import {
  AddMemberDto,
  CreateProjectDto,
  ListProjectsDto,
  ShareLinkDto,
  UpdateMemberRoleDto,
  UpdateProjectDto,
} from './dto/projects.dto';

const ROLE_RANK: Record<ProjectRole, number> = { VIEWER: 1, EDITOR: 2, OWNER: 3 };

const projectListInclude = {
  owner: { select: publicUserSelect },
  members: {
    include: { user: { select: publicUserSelect } },
    orderBy: { createdAt: 'asc' },
  },
  _count: { select: { files: true } },
} satisfies Prisma.ProjectInclude;

type ProjectWithRelations = Prisma.ProjectGetPayload<{ include: typeof projectListInclude }>;

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly gateway: CollabGateway,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  async list(userId: string, dto: ListProjectsDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 12;
    const membershipFilter: Prisma.ProjectMemberWhereInput = { userId };

    if (dto.favorite) {
      membershipFilter.favorite = true;
    }
    if (dto.scope === 'owned') {
      membershipFilter.role = 'OWNER';
    }
    if (dto.scope === 'shared') {
      membershipFilter.role = { not: 'OWNER' };
    }

    const where: Prisma.ProjectWhereInput = {
      members: { some: membershipFilter },
      ...(dto.q
        ? {
            OR: [
              { name: { contains: dto.q, mode: 'insensitive' } },
              { description: { contains: dto.q, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(dto.tag ? { tags: { has: dto.tag } } : {}),
    };

    const orderBy = {
      [dto.sort ?? 'updatedAt']: dto.order ?? 'desc',
    } as Prisma.ProjectOrderByWithRelationInput;

    const [total, projects] = await this.prisma.$transaction([
      this.prisma.project.count({ where }),
      this.prisma.project.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        include: projectListInclude,
      }),
    ]);

    return {
      items: projects.map((project) => this.serializeSummary(project, userId)),
      total,
      page,
      pages: Math.ceil(total / limit),
    };
  }

  async create(userId: string, dto: CreateProjectDto) {
    const template = projectTemplates[dto.template ?? 'article'];
    const project = await this.prisma.project.create({
      data: {
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        color: dto.color ?? '#10b981',
        tags: this.normalizeTags(dto.tags),
        ownerId: userId,
        mainFilePath: 'main.tex',
        members: { create: { userId, role: 'OWNER' } },
      },
    });

    await this.materializeTemplate(project.id, userId, template.files);
    return this.get(userId, project.id);
  }

  async get(userId: string, projectId: string) {
    await this.assertAccess(projectId, userId);

    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: {
        ...projectListInclude,
        files: true,
      },
    });
    if (!project) {
      throw new NotFoundException('Project not found');
    }
    return this.serializeProject(project, userId);
  }

  async update(userId: string, projectId: string, dto: UpdateProjectDto) {
    await this.assertAccess(projectId, userId, 'OWNER');

    await this.prisma.project.update({
      where: { id: projectId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
        ...(dto.tags !== undefined ? { tags: this.normalizeTags(dto.tags) } : {}),
        ...(dto.color !== undefined ? { color: dto.color } : {}),
        ...(dto.compiler !== undefined ? { compiler: dto.compiler } : {}),
        ...(dto.mainFilePath !== undefined ? { mainFilePath: dto.mainFilePath } : {}),
        lastActivityAt: new Date(),
      },
    });

    this.gateway.emitProjectEvent(projectId, 'project:updated', {}, userId);
    return this.get(userId, projectId);
  }

  async remove(userId: string, projectId: string) {
    await this.assertAccess(projectId, userId, 'OWNER');
    await this.prisma.project.delete({ where: { id: projectId } });
    await rm(projectUploadDir(projectId), { recursive: true, force: true });
    await rm(join(storageRoot(), 'builds', `${projectId}.pdf`), { force: true });
    this.gateway.notifyProjectDeleted(projectId);
    return { deleted: true };
  }

  async duplicate(userId: string, projectId: string) {
    await this.assertAccess(projectId, userId);

    const source = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: { files: true },
    });
    if (!source) {
      throw new NotFoundException('Project not found');
    }

    const copy = await this.prisma.project.create({
      data: {
        name: `${source.name} (copy)`,
        description: source.description,
        color: source.color,
        compiler: source.compiler,
        tags: source.tags,
        mainFilePath: source.mainFilePath,
        ownerId: userId,
        members: { create: { userId, role: 'OWNER' } },
      },
    });

    await this.copyFiles(source.id, copy.id, userId);
    return this.get(userId, copy.id);
  }

  async setFavorite(userId: string, projectId: string, value: boolean) {
    const membership = await this.assertAccess(projectId, userId);
    await this.prisma.projectMember.update({
      where: { id: membership.id },
      data: { favorite: value },
    });
    return { favorite: value };
  }

  async addMember(projectId: string, actor: AuthUser, dto: AddMemberDto) {
    await this.assertAccess(projectId, actor.id, 'OWNER');

    const identifier = dto.identifier.trim().toLowerCase();
    const user = await this.prisma.user.findFirst({
      where: { OR: [{ email: identifier }, { username: identifier }] },
    });
    if (!user) {
      throw new NotFoundException('No user found with this username or email');
    }
    if (user.id === actor.id) {
      throw new BadRequestException('You are already the owner of this project');
    }

    const existing = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: user.id } },
    });
    if (existing) {
      throw new ConflictException('User is already a member of this project');
    }

    const role = dto.role ?? 'EDITOR';
    const member = await this.prisma.projectMember.create({
      data: { projectId, userId: user.id, role },
      include: { user: { select: publicUserSelect } },
    });

    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { name: true },
    });

    await this.notifications.create({
      userId: user.id,
      actorId: actor.id,
      type: 'PROJECT_INVITE',
      title: `${actor.name} invited you to ${project?.name ?? 'a project'}`,
      body: `Role: ${role.toLowerCase()}`,
      link: `/projects/${projectId}`,
    });

    await this.mail.sendProjectInvite(
      user.email,
      project?.name ?? 'a project',
      actor.name,
      role,
      `${this.appUrl}/projects/${projectId}`,
    );

    this.gateway.emitProjectEvent(projectId, 'members:changed', {}, actor.id);
    return { id: member.id, role: member.role, user: member.user };
  }

  async updateMemberRole(projectId: string, actor: AuthUser, memberId: string, dto: UpdateMemberRoleDto) {
    await this.assertAccess(projectId, actor.id, 'OWNER');

    const member = await this.prisma.projectMember.findFirst({
      where: { id: memberId, projectId },
      include: { user: { select: publicUserSelect } },
    });
    if (!member) {
      throw new NotFoundException('Membership not found');
    }
    if (member.role === 'OWNER') {
      throw new BadRequestException('The owner role cannot be changed');
    }

    const updated = await this.prisma.projectMember.update({
      where: { id: memberId },
      data: { role: dto.role },
      include: { user: { select: publicUserSelect } },
    });

    await this.notifications.create({
      userId: member.userId,
      actorId: actor.id,
      type: 'ROLE_CHANGED',
      title: `Your role has changed to ${dto.role.toLowerCase()}`,
      link: `/projects/${projectId}`,
    });

    this.gateway.emitProjectEvent(projectId, 'members:changed', {}, actor.id);
    return { id: updated.id, role: updated.role, user: updated.user };
  }

  async removeMember(projectId: string, actor: AuthUser, memberId: string) {
    await this.assertAccess(projectId, actor.id, 'OWNER');

    const member = await this.prisma.projectMember.findFirst({ where: { id: memberId, projectId } });
    if (!member) {
      throw new NotFoundException('Membership not found');
    }
    if (member.role === 'OWNER') {
      throw new BadRequestException('The owner cannot be removed');
    }

    await this.prisma.projectMember.delete({ where: { id: memberId } });
    this.gateway.emitProjectEvent(projectId, 'members:changed', {}, actor.id);
    return { removed: true };
  }

  async createShareLink(projectId: string, actor: AuthUser, dto: ShareLinkDto) {
    await this.assertAccess(projectId, actor.id, 'OWNER');
    const role = dto.role ?? 'VIEWER';
    const token = randomBytes(12).toString('base64url');

    await this.prisma.project.update({
      where: { id: projectId },
      data: { shareToken: token, shareRole: role },
    });

    return { token, role };
  }

  async revokeShareLink(projectId: string, actor: AuthUser) {
    await this.assertAccess(projectId, actor.id, 'OWNER');
    await this.prisma.project.update({
      where: { id: projectId },
      data: { shareToken: null },
    });
    return { revoked: true };
  }

  async getByShareToken(token: string) {
    const project = await this.prisma.project.findUnique({
      where: { shareToken: token },
      include: { owner: { select: publicUserSelect }, _count: { select: { files: true } } },
    });
    if (!project) {
      throw new NotFoundException('Shared project not found');
    }

    return {
      projectId: project.id,
      name: project.name,
      description: project.description,
      color: project.color,
      owner: project.owner,
      filesCount: project._count.files,
      role: project.shareRole,
      updatedAt: project.updatedAt,
    };
  }

  async joinByShareToken(userId: string, token: string) {
    const project = await this.prisma.project.findUnique({
      where: { shareToken: token },
      select: { id: true, name: true, shareRole: true, ownerId: true },
    });
    if (!project) {
      throw new NotFoundException('Shared project not found');
    }

    const existing = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: project.id, userId } },
    });
    if (existing) {
      return { projectId: project.id, joined: false, role: existing.role };
    }

    const membership = await this.prisma.projectMember.create({
      data: { projectId: project.id, userId, role: project.shareRole },
    });

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { name: true },
    });

    await this.notifications.create({
      userId: project.ownerId,
      actorId: userId,
      type: 'MEMBER_JOINED',
      title: `${user?.name ?? 'A new member'} joined ${project.name}`,
      link: `/projects/${project.id}`,
    });

    this.gateway.emitProjectEvent(project.id, 'members:changed', {}, userId);
    return { projectId: project.id, joined: true, role: membership.role };
  }

  async assertAccess(projectId: string, userId: string, minRole: ProjectRole = 'VIEWER') {
    const membership = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId } },
      include: { project: true },
    });

    if (!membership) {
      throw new NotFoundException('Project not found');
    }
    if (ROLE_RANK[membership.role] < ROLE_RANK[minRole]) {
      throw new ForbiddenException('You do not have enough permissions for this action');
    }
    return membership;
  }

  private serializeSummary(project: ProjectWithRelations, userId: string) {
    const membership = project.members.find((member) => member.userId === userId);
    return {
      id: project.id,
      name: project.name,
      description: project.description,
      color: project.color,
      tags: project.tags,
      compiler: project.compiler,
      mainFilePath: project.mainFilePath,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
      lastActivityAt: project.lastActivityAt,
      role: membership?.role ?? 'VIEWER',
      favorite: membership?.favorite ?? false,
      owner: project.owner,
      members: project.members.map((member) => ({
        id: member.id,
        role: member.role,
        user: member.user,
        joinedAt: member.createdAt,
      })),
      filesCount: project._count.files,
    };
  }

  private serializeProject(
    project: Project & {
      owner: { id: string; username: string; name: string; avatarUrl: string | null };
      members: Array<{
        id: string;
        role: ProjectRole;
        userId: string;
        favorite: boolean;
        createdAt: Date;
        user: { id: string; username: string; name: string; avatarUrl: string | null };
      }>;
      files: File[];
      _count: { files: number };
    },
    userId: string,
  ) {
    const membership = project.members.find((member) => member.userId === userId);
    const isOwner = membership?.role === 'OWNER';

    return {
      id: project.id,
      name: project.name,
      description: project.description,
      color: project.color,
      tags: project.tags,
      compiler: project.compiler,
      mainFilePath: project.mainFilePath,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
      lastActivityAt: project.lastActivityAt,
      role: membership?.role ?? 'VIEWER',
      favorite: membership?.favorite ?? false,
      owner: project.owner,
      members: project.members.map((member) => ({
        id: member.id,
        role: member.role,
        user: member.user,
        joinedAt: member.createdAt,
      })),
      files: buildFileTree(
        project.files.map((file) => ({
          id: file.id,
          projectId: file.projectId,
          parentId: file.parentId,
          name: file.name,
          type: file.type,
          size: file.size,
          mimeType: file.mimeType,
          updatedAt: file.updatedAt,
        })),
      ),
      permissions: {
        canEdit: membership ? ROLE_RANK[membership.role] >= ROLE_RANK.EDITOR : false,
        canManage: isOwner,
      },
      share: {
        enabled: Boolean(project.shareToken),
        token: isOwner ? project.shareToken : null,
        role: project.shareRole,
      },
    };
  }

  private normalizeTags(tags?: string[]): string[] {
    if (!tags) {
      return [];
    }
    return [...new Set(tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean))].slice(0, 8);
  }

  private async materializeTemplate(
    projectId: string,
    userId: string,
    files: Array<{ path: string; content: string }>,
  ) {
    const folderIds = new Map<string, string>();

    for (const file of files) {
      const segments = file.path.split('/');
      const fileName = segments.pop() ?? file.path;
      let parentId: string | null = null;
      let prefix = '';

      for (const folder of segments) {
        prefix = prefix ? `${prefix}/${folder}` : folder;
        let folderId: string | undefined = folderIds.get(prefix);
        if (!folderId) {
          const created: { id: string } = await this.prisma.file.create({
            data: {
              projectId,
              parentId,
              name: folder,
              type: 'FOLDER',
              createdById: userId,
            },
          });
          folderId = created.id;
          folderIds.set(prefix, folderId);
        }
        parentId = folderId ?? null;
      }

      await this.prisma.file.create({
        data: {
          projectId,
          parentId,
          name: fileName,
          type: 'FILE',
          content: file.content,
          size: Buffer.byteLength(file.content, 'utf8'),
          createdById: userId,
        },
      });
    }
  }

  private async copyFiles(sourceProjectId: string, targetProjectId: string, userId: string) {
    const files = await this.prisma.file.findMany({ where: { projectId: sourceProjectId } });
    const byParent = new Map<string | null, File[]>();
    for (const file of files) {
      const list = byParent.get(file.parentId) ?? [];
      list.push(file);
      byParent.set(file.parentId, list);
    }

    const copyLevel = async (parentId: string | null, newParentId: string | null) => {
      const children = byParent.get(parentId) ?? [];
      for (const child of children) {
        const created = await this.prisma.file.create({
          data: {
            projectId: targetProjectId,
            parentId: newParentId,
            name: child.name,
            type: child.type,
            content: child.content,
            size: child.size,
            mimeType: child.mimeType,
            createdById: userId,
          },
        });

        if (child.storagePath) {
          const directory = projectUploadDir(targetProjectId);
          await mkdir(directory, { recursive: true });
          const targetPath = join(directory, `${created.id}-${basename(child.storagePath)}`);
          await copyFile(child.storagePath, targetPath);
          await this.prisma.file.update({
            where: { id: created.id },
            data: { storagePath: targetPath },
          });
        }

        if (child.type === 'FOLDER') {
          await copyLevel(child.id, created.id);
        }
      }
    };

    await copyLevel(null, null);
  }

  private get appUrl(): string {
    return (this.config.get('APP_URL') ?? 'http://localhost:5173').replace(/\/$/, '');
  }
}
