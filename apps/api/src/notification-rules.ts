import { localDate } from './calendar';

export const demoWindows: Record<string, [number, number]> = {
  morning: [480, 660], midday: [720, 900], afternoon: [960, 1140], evening: [1200, 1320],
};

export function allowedSlot(now: Date, timeframe: { timezone: string; days: number[]; slots: string[]; pushConsent: boolean },
  windows: Record<string, [number, number]>) {
  if (!timeframe.pushConsent) return null;
  const local = localDate(now, timeframe.timezone);
  if (!timeframe.days.includes(local.weekday)) return null;
  const permitted = timeframe.slots.find((key) => {
    const window = windows[key];
    return window && local.minutes >= window[0] && local.minutes < window[1];
  });
  return permitted ? { slot: permitted, dayKey: local.snap, weekday: local.weekday } : null;
}

export function canNotify(input: { alreadySent: number; cap: number; practicedToday: boolean; alreadyInSlot: boolean }) {
  return input.alreadySent < input.cap && !input.practicedToday && !input.alreadyInSlot;
}
