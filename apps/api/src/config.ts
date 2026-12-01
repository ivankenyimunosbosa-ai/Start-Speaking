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
  NEWS_ALLOWED_HOSTS: z.string().default(''),
  NEWS_REFRESH_MINUTES: z.coerce.number().int().min(10).max(1440).default(60),
  TRANSCRIPT_RETENTION_DAYS: z.coerce.number().int().min(1).max(365).default(90),
  PORT: z.coerce.number().int().positive().default(4000),
});
export const config = schema.parse(process.env);
