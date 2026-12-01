export function verifiedSeconds({ start, end, spoken }: { start?: number; end?: number; spoken?: boolean }) {
  if (start === undefined || end === undefined || !spoken) return 0;
  return Math.max(0, Math.min(60, Math.floor((end - start - 800) / 1000)));
}
