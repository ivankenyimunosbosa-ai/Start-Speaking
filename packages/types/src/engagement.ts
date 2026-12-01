import { z } from 'zod';
import { uuidSchema } from './index';

export const pointKinds = ['PRACTICE_MINUTE', 'CONVERSATION_COMPLETE', 'QUIZ_CORRECT', 'NEWS_ACTION', 'STREAK_DAY'] as const;
export const scoreKind = z.enum(pointKinds);
export const scoreRule = z.object({ weight: z.number().int().min(0).max(1000), dailyCap: z.number().int().min(0).max(10000) });
export const scoringRules = z.record(scoreKind, scoreRule);
export const rankQuery = z.object({
  companyId: uuidSchema.optional(),
  period: z.enum(['WEEK', 'MONTH']).default('WEEK'),
  scope: z.enum(['COMPANY', 'TEAM']).default('COMPANY'),
});
export type PointKind = z.infer<typeof scoreKind>;
export type ScoringRules = z.infer<typeof scoringRules>;
export type RankQuery = z.infer<typeof rankQuery>;
export type RankingView = {
  companyId: string; company: string; team: string | null;
  start: string; end: string; entries: { position: number; alias: string; points: number; own: boolean }[];
  position: number | null; points: number;
};
export const notificationKinds = ['PLAN', 'NEWS', 'STREAK', 'RANK', 'WEEKLY', 'REVIEW'] as const;
export const notificationKind = z.enum(notificationKinds);
export const alertTemplate = z.object({
  title: z.string().trim().min(1).max(80), body: z.string().trim().min(1).max(180), enabled: z.boolean(),
});
export const deviceRegistration = z.discriminatedUnion('provider', [
  z.object({ provider: z.literal('EXPO'), endpoint: z.string().regex(/^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/).max(160) }),
  z.object({ provider: z.literal('WEB'), endpoint: z.url().max(800),
    keys: z.object({ p256dh: z.string().regex(/^[A-Za-z0-9_-]{80,100}$/), auth: z.string().regex(/^[A-Za-z0-9_-]{16,50}$/) }) }),
]);
export type DeviceRegistration = z.infer<typeof deviceRegistration>;
