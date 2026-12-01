import { z } from 'zod';
import { emailSchema, opaqueTokenSchema, uuidSchema } from './index';

export const specialties = ['civil', 'industrial', 'mechanical', 'electrical', 'software', 'chemical', 'telecommunications', 'other'] as const;
export const levels = ['A2', 'B1', 'B2', 'C1'] as const;
export const slots = ['morning', 'midday', 'afternoon', 'evening'] as const;
const shortText = z.string().trim().min(1).max(100);
const interests = z.array(shortText).max(12);
const timezone = z.string().max(64).refine((value) => {
  try { new Intl.DateTimeFormat('es-ES', { timeZone: value }); return true; }
  catch { return false; }
});
export const onboardingUpdate = z.discriminatedUnion('step', [
  z.object({ step: z.literal(1), data: z.object({
    name: shortText, jobTitle: shortText.optional(), specialty: z.enum(specialties).optional(),
    sector: shortText.optional(), selfLevel: z.enum(levels).optional(),
  }).optional() }),
  z.object({ step: z.literal(2), data: z.object({
    inviteToken: opaqueTokenSchema.optional(), companyName: shortText.optional(),
    companyId: uuidSchema.optional(), alias: shortText.optional(), rankingOptIn: z.boolean(),
  }).refine((input) => !(input.inviteToken && input.companyName)).optional() }),
  z.object({ step: z.literal(3), data: z.object({
    technicalInterests: interests, everydayInterests: interests, goals: interests,
  }).optional() }),
  z.object({ step: z.literal(4), data: z.object({
    days: z.array(z.number().int().min(1).max(7)).max(7),
    slots: z.array(z.enum(slots)).max(4), minutes: z.union([z.literal(5), z.literal(10), z.literal(20)]),
    timezone, pushConsent: z.boolean(),
  }).optional() }),
]);
export type OnboardingUpdate = z.infer<typeof onboardingUpdate>;
export const inviteCreate = z.object({ email: emailSchema.optional(), teamId: uuidSchema.optional() });
export const companyRequestReview = z.object({ decision: z.enum(['APPROVED', 'REJECTED']) });
