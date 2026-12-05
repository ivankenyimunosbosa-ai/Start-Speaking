/**
 * XP rules (master document, section 08 — PROVISIONAL formula).
 * Runs on the SERVER only. The database enforces that each (source, source_id)
 * scores once, so repeating a quiz or a heartbeat never duplicates points.
 */

export const XP_RULES = {
  perActiveMinute: 2,
  perCorrectAnswer: 10,
  perValidSession: 10,
  /** A session counts as "valid" from 3 minutes of active time (decision D7). */
  validSessionMinSeconds: 180,
} as const;
// No daily XP cap (decision D8). Abuse is bounded by the monthly minutes limit,
// server-side heartbeats and the one-score-per-activity database constraint.

export interface SessionOutcome {
  readonly activeSeconds: number;
  readonly correctAnswers: number;
}

export interface XpBreakdown {
  readonly minutes: number;
  readonly answers: number;
  readonly session: number;
  readonly total: number;
}

/** XP earned by one session, before the daily cap. Only whole active minutes count. */
export function sessionXp(outcome: SessionOutcome): XpBreakdown {
  if (outcome.activeSeconds < 0 || outcome.correctAnswers < 0) {
    throw new RangeError('Negative activity is not allowed');
  }
  const minutes = Math.floor(outcome.activeSeconds / 60) * XP_RULES.perActiveMinute;
  const answers = outcome.correctAnswers * XP_RULES.perCorrectAnswer;
  const session = outcome.activeSeconds >= XP_RULES.validSessionMinSeconds ? XP_RULES.perValidSession : 0;
  return { minutes, answers, session, total: minutes + answers + session };
}
