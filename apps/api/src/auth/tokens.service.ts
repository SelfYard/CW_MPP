import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { User } from '@prisma/client';
import { randomToken, sha256 } from '../common/utils/crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

@Injectable()
export class TokensService {
  private readonly accessTtl: number;
  private readonly refreshTtl: number;

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {
    this.accessTtl = Number(this.config.get('ACCESS_TOKEN_TTL') ?? 900);
    this.refreshTtl = Number(this.config.get('REFRESH_TOKEN_TTL') ?? 604800);
  }

  async issue(user: User): Promise<TokenPair> {
    const accessToken = await this.jwt.signAsync(
      {
        sub: user.id,
        username: user.username,
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl,
      },
      { expiresIn: this.accessTtl },
    );

    const refreshToken = randomToken(48);
    const key = this.refreshKey(refreshToken);
    await this.redis.set(key, user.id, this.refreshTtl);
    await this.redis.sadd(`sessions:${user.id}`, key);
    await this.redis.client.expire(`sessions:${user.id}`, this.refreshTtl);

    return { accessToken, refreshToken, expiresIn: this.accessTtl };
  }

  async rotate(refreshToken: string): Promise<{ user: User; tokens: TokenPair }> {
    const userId = await this.consume(refreshToken);
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('Account no longer exists');
    }
    return { user, tokens: await this.issue(user) };
  }

  async consume(refreshToken: string): Promise<string> {
    const key = this.refreshKey(refreshToken);
    const userId = await this.redis.get(key);
    if (!userId) {
      throw new UnauthorizedException('Refresh token is invalid or expired');
    }
    await this.redis.del(key);
    await this.redis.srem(`sessions:${userId}`, key);
    return userId;
  }

  async revoke(refreshToken: string): Promise<void> {
    const key = this.refreshKey(refreshToken);
    const userId = await this.redis.get(key);
    await this.redis.del(key);
    if (userId) {
      await this.redis.srem(`sessions:${userId}`, key);
    }
  }

  async revokeAll(userId: string): Promise<void> {
    const keys = await this.redis.smembers(`sessions:${userId}`);
    await this.redis.del(...keys);
    await this.redis.del(`sessions:${userId}`);
  }

  private refreshKey(token: string): string {
    return `refresh:${sha256(token)}`;
  }
}
