import type { ScoringRules } from '@start/types';

export const exampleRules: ScoringRules = {
  PRACTICE_MINUTE: { weight: 2, dailyCap: 40 },
  CONVERSATION_COMPLETE: { weight: 5, dailyCap: 20 },
  QUIZ_CORRECT: { weight: 2, dailyCap: 20 },
  NEWS_ACTION: { weight: 1, dailyCap: 8 },
  STREAK_DAY: { weight: 3, dailyCap: 3 },
};

export function pointsFor(quantity: number, rule: { weight: number; dailyCap: number }, already: number) {
  return Math.max(0, Math.min(Math.floor(quantity) * rule.weight, rule.dailyCap - already));
}
