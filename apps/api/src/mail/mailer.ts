import { createTransport } from 'nodemailer';
export interface Mailer { send(to: string, subject: string, text: string): Promise<void> }

/** Dev mailer: logs to stdout. Clearly NOT a real email integration. */
export class ConsoleMailer implements Mailer {
  async send(to: string, subject: string, text: string) { console.log(`[DEV MAIL] to=${to} subject=${subject}\n${text}`); }
}
export class SmtpMailer implements Mailer {
  private t = createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT ?? 587), auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
  async send(to: string, subject: string, text: string) { await this.t.sendMail({ from: process.env.MAIL_FROM, to, subject, text }); }
}
export const makeMailer = (): Mailer => (process.env.SMTP_HOST ? new SmtpMailer() : new ConsoleMailer());
export const MAILER = 'MAILER';
