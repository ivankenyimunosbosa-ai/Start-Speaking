import { z } from 'zod';
import { roleSchema, uuidSchema } from './index';

const zone = z.string().max(64).refine((value) => {
  try { new Intl.DateTimeFormat('es-ES', { timeZone: value }); return true; }
  catch { return false; }
});
export const platformCompany = z.object({
  name: z.string().trim().min(1).max(100),
  domains: z.array(z.string().trim().toLowerCase().regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/)).max(25),
  timezone: zone,
  licenseLimit: z.number().int().min(1).max(100000).nullable(),
  active: z.boolean(),
});
export const platformScenario = z.object({
  title: z.string().trim().min(1).max(100), context: z.string().trim().min(1).max(2000),
  assistantRole: z.string().trim().min(1).max(200), specialty: z.string().trim().min(1).max(100).nullable(),
  objectives: z.array(z.string().trim().min(1).max(150)).max(16),
  terms: z.array(z.string().trim().min(1).max(80)).max(20), active: z.boolean(),
});
export const platformUserBlock = z.object({ disabled: z.boolean() });
export const platformMembership = z.object({ companyId: uuidSchema, roles: z.array(roleSchema).max(2) });
export const platformSearch = z.object({ search: z.string().trim().max(120).optional() });
export type PlatformCompany = z.infer<typeof platformCompany>;
export type PlatformScenario = z.infer<typeof platformScenario>;
