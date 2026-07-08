import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class TelegramService {
  private readonly logger = new Logger(TelegramService.name);
  private readonly botToken?: string;
  private readonly chatId?: string;

  constructor(config: ConfigService) {
    this.botToken = config.get<string>('TELEGRAM_BOT_TOKEN');
    this.chatId = config.get<string>('TELEGRAM_CHAT_ID');

    if (!this.botToken || !this.chatId) {
      this.logger.warn(
        'TELEGRAM_BOT_TOKEN/TELEGRAM_CHAT_ID not set - Telegram notifications ' +
          'will be logged, not sent. See backend/.env.example for setup steps.',
      );
    }
  }

  async send(message: string): Promise<void> {
    if (!this.botToken || !this.chatId) {
      this.logger.log(`[telegram skipped - not configured] ${message}`);
      return;
    }

    try {
      const res = await fetch(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: this.chatId, text: message }),
      });
      if (!res.ok) {
        const body = await res.text();
        this.logger.error(`Telegram API error (${res.status}): ${body}`);
      }
    } catch (err) {
      this.logger.error(`Failed to send Telegram message: ${err}`);
    }
  }
}
