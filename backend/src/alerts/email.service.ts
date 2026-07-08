import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter | null = null;
  private readonly from: string;
  private readonly alertTo?: string;

  constructor(private readonly config: ConfigService) {
    const host = this.config.get<string>('SMTP_HOST');
    const port = this.config.get<string>('SMTP_PORT');
    const user = this.config.get<string>('SMTP_USER');
    const pass = this.config.get<string>('SMTP_PASS');
    this.from = this.config.get<string>('SMTP_FROM') ?? 'rmm@localhost';
    this.alertTo = this.config.get<string>('ALERT_EMAIL_TO');

    if (host && port) {
      this.transporter = nodemailer.createTransport({
        host,
        port: parseInt(port, 10),
        secure: parseInt(port, 10) === 465,
        auth: user && pass ? { user, pass } : undefined,
      });
    } else {
      this.logger.warn(
        'SMTP_HOST/SMTP_PORT not set - alert emails will be logged, not sent. ' +
          'Configure SMTP_* in .env to enable real email notifications.',
      );
    }
  }

  async sendAlert(subject: string, body: string): Promise<void> {
    if (!this.transporter || !this.alertTo) {
      this.logger.log(`[alert email skipped - not configured] ${subject}: ${body}`);
      return;
    }
    try {
      await this.transporter.sendMail({
        from: this.from,
        to: this.alertTo,
        subject,
        text: body,
      });
    } catch (err) {
      this.logger.error(`Failed to send alert email: ${err}`);
    }
  }
}
