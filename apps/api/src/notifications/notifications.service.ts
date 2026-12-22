import { Injectable, NotFoundException } from '@nestjs/common';
import { NotificationType, Prisma } from '@prisma/client';
import { CollabGateway } from '../collab/collab.gateway';
import { publicUserSelect } from '../common/utils/serializers';
import { PrismaService } from '../prisma/prisma.service';
import { ListNotificationsDto } from './dto/notifications.dto';

interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  body?: string | null;
  link?: string | null;
  actorId?: string | null;
}

const notificationInclude = {
  actor: { select: publicUserSelect },
} satisfies Prisma.NotificationInclude;

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: CollabGateway,
  ) {}

  async create(input: CreateNotificationInput) {
    const notification = await this.prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body ?? null,
        link: input.link ?? null,
        actorId: input.actorId ?? null,
      },
      include: notificationInclude,
    });

    const payload = this.serialize(notification);
    this.gateway.pushNotification(input.userId, payload);
    return payload;
  }

  async notifyMembers(
    projectId: string,
    excludeUserId: string,
    input: Omit<CreateNotificationInput, 'userId'>,
  ) {
    const members = await this.prisma.projectMember.findMany({
      where: { projectId, userId: { not: excludeUserId } },
      select: { userId: true },
    });

    for (const member of members) {
      await this.create({ ...input, userId: member.userId });
    }
  }

  async list(userId: string, dto: ListNotificationsDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const where: Prisma.NotificationWhereInput = {
      userId,
      ...(dto.unread ? { readAt: null } : {}),
    };

    const [total, items, unreadCount] = await this.prisma.$transaction([
      this.prisma.notification.count({ where }),
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: notificationInclude,
      }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);

    return {
      items: items.map((item) => this.serialize(item)),
      total,
      page,
      unreadCount,
      pages: Math.ceil(total / limit),
    };
  }

  async unreadCount(userId: string) {
    const count = await this.prisma.notification.count({ where: { userId, readAt: null } });
    return { unread: count };
  }

  async markRead(userId: string, id: string) {
    const notification = await this.prisma.notification.findFirst({ where: { id, userId } });
    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    await this.prisma.notification.update({ where: { id }, data: { readAt: new Date() } });
    return { success: true };
  }

  async markAllRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { success: true };
  }

  private serialize(notification: {
    id: string;
    type: NotificationType;
    title: string;
    body: string | null;
    link: string | null;
    readAt: Date | null;
    createdAt: Date;
    actor: { id: string; username: string; name: string; avatarUrl: string | null } | null;
  }) {
    return {
      id: notification.id,
      type: notification.type,
      title: notification.title,
      body: notification.body,
      link: notification.link,
      readAt: notification.readAt,
      createdAt: notification.createdAt,
      actor: notification.actor,
    };
  }
}
