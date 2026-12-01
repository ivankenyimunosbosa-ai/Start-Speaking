import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import pino from 'pino';
import { config } from './config';
import { Database } from './database';

const logger = pino();
@Injectable()
export class TranscriptRetention implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;

  constructor(@Inject(Database) private readonly db: Database) {}

  onModuleInit() {
    this.timer = setInterval(() => { void this.purge(); }, 24 * 60 * 60 * 1000).unref();
    void this.purge();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async purge() {
    const cutoff = new Date(Date.now() - config.TRANSCRIPT_RETENTION_DAYS * 86_400_000);
    try {
      await this.db.$transaction([
        this.db.conversationTurn.deleteMany({ where: { createdAt: { lt: cutoff } } }),
        this.db.sessionFeedback.deleteMany({ where: { createdAt: { lt: cutoff } } }),
      ]);
    } catch (error) {
      logger.error({ err: error }, 'Transcript cleanup failed');
    }
  }
}
