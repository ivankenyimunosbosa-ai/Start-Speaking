import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().startsWith('postgresql://'),
  JWT_SECRET: z.string().min(32),
  PUBLIC_WEB_URL: z.url().default('http://localhost:3000'),
  SMTP_URL: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_REALTIME_MODEL: z.string().optional(),
  OPENAI_STT_MODEL: z.string().optional(),
  OPENAI_TEXT_MODEL: z.string().optional(),
  OPENAI_TTS_MODEL: z.string().optional(),
  OPENAI_VOICE: z.string().optional(),
  REDIS_URL: z.string().regex(/^rediss?:\/\//).optional(),
  NOTIFICATION_DAILY_CAP: z.coerce.number().int().min(0).max(10).default(2),
  NOTIFICATION_WINDOWS: z.string().optional(),
  WEB_PUSH_SUBJECT: z.string().optional(),
  WEB_PUSH_PUBLIC_KEY: z.string().optional(),
  WEB_PUSH_PRIVATE_KEY: z.string().optional(),
  WEB_PUSH_ALLOWED_HOSTS: z.string().default('fcm.googleapis.com,updates.push.services.mozilla.com,web.push.apple.com,*.notify.windows.com'),
  EXPO_PUSH_ENABLED: z.string().transform((value) => value === 'true').default(false),
  EXPO_PUSH_ACCESS_TOKEN: z.string().optional(),
  OPENAI_STT_TIMESTAMPS: z.string().transform((value) => value === 'true').default(false),
  AI_UNIT_COSTS: z.string().optional(),
  AI_COST_CURRENCY: z.string().regex(/^[A-Z]{3}$/).default('EUR'),
  NEWS_ALLOWED_HOSTS: z.string().default(''),
  NEWS_REFRESH_MINUTES: z.coerce.number().int().min(10).max(1440).default(60),
  TRANSCRIPT_RETENTION_DAYS: z.coerce.number().int().min(1).max(365).default(90),
  PORT: z.coerce.number().int().positive().default(4000),
});
export const config = schema.parse(process.env);
