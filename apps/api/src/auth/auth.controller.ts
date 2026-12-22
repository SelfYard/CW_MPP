import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { AuthUser, CurrentUser, Public } from '../common/decorators/public.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { randomToken } from '../common/utils/crypto';
import { RedisService } from '../redis/redis.service';
import { AuthService } from './auth.service';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
  TokenDto,
} from './dto/auth.dto';
import { GithubOAuthService } from './github-oauth.service';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly github: GithubOAuthService,
    private readonly redis: RedisService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Create a new account' })
  async register(@Body() dto: RegisterDto, @Req() req: Request) {
    await this.limit(`register:${req.ip}`, 10, 3600);
    return this.auth.register(dto);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('login')
  @ApiOperation({ summary: 'Sign in with email or username' })
  async login(@Body() dto: LoginDto, @Req() req: Request) {
    await this.limit(`login:${req.ip}`, 20, 300);
    return this.auth.login(dto);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  @ApiOperation({ summary: 'Rotate an access and refresh token pair' })
  async refresh(@Body() dto: RefreshTokenDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('logout')
  @ApiOperation({ summary: 'Revoke the current refresh token' })
  async logout(@Body() dto: RefreshTokenDto) {
    return this.auth.logout(dto.refreshToken);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  @ApiOperation({ summary: 'Current user profile' })
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('verify-email')
  async verifyEmail(@Body() dto: TokenDto, @Req() req: Request) {
    await this.limit(`verify:${req.ip}`, 30, 3600);
    return this.auth.verifyEmail(dto.token);
  }

  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('resend-verification')
  resendVerification(@CurrentUser() user: AuthUser) {
    return this.auth.resendVerification(user.id);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('forgot-password')
  async forgotPassword(@Body() dto: ForgotPasswordDto, @Req() req: Request) {
    await this.limit(`forgot:${req.ip}`, 5, 3600);
    return this.auth.forgotPassword(dto);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('reset-password')
  async resetPassword(@Body() dto: ResetPasswordDto, @Req() req: Request) {
    await this.limit(`reset:${req.ip}`, 10, 3600);
    return this.auth.resetPassword(dto);
  }

  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('change-password')
  changePassword(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto) {
    return this.auth.changePassword(user.id, dto);
  }

  @Public()
  @Get('github')
  @ApiOperation({ summary: 'Start GitHub OAuth authorization' })
  async githubStart(@Res() res: Response) {
    if (!this.github.isConfigured()) {
      return res.redirect(`${this.appUrl}/login?error=github_not_configured`);
    }
    const state = randomToken(16);
    await this.redis.set(`oauth:github:${state}`, '1', 600);
    return res.redirect(this.github.buildAuthorizeUrl(state));
  }

  @Public()
  @Get('github/callback')
  @ApiOperation({ summary: 'GitHub OAuth callback' })
  async githubCallback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Query('error') error: string,
    @Res() res: Response,
  ) {
    if (error || !code || !state) {
      return res.redirect(`${this.appUrl}/login?error=github_denied`);
    }

    const stored = await this.redis.get(`oauth:github:${state}`);
    if (!stored) {
      return res.redirect(`${this.appUrl}/login?error=github_state`);
    }
    await this.redis.del(`oauth:github:${state}`);

    try {
      const githubToken = await this.github.exchange(code);
      const result = await this.github.signIn(githubToken);
      const params = new URLSearchParams({
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      });
      return res.redirect(`${this.appUrl}/auth/callback?${params.toString()}`);
    } catch {
      return res.redirect(`${this.appUrl}/login?error=github_failed`);
    }
  }

  private get appUrl(): string {
    return (this.config.get('APP_URL') ?? 'http://localhost:5173').replace(/\/$/, '');
  }

  private async limit(key: string, max: number, windowSeconds: number): Promise<void> {
    const allowed = await this.redis.consume(`rl:${key}`, max, windowSeconds);
    if (!allowed) {
      throw new HttpException('Too many requests, please try again later', HttpStatus.TOO_MANY_REQUESTS);
    }
  }
}
