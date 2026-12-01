const day = 86_400_000;
const intervals = [0, 1, 3, 7, 14, 30];

export function nextReview(previous: number, correct: boolean, now: Date) {
  const successes = correct ? Math.min(previous + 1, intervals.length - 1) : 0;
  return {
    successes,
    status: !correct ? 'LEARNING' : successes > 3 ? 'MASTERED' : 'LEARNING',
    nextReview: new Date(now.getTime() + intervals[successes] * day),
  };
}
