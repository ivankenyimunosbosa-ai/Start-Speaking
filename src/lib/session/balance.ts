/**
 * Monthly minutes balance (master document, section 08). SERVER-side rules.
 *
 * Security model: the browser only receives short-lived voice tokens. When the
 * balance is exhausted the server refuses to renew the token, so the limit holds
 * even if the client is manipulated. Heartbeats are recorded as small slices in
 * `usage_ledger` (max 120 s each, enforced by the database too).
 */

export const DEFAULT_MONTHLY_SECONDS = 720 * 60;
export const MAX_HEARTBEAT_SECONDS = 120;
/** Warn the user when this much time is left. */
export const LOW_BALANCE_WARNING_SECONDS = 30 * 60;

export interface BalanceStatus {
  readonly usedSeconds: number;
  readonly remainingSeconds: number;
  readonly lowBalance: boolean;
  readonly exhausted: boolean;
}

export function balanceStatus(usedSeconds: number, limitSeconds: number = DEFAULT_MONTHLY_SECONDS): BalanceStatus {
  const used = Math.max(0, usedSeconds);
  const remaining = Math.max(0, limitSeconds - used);
  return {
    usedSeconds: used,
    remainingSeconds: remaining,
    lowBalance: remaining > 0 && remaining <= LOW_BALANCE_WARNING_SECONDS,
    exhausted: remaining === 0,
  };
}

/**
 * Lifetime of the next voice token: never longer than the remaining balance,
 * so the provider connection cannot outlive the user's minutes by much.
 * Returns 0 when no token must be issued.
 */
export function voiceTokenTtlSeconds(status: BalanceStatus, maxTtlSeconds: number): number {
  if (status.exhausted) return 0;
  return Math.min(maxTtlSeconds, status.remainingSeconds);
}

/**
 * Seconds to record for a heartbeat. The client says how long it has been active
 * since the last heartbeat; the server trusts at most the real wall-clock time
 * elapsed and the per-slice maximum. Paused time is never sent by the client.
 */
export function billableHeartbeatSeconds(claimedSeconds: number, elapsedSinceLastHeartbeatMs: number): number {
  if (!Number.isFinite(claimedSeconds) || claimedSeconds <= 0) return 0;
  const wallClock = Math.floor(elapsedSinceLastHeartbeatMs / 1000) + 2; // small network tolerance
  return Math.min(Math.floor(claimedSeconds), wallClock, MAX_HEARTBEAT_SECONDS);
}

/** UTC month key used by the ledger, e.g. "2026-12". */
export function periodOf(date: Date): string {
  return date.toISOString().slice(0, 7);
}
