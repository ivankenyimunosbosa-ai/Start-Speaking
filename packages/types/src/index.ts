import { z } from 'zod';

export const emailSchema = z.email().max(254).trim().toLowerCase();
export const uuidSchema = z.uuid();
export const roleSchema = z.enum(['COMPANY_ADMIN', 'EMPLOYEE']);
export const languageSchema = z.enum(['es-ES']);
const totp = z.string().regex(/^\d{6}$/).optional();
export const credentialsSchema = z.object({
  email: emailSchema,
  password: z.string().min(12).max(128),
  totp,
});
export const registerSchema = credentialsSchema.omit({ totp: true }).extend({
  name: z.string().trim().min(1).max(100),
});
export const magicRequestSchema = z.object({ email: emailSchema });
export const opaqueTokenSchema = z.string().regex(/^[a-f0-9]{64}$/);
export const magicVerifySchema = z.object({ token: opaqueTokenSchema, totp });
export const refreshSchema = z.object({ refreshToken: opaqueTokenSchema });
export const identitySchema = z.object({
  id: uuidSchema,
  name: z.string(),
  superAdmin: z.boolean(),
  memberships: z.array(z.object({ companyId: uuidSchema, roles: z.array(roleSchema) })),
});
export type Identity = z.infer<typeof identitySchema>;
export type CompanyRole = z.infer<typeof roleSchema>;

export * from './onboarding';
export type { ProfileSnapshot } from './profile';
export * from './conversation';
export * from './news';
export * from './quiz';
export * from './engagement';
export * from './company';
export * from './platform';
