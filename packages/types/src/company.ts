import { z } from 'zod';
import { emailSchema, uuidSchema } from './index';

export const teamForm = z.object({ name: z.string().trim().min(1).max(100) });
export const assignEmployee = z.object({ teamId: uuidSchema.nullable() });
export const employeeFilter = z.object({
  teamId: uuidSchema.optional(), search: z.string().trim().max(120).optional(),
  offset: z.coerce.number().int().min(0).max(100000).default(0),
});
export const bulkInvite = z.object({
  emails: z.array(emailSchema).min(1).max(50),
  teamId: uuidSchema.optional(),
});
export type CompanyEmployee = {
  userId: string; name: string; team: { id: string; name: string } | null; lastUse: string | null;
  minutes: number; sessions: number; correct: number; estimatedLevel: string | null; trend: number;
};
export type CompanyTeam = { id: string; name: string; employees: number };
export type CompanyPanel = {
  companyId: string; company: string; employees: CompanyEmployee[]; teams: CompanyTeam[];
  active: number; minutes: number; sessions: number; correct: number; quizzes: number; averageStreak: number;
  weeks: { start: string; minutes: number; active: number }[];
};
