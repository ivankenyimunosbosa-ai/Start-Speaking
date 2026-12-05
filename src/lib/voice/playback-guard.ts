import type { AgentAudioChunk } from './types.ts';

/**
 * Decides which agent audio may be played.
 *
 * Problem it solves (master document, section 05): after the user interrupts
 * the agent, audio chunks of the cancelled response can still arrive from the
 * network. They must be dropped, or the agent "keeps talking" after being
 * interrupted. Every response id that was interrupted is remembered and its
 * audio is discarded, including chunks that arrive later.
 */
export class PlaybackGuard {
  private readonly cancelled = new Set<string>();
  private current: string | null = null;

  /** Call when the user barges in. Returns the response id that was cut, if any. */
  interrupt(): string | null {
    const cut = this.current;
    if (cut !== null) this.cancelled.add(cut);
    this.current = null;
    this.trim();
    return cut;
  }

  /** Marks a specific response as cancelled (e.g. the provider reported it). */
  cancel(responseId: string): void {
    this.cancelled.add(responseId);
    if (this.current === responseId) this.current = null;
    this.trim();
  }

  /** True if the chunk should be played; false if it belongs to a cancelled response. */
  accept(chunk: AgentAudioChunk): boolean {
    if (this.cancelled.has(chunk.responseId)) return false;
    this.current = chunk.responseId;
    return true;
  }

  get playingResponseId(): string | null {
    return this.current;
  }

  /** Keeps memory bounded in long sessions; old ids will never send audio again. */
  private trim(): void {
    const max = 50;
    while (this.cancelled.size > max) {
      const oldest = this.cancelled.values().next().value;
      if (oldest === undefined) break;
      this.cancelled.delete(oldest);
    }
  }
}
