import { z } from 'zod';

export const voiceModes = ['ENGINEER', 'EVERYDAY'] as const;
export const voiceLanguages = ['en', 'es'] as const;
export const sessionStart = z.object({
  mode: z.enum(voiceModes),
  topic: z.string().trim().min(2).max(140),
  minutes: z.number().int().min(5).max(20),
  consent: z.literal(true),
  origin: z.enum(['HOME', 'NEWS', 'NOTIFICATION']).default('HOME'),
});
export const turnLanguage = z.enum(voiceLanguages);
export const conversationTurn = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string().trim().min(1).max(1500),
  language: turnLanguage,
});
export const privateFeedback = z.object({
  corrections: z.array(z.object({ original: z.string(), better: z.string(), explanation: z.string() })).max(8),
  improvedPhrases: z.array(z.string()).max(8),
  pronunciation: z.array(z.string()).max(6),
  terms: z.array(z.object({ word: z.string().max(80), translation: z.string().max(120) })).max(12),
  nextTopic: z.string().max(140),
});
export const finishSession = z.object({ realtimeTurns: z.array(conversationTurn).max(60).optional() });

export type SessionStart = z.infer<typeof sessionStart>;
export type ConversationTurn = z.infer<typeof conversationTurn>;
export type PrivateFeedback = z.infer<typeof privateFeedback>;
export type VoiceLanguage = z.infer<typeof turnLanguage>;
