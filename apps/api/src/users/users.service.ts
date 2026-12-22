import { Injectable, NotFoundException } from '@nestjs/common';
import { publicUserSelect } from '../common/utils/serializers';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateProfileDto } from './dto/users.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async search(query: string, excludeUserId: string) {
    const value = query.trim();
    if (value.length < 2) {
      return [];
    }

    return this.prisma.user.findMany({
      where: {
        id: { not: excludeUserId },
        OR: [
          { username: { contains: value, mode: 'insensitive' } },
          { email: { contains: value, mode: 'insensitive' } },
          { name: { contains: value, mode: 'insensitive' } },
        ],
      },
      select: publicUserSelect,
      take: 8,
      orderBy: { username: 'asc' },
    });
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.avatarUrl !== undefined ? { avatarUrl: dto.avatarUrl } : {}),
      },
      select: {
        id: true,
        email: true,
        username: true,
        name: true,
        avatarUrl: true,
        emailVerified: true,
        githubLogin: true,
      },
    });
  }
}
