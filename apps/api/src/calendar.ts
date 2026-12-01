const dayMs = 86_400_000;
const dateFormat = new Map<string, Intl.DateTimeFormat>();

export function localDate(date: Date, zone: string) {
  let formatter = dateFormat.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit',
      day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    dateFormat.set(zone, formatter);
  }
  const parts = Object.fromEntries(formatter.formatToParts(date).map(({ type, value }) => [type, Number(value)]));
  const local = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  const snap = local.toISOString().slice(0, 10);
  return { local, snap, weekday: local.getUTCDay() || 7, minutes: parts.hour * 60 + parts.minute, seconds: parts.second };
}

function midnight(local: Date, zone: string) {
  let time = local.getTime();
  for (let index = 0; index < 3; index++) {
    const check = localDate(new Date(time), zone);
    time += local.getTime() - (check.local.getTime() + check.minutes * 60_000 + check.seconds * 1000);
  }
  return new Date(time);
}

export function rankingPeriod(now: Date, zone: string, period: 'WEEK' | 'MONTH') {
  const civil = localDate(now, zone);
  const beginning = period === 'WEEK'
    ? new Date(civil.local.getTime() - (civil.weekday - 1) * dayMs)
    : new Date(Date.UTC(civil.local.getUTCFullYear(), civil.local.getUTCMonth(), 1));
  const next = period === 'WEEK'
    ? new Date(beginning.getTime() + 7 * dayMs)
    : new Date(Date.UTC(beginning.getUTCFullYear(), beginning.getUTCMonth() + 1, 1));
  return { start: midnight(beginning, zone), end: midnight(next, zone) };
}

export function currentStreak(days: ReadonlySet<string>, now: Date, zone: string) {
  let civil = localDate(now, zone).local.getTime();
  if (!days.has(new Date(civil).toISOString().slice(0, 10))) civil -= dayMs;
  let streak = 0;
  while (days.has(new Date(civil).toISOString().slice(0, 10))) {
    streak++;
    civil -= dayMs;
  }
  return streak;
}
