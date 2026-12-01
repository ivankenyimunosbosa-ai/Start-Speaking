import { describe, expect, it } from 'vitest';
import { currentStreak, rankingPeriod } from './calendar';
import { exampleRules, pointsFor } from './points-rules';

describe('scoring', () => {
  it('uses the remaining daily points', () => {
    expect(pointsFor(20, exampleRules.PRACTICE_MINUTE, 35)).toBe(5);
    expect(pointsFor(3, exampleRules.CONVERSATION_COMPLETE, 20)).toBe(0);
    expect(pointsFor(0.9, exampleRules.PRACTICE_MINUTE, 0)).toBe(0);
  });
  it('computes a Spanish calendar week across daylight saving', () => {
    const period = rankingPeriod(new Date('2026-03-29T10:00:00Z'), 'Europe/Madrid', 'WEEK');
    expect(period.start.toISOString()).toBe('2026-03-22T23:00:00.000Z');
    expect(period.end.toISOString()).toBe('2026-03-29T22:00:00.000Z');
  });
  it('keeps yesterday’s streak active until the local day ends', () => {
    expect(currentStreak(new Set(['2026-11-29', '2026-11-30']), new Date('2026-12-01T10:00:00Z'), 'Europe/Madrid')).toBe(2);
  });
});
