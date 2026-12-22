import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { Transporter } from 'nodemailer';

interface LayoutOptions {
  title: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
  footnote?: string;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transport: Transporter | null;
  private readonly from: string;

  constructor(private readonly config: ConfigService) {
    this.from = config.get<string>('MAIL_FROM') ?? 'LaTeX Studio <no-reply@latex.studio>';
    const host = config.get<string>('SMTP_HOST');
    const user = config.get<string>('SMTP_USER');

    this.transport = host
      ? nodemailer.createTransport({
          host,
          port: Number(config.get('SMTP_PORT') ?? 1025),
          secure: config.get('SMTP_SECURE') === 'true',
          auth: user ? { user, pass: config.get<string>('SMTP_PASS') } : undefined,
        })
      : null;

    if (!this.transport) {
      this.logger.warn('SMTP is not configured, emails will be written to the application log');
    }
  }

  private layout({ title, body, ctaLabel, ctaUrl, footnote }: LayoutOptions): string {
    const button =
      ctaLabel && ctaUrl
        ? `<a href="${ctaUrl}" style="display:inline-block;margin:24px 0;padding:12px 22px;border-radius:10px;background:#10b981;color:#052e22;font-weight:600;text-decoration:none">${ctaLabel}</a>`
        : '';
    return `<!doctype html>
<html>
  <body style="margin:0;padding:32px;background:#0b0f17;font-family:Inter,Segoe UI,Arial,sans-serif">
    <div style="max-width:540px;margin:0 auto;background:#121a28;border:1px solid #243349;border-radius:16px;padding:32px;color:#d5dee9">
      <div style="font-size:18px;font-weight:700;color:#34d399;margin-bottom:24px">LaTeX Studio</div>
      <h1 style="font-size:20px;margin:0 0 12px;color:#ffffff">${title}</h1>
      <div style="font-size:14px;line-height:1.6;color:#a9b7c9">${body}</div>
      ${button}
      <div style="margin-top:24px;padding-top:16px;border-top:1px solid #243349;font-size:12px;color:#7c8ea6">
        ${footnote ?? 'If you did not request this message, you can safely ignore it.'}
      </div>
    </div>
  </body>
</html>`;
  }

  private async send(to: string, subject: string, html: string): Promise<void> {
    if (!this.transport) {
      this.logger.log(`[dev-mail] to=${to} subject="${subject}"`);
      return;
    }
    try {
      await this.transport.sendMail({ from: this.from, to, subject, html });
      this.logger.log(`Email "${subject}" delivered to ${to}`);
    } catch (error) {
      this.logger.warn(`Failed to send email to ${to}: ${(error as Error).message}`);
    }
  }

  async sendVerification(to: string, name: string, link: string): Promise<void> {
    await this.send(
      to,
      'Confirm your email address',
      this.layout({
        title: `Welcome, ${name}`,
        body: 'Confirm your email address to unlock project invitations and password recovery.',
        ctaLabel: 'Confirm email',
        ctaUrl: link,
      }),
    );
  }

  async sendPasswordReset(to: string, name: string, link: string): Promise<void> {
    await this.send(
      to,
      'Reset your password',
      this.layout({
        title: `Password reset for ${name}`,
        body: 'We received a request to reset the password of your account. The link is valid for one hour.',
        ctaLabel: 'Choose a new password',
        ctaUrl: link,
      }),
    );
  }

  async sendProjectInvite(
    to: string,
    projectName: string,
    inviterName: string,
    role: string,
    link: string,
  ): Promise<void> {
    await this.send(
      to,
      `${inviterName} invited you to ${projectName}`,
      this.layout({
        title: 'You have been invited',
        body: `${inviterName} invited you to collaborate on <strong>${projectName}</strong> with the role of <strong>${role.toLowerCase()}</strong>.`,
        ctaLabel: 'Open project',
        ctaUrl: link,
      }),
    );
  }
}
