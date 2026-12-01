import { z } from 'zod';

export const articleGlossary = z.array(z.object({
  word: z.string().trim().min(1).max(80),
  translation: z.string().trim().min(1).max(120),
})).max(12);
const englishReading = z.object({
  title: z.string().trim().min(1).max(250),
  summary: z.string().trim().min(1).max(2400),
});
export const articleAdaptation = z.object({
  b1: englishReading, b2: englishReading, glossary: articleGlossary,
  specialties: z.array(z.string().trim().min(1).max(100)).max(8),
  tags: z.array(z.string().trim().min(1).max(100)).max(10),
});
export const newsLevel = z.enum(['B1', 'B2']);
export const newsAction = z.object({
  action: z.enum(['VIEW', 'SAVE', 'UNSAVE', 'SHARE', 'TALK', 'QUIZ', 'TERM']),
  word: z.string().trim().min(1).max(80).optional(),
});
export const sourceInput = z.object({
  name: z.string().trim().min(1).max(100),
  url: z.url().max(800),
  kind: z.enum(['RSS', 'JSON']),
  enabled: z.boolean(),
});
export type ArticleAdaptation = z.infer<typeof articleAdaptation>;
export type NewsLevel = z.infer<typeof newsLevel>;
export type NewsAction = z.infer<typeof newsAction>;
export type SourceInput = z.infer<typeof sourceInput>;
export type NewsArticleView = {
  id: string;
  source: string;
  url: string;
  publishedAt: string;
  reading: { title: string; summary: string };
  glossary: z.infer<typeof articleGlossary>;
  level: NewsLevel;
  saved: boolean;
  shared: boolean;
  example: boolean;
};
