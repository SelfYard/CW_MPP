import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { User } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { encryptSecret, randomToken } from '../common/utils/crypto';
import { PrismaService } from '../prisma/prisma.service';
import { TokensService } from './tokens.service';

interface GithubProfile {
  id: number;
  login: string;
  name: string | null;
  email: string | null;
  avatar_url: string | null;
}

@Injectable()
export class GithubOAuthService {
  private readonly logger = new Logger(GithubOAuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly tokens: TokensService,
  ) {}

  isConfigured(): boolean {
    return Boolean(this.config.get('GITHUB_CLIENT_ID') && this.config.get('GITHUB_CLIENT_SECRET'));
  }

  buildAuthorizeUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: this.config.get('GITHUB_CLIENT_ID') ?? '',
      redirect_uri: this.callbackUrl,
      scope: 'read:user user:email repo',
      state,
      allow_signup: 'true',
    });
    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }

  get callbackUrl(): string {
    return (
      this.config.get('GITHUB_CALLBACK_URL') ??
      `${this.config.get('API_URL') ?? 'http://localhost:4000'}/api/auth/github/callback`
    );
  }

  async exchange(code: string): Promise<string> {
    const response = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        client_id: this.config.get('GITHUB_CLIENT_ID'),
        client_secret: this.config.get('GITHUB_CLIENT_SECRET'),
        code,
        redirect_uri: this.callbackUrl,
      }),
    });

    const payload = (await response.json()) as { access_token?: string; error_description?: string };
    if (!response.ok || !payload.access_token) {
      throw new BadRequestException(payload.error_description ?? 'GitHub authorization failed');
    }
    return payload.access_token;
  }

  async fetchProfile(accessToken: string): Promise<GithubProfile & { email: string }> {
    const headers = {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'latex-studio',
    };

    const profileResponse = await fetch('https://api.github.com/user', { headers });
    if (!profileResponse.ok) {
      throw new BadRequestException('Unable to load GitHub profile');
    }
    const profile = (await profileResponse.json()) as GithubProfile;

    let email = profile.email;
    if (!email) {
      const emailsResponse = await fetch('https://api.github.com/user/emails', { headers });
      if (emailsResponse.ok) {
        const emails = (await emailsResponse.json()) as Array<{
          email: string;
          primary: boolean;
          verified: boolean;
        }>;
        email = emails.find((item) => item.primary && item.verified)?.email ?? emails[0]?.email ?? null;
      }
    }

    if (!email) {
      throw new BadRequestException('GitHub account does not expose a verified email address');
    }

    return { ...profile, email };
  }

  async signIn(accessToken: string): Promise<{ user: User; accessToken: string; refreshToken: string }> {
    const profile = await this.fetchProfile(accessToken);
    const githubId = String(profile.id);
    const encryptedToken = encryptSecret(accessToken, this.encryptionKey);

    let user = await this.prisma.user.findUnique({ where: { githubId } });

    if (!user) {
      const existingByEmail = await this.prisma.user.findUnique({ where: { email: profile.email } });
      if (existingByEmail) {
        user = await this.prisma.user.update({
          where: { id: existingByEmail.id },
          data: {
            githubId,
            githubLogin: profile.login,
            githubToken: encryptedToken,
            avatarUrl: existingByEmail.avatarUrl ?? profile.avatar_url,
            emailVerified: true,
          },
        });
      } else {
        user = await this.prisma.user.create({
          data: {
            email: profile.email,
            username: await this.uniqueUsername(profile.login),
            name: profile.name ?? profile.login,
            passwordHash: await this.unusablePassword(),
            avatarUrl: profile.avatar_url,
            emailVerified: true,
            githubId,
            githubLogin: profile.login,
            githubToken: encryptedToken,
          },
        });
      }
    } else {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: { githubToken: encryptedToken, githubLogin: profile.login },
      });
    }

    const tokens = await this.tokens.issue(user);
    this.logger.log(`GitHub sign-in for ${user.username}`);
    return { user, ...tokens };
  }

  private get encryptionKey(): string {
    const key = this.config.get<string>('ENCRYPTION_KEY');
    if (!key) {
      throw new BadRequestException('ENCRYPTION_KEY is not configured');
    }
    return key;
  }

  private async uniqueUsername(login: string): Promise<string> {
    const base = login
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_')
      .slice(0, 20)
      .padEnd(3, '_');
    let candidate = base;
    let counter = 0;
    while (await this.prisma.user.findUnique({ where: { username: candidate } })) {
      counter += 1;
      candidate = `${base.slice(0, 18)}_${counter}`;
    }
    return candidate;
  }

  private async unusablePassword(): Promise<string> {
    return bcrypt.hash(randomToken(24), 10);
  }
}
