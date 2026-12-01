import 'reflect-metadata';
import { createRequire } from 'node:module';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import pino from 'pino';
import { OpenAiProvider } from './ai';
import { config } from './config';
import { Database } from './database';
import { News } from './news';
import { Notifications } from './notifications';
import { Push } from './push';
import { Rankings } from './rankings';
import { TranscriptRetention } from './transcript-retention';

type Redis = { host: string; port: number; username?: string; password?: string; db: number;
  tls?: object; maxRetriesPerRequest: null };
type Queue = { upsertJobScheduler: (key: string, schedule: { every: number }, template: {
  name: string; data: object; opts: { removeOnComplete: number; removeOnFail: number };
}) => Promise<unknown>; close: () => Promise<void> };
type Worker = { on: (event: string, handler: (error: unknown) => void) => void; close: () => Promise<void> };
const bullmq = createRequire(__filename)('bullmq') as {
  Queue: new (name: string, options: { connection: Redis }) => Queue;
  Worker: new (name: string, task: (job: { name: string }) => Promise<unknown>, options: { connection: Redis }) => Worker;
};

const logger = pino();
@Module({ providers: [Database, OpenAiProvider, News, Push, Rankings, Notifications, TranscriptRetention] })
class WorkerModule {}

function connection(uri: string): Redis {
  const url = new URL(uri);
  return { host: url.hostname, port: Number(url.port || 6379), username: decodeURIComponent(url.username) || undefined,
    password: decodeURIComponent(url.password) || undefined, db: Number(url.pathname.slice(1) || 0),
    tls: url.protocol === 'rediss:' ? {} : undefined, maxRetriesPerRequest: null };
}

async function start() {
  if (!config.REDIS_URL) throw new Error('Set REDIS_URL before starting the background worker');
  const app = await NestFactory.createApplicationContext(WorkerModule, { logger: false });
  const redis = connection(config.REDIS_URL);
  const namespace = 'start-speaking';
  const queue = new bullmq.Queue(namespace, { connection: redis });
  const notifications = app.get(Notifications);
  const news = app.get(News);
  const worker = new bullmq.Worker(namespace, (job) => {
    if (job.name === 'engagement') return notifications.cycle();
    if (job.name === 'news') return news.refresh();
    return Promise.resolve();
  }, { connection: redis });
  worker.on('error', (err) => logger.error({ err }, 'Worker error'));
  worker.on('failed', (job) => logger.warn({ id: (job as { id?: string } | undefined)?.id }, 'Background job failed'));
  const opts = { removeOnComplete: 100, removeOnFail: 100 };
  await queue.upsertJobScheduler('engagement', { every: 15 * 60_000 }, { name: 'engagement', data: {}, opts });
  await queue.upsertJobScheduler('news', { every: config.NEWS_REFRESH_MINUTES * 60_000 }, { name: 'news', data: {}, opts });
  async function close() {
    await worker.close();
    await queue.close();
    await app.close();
  }
  process.once('SIGINT', () => { void close(); });
  process.once('SIGTERM', () => { void close(); });
  logger.info('Worker schedules registered');
}

void start().catch((err: unknown) => { logger.fatal({ err }, 'Worker startup failed'); process.exit(1); });
