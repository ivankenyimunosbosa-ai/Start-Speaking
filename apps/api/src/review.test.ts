import { describe, expect, it } from 'vitest';
import { nextReview } from './review';

const now = new Date('2026-12-01T10:00:00Z');
describe('spaced review', () => {
  it('returns mistakes to the review queue immediately', () => {
    expect(nextReview(4, false, now)).toEqual({ successes: 0, status: 'LEARNING', nextReview: now });
  });
  it('widens the interval on consecutive correct answers', () => {
    expect(nextReview(2, true, now)).toEqual({
      successes: 3, status: 'LEARNING', nextReview: new Date('2026-12-08T10:00:00Z'),
    });
  });
  it('caps the review interval', () => {
    expect(nextReview(5, true, now).nextReview).toEqual(new Date('2026-12-31T10:00:00Z'));
  });
});
