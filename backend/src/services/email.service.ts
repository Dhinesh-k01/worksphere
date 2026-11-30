import nodemailer, { Transporter } from 'nodemailer';
import { env } from '../config/env.js';

/**
 * Optional SMTP email delivery. When SMTP_HOST is not configured, callers
 * record the delivery as "not_configured" instead of failing.
 */
class EmailService {
  private transporter: Transporter | null = null;

  isConfigured(): boolean {
    return Boolean(env.smtpHost && env.smtpFrom);
  }

  private getTransporter(): Transporter {
    if (!this.transporter) {
      this.transporter = nodemailer.createTransport({
        host: env.smtpHost,
        port: env.smtpPort,
        secure: env.smtpSecure,
        auth: env.smtpUser ? { user: env.smtpUser, pass: env.smtpPass } : undefined,
      });
    }
    return this.transporter;
  }

  async send(input: { to: string; subject: string; text: string; html?: string }) {
    if (!this.isConfigured()) {
      throw new Error('SMTP is not configured');
    }
    await this.getTransporter().sendMail({
      from: env.smtpFrom,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });
  }
}

export const emailService = new EmailService();
