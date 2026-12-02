import nodemailer, { Transporter } from 'nodemailer';
import { env } from '../config/env.js';

const parseFromAddress = (from: string): { name?: string; email: string } => {
  const match = from.match(/^(?:"?([^"]*)"?\s*)?<([^>]+)>$/);
  if (match) {
    return {
      name: match[1]?.trim() || undefined,
      email: match[2].trim(),
    };
  }
  return { email: from.trim() };
};

/**
 * Optional email delivery.
 * Priority:
 *  1. Brevo HTTPS API (BREVO_API_KEY + SMTP_FROM) - works on Render Free Tier (port 443)
 *  2. Resend HTTPS API (RESEND_API_KEY + SMTP_FROM) - works on Render Free Tier (port 443)
 *  3. Nodemailer SMTP (SMTP_HOST + SMTP_FROM) - for local/non-blocked environments
 */
class EmailService {
  private transporter: Transporter | null = null;

  isConfigured(): boolean {
    const hasFrom = Boolean(env.smtpFrom || env.smtpUser);
    return Boolean(
      (env.brevoApiKey && hasFrom) ||
        (env.resendApiKey && hasFrom) ||
        (env.smtpHost && env.smtpFrom)
    );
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
      throw new Error('Email delivery is not configured');
    }

    const fromRaw = env.smtpFrom || env.smtpUser;

    if (env.brevoApiKey) {
      const sender = parseFromAddress(fromRaw);
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': env.brevoApiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender,
          to: [{ email: input.to }],
          subject: input.subject,
          textContent: input.text,
          ...(input.html ? { htmlContent: input.html } : {}),
        }),
      });
      if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw new Error(`Brevo API error (${response.status}): ${body}`);
      }
      return;
    }

    if (env.resendApiKey) {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromRaw,
          to: [input.to],
          subject: input.subject,
          text: input.text,
          ...(input.html ? { html: input.html } : {}),
        }),
      });
      if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw new Error(`Resend API error (${response.status}): ${body}`);
      }
      return;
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
