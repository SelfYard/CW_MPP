import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { User } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { randomToken } from '../common/utils/crypto';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { ChangePasswordDto, ForgotPasswordDto, LoginDto, RegisterDto, ResetPasswordDto } from './dto/auth.dto';
import { TokensService } from './tokens.service';

const DUMMY_HASH = bcrypt.hashSync('timing-equalizer-value', 12);

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly mail: MailService,
    private readonly tokens: TokensService,
    private readonly config: ConfigService,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const username = dto.username.trim().toLowerCase();

    const conflict = await this.prisma.user.findFirst({
      where: { OR: [{ email }, { username }] },
      select: { email: true, username: true },
    });
    if (conflict) {
      throw new ConflictException(
        conflict.email === email ? 'This email is already registered' : 'This username is already taken',
      );
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.prisma.user.create({
      data: {
        email,
        username,
        name: dto.name?.trim() || dto.username,
        passwordHash,
      },
    });

    await this.sendVerificationEmail(user);
    const tokens = await this.tokens.issue(user);
    return { user: this.serialize(user), ...tokens };
  }

  async login(dto: LoginDto) {
    const login = dto.login.trim().toLowerCase();
    const user = await this.prisma.user.findFirst({
      where: { OR: [{ email: login }, { username: login }] },
    });

    const matches = await bcrypt.compare(dto.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !matches) {
      throw new UnauthorizedException('Invalid email, username or password');
    }

    const tokens = await this.tokens.issue(user);
    return { user: this.serialize(user), ...tokens };
  }

  async refresh(refreshToken: string) {
    const { user, tokens } = await this.tokens.rotate(refreshToken);
    return { user: this.serialize(user), ...tokens };
  }

  async logout(refreshToken: string) {
    await this.tokens.revoke(refreshToken);
    return { success: true };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('Account no longer exists');
    }

    const [projects, owned] = await Promise.all([
      this.prisma.projectMember.count({ where: { userId } }),
      this.prisma.projectMember.count({ where: { userId, role: 'OWNER' } }),
    ]);

    return { ...this.serialize(user), stats: { projects, owned } };
  }

  async verifyEmail(token: string) {
    const key = `verify:${token}`;
    const userId = await this.redis.get(key);
    if (!userId) {
      throw new BadRequestException('Verification link is invalid or expired');
    }

    await this.prisma.user.update({ where: { id: userId }, data: { emailVerified: true } });
    await this.redis.del(key);
    return { verified: true };
  }

  async resendVerification(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('Account no longer exists');
    }
    if (user.emailVerified) {
      throw new BadRequestException('Email is already verified');
    }

    const allowed = await this.redis.consume(`verify:resend:${userId}`, 1, 60);
    if (!allowed) {
      throw new HttpException('Please wait a minute before requesting another email', HttpStatus.TOO_MANY_REQUESTS);
    }

    await this.sendVerificationEmail(user);
    return { sent: true };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (user) {
      const token = randomToken(32);
      await this.redis.set(`reset:${token}`, user.id, 3600);
      const link = `${this.appUrl}/reset-password?token=${token}`;
      await this.mail.sendPasswordReset(user.email, user.name, link);
    }

    return { sent: true };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const key = `reset:${dto.token}`;
    const userId = await this.redis.get(key);
    if (!userId) {
      throw new BadRequestException('Reset link is invalid or expired');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
    await this.redis.del(key);
    await this.tokens.revokeAll(userId);
    return { reset: true };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('Account no longer exists');
    }

    const matches = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!matches) {
      throw new BadRequestException('Current password is incorrect');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
    await this.tokens.revokeAll(userId);
    return { changed: true };
  }

  private async sendVerificationEmail(user: User): Promise<void> {
    const token = randomToken(32);
    await this.redis.set(`verify:${token}`, user.id, 86400);
    const link = `${this.appUrl}/verify-email?token=${token}`;
    await this.mail.sendVerification(user.email, user.name, link);
  }

  private get appUrl(): string {
    return (this.config.get('APP_URL') ?? 'http://localhost:5173').replace(/\/$/, '');
  }

  private serialize(user: User) {
    return {
      id: user.id,
      email: user.email,
      username: user.username,
      name: user.name,
      avatarUrl: user.avatarUrl,
      emailVerified: user.emailVerified,
      githubConnected: Boolean(user.githubId),
      createdAt: user.createdAt,
    };
  }
}
