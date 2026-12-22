import { Injectable, NotFoundException } from '@nestjs/common';
import { publicUserSelect } from '../common/utils/serializers';
import { PrismaService } from '../prisma/prisma.service';

const VERSIONS_TO_KEEP = 40;

@Injectable()
export class FileVersionsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(fileId: string, content: string, userId: string | null, label?: string) {
    const latest = await this.prisma.fileVersion.findFirst({
      where: { fileId },
      orderBy: { createdAt: 'desc' },
      select: { content: true },
    });

    if (latest && latest.content === content) {
      return null;
    }

    const version = await this.prisma.fileVersion.create({
      data: {
        fileId,
        content,
        size: Buffer.byteLength(content, 'utf8'),
        label: label ?? null,
        createdById: userId,
      },
      select: {
        id: true,
        label: true,
        size: true,
        createdAt: true,
        createdBy: { select: publicUserSelect },
      },
    });

    await this.prune(fileId);
    return version;
  }

  async list(fileId: string) {
    return this.prisma.fileVersion.findMany({
      where: { fileId },
      orderBy: { createdAt: 'desc' },
      take: VERSIONS_TO_KEEP,
      select: {
        id: true,
        label: true,
        size: true,
        createdAt: true,
        createdBy: { select: publicUserSelect },
      },
    });
  }

  async get(fileId: string, versionId: string) {
    const version = await this.prisma.fileVersion.findFirst({
      where: { id: versionId, fileId },
    });
    if (!version) {
      throw new NotFoundException('Version not found');
    }
    return version;
  }

  private async prune(fileId: string): Promise<void> {
    const stale = await this.prisma.fileVersion.findMany({
      where: { fileId },
      orderBy: { createdAt: 'desc' },
      skip: VERSIONS_TO_KEEP,
      select: { id: true },
    });

    if (stale.length > 0) {
      await this.prisma.fileVersion.deleteMany({ where: { id: { in: stale.map((item) => item.id) } } });
    }
  }
}
