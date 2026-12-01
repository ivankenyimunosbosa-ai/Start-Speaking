import { z } from 'zod';
import { uuidSchema } from './index';

export const quizContext = z.enum(['DAILY', 'NEWS', 'SESSION']);
export const quizKind = z.enum(['MEANING', 'FILL', 'LISTEN', 'USAGE']);
export const quizStart = z.object({ context: quizContext, referenceId: uuidSchema.optional() })
  .refine((value) => value.context === 'DAILY' ? !value.referenceId : !!value.referenceId);
export const quizAnswer = z.object({ questionId: uuidSchema, option: z.number().int().min(0).max(3) });
export const quizGenerated = z.object({ questions: z.array(z.object({
  index: z.number().int(), kind: quizKind, prompt: z.string().trim().min(1).max(800),
  options: z.array(z.string().trim().min(1).max(160)).length(4),
  correct: z.number().int().min(0).max(3), explanation: z.string().trim().min(1).max(600),
})).max(10) });
export type QuizStart = z.infer<typeof quizStart>;
export type QuizAnswerInput = z.infer<typeof quizAnswer>;
export type QuizKind = z.infer<typeof quizKind>;
export type QuizItem = {
  id: string;
  kind: QuizKind;
  prompt: string;
  options: string[];
  answer: { option: number; correct: boolean; right: number; explanation: string } | null;
};
export type QuizView = {
  id: string;
  questions: QuizItem[];
  completed: boolean;
  correct: number;
  areas: { area: string; correct: number; total: number }[];
  review: string[];
};
