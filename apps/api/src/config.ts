import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().startsWith('postgresql://'),
  JWT_SECRET: z.string().min(32),
  PUBLIC_WEB_URL: z.url().default('http://localhost:3000'),
  SMTP_URL: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  PORT: z.coerce.number().int().positive().default(4000),
});
export const config = schema.parse(process.env);
