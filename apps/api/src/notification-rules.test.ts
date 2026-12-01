import { describe, expect, it } from 'vitest';
import { allowedSlot, canNotify, demoWindows } from './notification-rules';

const preferences = { timezone: 'Europe/Madrid', days: [1, 2, 3, 4, 5], slots: ['morning'], pushConsent: true };
describe('notifications', () => {
  it('uses the user’s local time and chosen interval', () => {
    expect(allowedSlot(new Date('2026-12-01T08:30:00Z'), preferences, demoWindows))
      .toEqual({ slot: 'morning', dayKey: '2026-12-01', weekday: 2 });
    expect(allowedSlot(new Date('2026-12-01T10:00:00Z'), preferences, demoWindows)).toBeNull();
    expect(allowedSlot(new Date('2026-12-05T08:30:00Z'), preferences, demoWindows)).toBeNull();
  });
  it('suppresses repeat delivery, activity and daily caps', () => {
    const candidate = { alreadySent: 1, cap: 2, practicedToday: false, alreadyInSlot: false };
    expect(canNotify(candidate)).toBe(true);
    expect(canNotify({ ...candidate, practicedToday: true })).toBe(false);
    expect(canNotify({ ...candidate, alreadyInSlot: true })).toBe(false);
    expect(canNotify({ ...candidate, alreadySent: 2 })).toBe(false);
  });
});
