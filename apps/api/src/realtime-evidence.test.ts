import { describe, expect, it } from 'vitest';
import { verifiedSeconds } from './verified-seconds';

describe('realtime speech evidence', () => {
  it('requires both timing and a transcript containing speech', () => {
    expect(verifiedSeconds({ start: 600, end: 8000, spoken: false })).toBe(0);
    expect(verifiedSeconds({ start: 600, spoken: true })).toBe(0);
  });
  it('subtracts the VAD padding and caps individual turns', () => {
    expect(verifiedSeconds({ start: 600, end: 8000, spoken: true })).toBe(6);
    expect(verifiedSeconds({ start: 0, end: 120000, spoken: true })).toBe(60);
  });
});
