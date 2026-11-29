import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as nodemailer from 'nodemailer';

// Returns '' when the secret is missing or is the Makefile's "placeholder",
// so the app still starts without Mailtrap (emails are then skipped)
function readSecret(name: string): string {
  try {
    const value = fs.readFileSync(`/run/secrets/${name}`, 'utf8').trim();
    return value === 'placeholder' ? '' : value;
  } catch {
    return '';
  }
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly from = process.env.MAIL_FROM || 'CineClub <no-reply@cineclub.local>';
  private readonly transporter = this.createTransporter();

  private createTransporter(): nodemailer.Transporter | null {
    const host = process.env.SMTP_HOST;
    const user = readSecret('smtp_user');
    const pass = readSecret('smtp_pw');
    if (!host || !user || !pass) {
      this.logger.warn('SMTP not configured: emails will not be sent');
      return null;
    }
    return nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT) || 2525,
      auth: { user, pass },
    });
  }

  // Returns true if sent, false if skipped (SMTP not configured).
  // Throws if sending fails: the caller decides whether that blocks the operation.
  // Never logs the address or the content: they are personal data (and may hold a secret link).
  async send(to: string, subject: string, text: string): Promise<boolean> {
    if (!this.transporter) {
      return false;
    }
    await this.transporter.sendMail({ from: this.from, to, subject, text });
    return true;
  }
}
