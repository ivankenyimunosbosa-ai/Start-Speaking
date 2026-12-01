import { createRequire } from 'node:module';
import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import pino from 'pino';
import { z } from 'zod';
import { config } from './config';
import { Database } from './database';
import { verifiedSeconds } from './verified-seconds';

type SidebandSocket = {
  on(event: string, handler: (value: unknown) => void): void;
  close(): void;
};
const WebSocketClient = createRequire(__filename)('ws') as new (url: string, options: {
  headers: Record<string, string>; handshakeTimeout: number; maxPayload: number;
}) => SidebandSocket;
const logger = pino();
const evidenceEvent = z.object({
  type: z.enum(['input_audio_buffer.speech_started', 'input_audio_buffer.speech_stopped',
    'conversation.item.input_audio_transcription.completed']),
  item_id: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
  transcript: z.string().optional(), audio_start_ms: z.number().int().min(0).optional(), audio_end_ms: z.number().int().min(0).optional(),
});

type Evidence = { start?: number; end?: number; spoken?: boolean; processed?: boolean };

@Injectable()
export class RealtimeEvidence implements OnModuleDestroy {
  private readonly live = new Map<string, { socket: SidebandSocket; expiration: ReturnType<typeof setTimeout> }>();
  constructor(@Inject(Database) private readonly db: Database) {}

  stop(sessionId: string) {
    const current = this.live.get(sessionId);
    if (!current) return;
    this.live.delete(sessionId);
    clearTimeout(current.expiration);
    current.socket.close();
  }

  onModuleDestroy() {
    for (const sessionId of this.live.keys()) this.stop(sessionId);
  }

  async attach(sessionId: string, callId: string, seconds: number) {
    if (!config.OPENAI_API_KEY) return;
    this.stop(sessionId);
    const url = new URL('wss://api.openai.com/v1/realtime');
    url.searchParams.set('call_id', callId);
    const socket = new WebSocketClient(url.href, { handshakeTimeout: 3500, maxPayload: 2 * 1024 * 1024,
      headers: { Authorization: 'Bearer ' + config.OPENAI_API_KEY } });
    const expires = setTimeout(() => this.stop(sessionId), seconds * 1000).unref();
    this.live.set(sessionId, { socket, expiration: expires });
    const pending = new Map<string, Evidence>();
    socket.on('message', (raw) => {
      let payload: unknown;
      try { payload = JSON.parse(String(raw)); }
      catch { return; }
      const parsed = evidenceEvent.safeParse(payload);
      if (!parsed.success) return;
      const event = parsed.data;
      if (pending.size >= 300 && !pending.has(event.item_id)) return;
      const current = pending.get(event.item_id) ?? {};
      if (current.processed) return;
      if (event.type === 'input_audio_buffer.speech_started') current.start = event.audio_start_ms;
      if (event.type === 'input_audio_buffer.speech_stopped') current.end = event.audio_end_ms;
      if (event.type === 'conversation.item.input_audio_transcription.completed') {
        current.spoken = (event.transcript?.match(/\p{L}{2,}/gu)?.length ?? 0) >= 2;
      }
      pending.set(event.item_id, current);
      const measured = verifiedSeconds(current);
      if (measured) {
        current.processed = true;
        void this.persist(sessionId, event.item_id, measured)
          .catch(() => logger.warn({ sessionId }, 'Could not save verified speech duration'));
      }
    });
    await new Promise<void>((resolve) => {
      const ready = setTimeout(resolve, 3500);
      const complete = () => { clearTimeout(ready); resolve(); };
      socket.on('open', complete);
      socket.on('error', () => {
        logger.warn({ sessionId }, 'Realtime observation unavailable');
        complete();
      });
      socket.on('close', () => {
        const active = this.live.get(sessionId);
        if (active?.socket === socket) {
          this.live.delete(sessionId);
          clearTimeout(expires);
        }
        complete();
      });
    });
  }

  private async persist(sessionId: string, providerItemId: string, seconds: number) {
    await this.db.$transaction(async (db) => {
      const insert = await db.conversationSpeechEvidence.createMany({ skipDuplicates: true, data: [{ sessionId, providerItemId, seconds }] });
      if (!insert.count) return;
      await db.conversationSession.updateMany({ where: { id: sessionId, status: 'ACTIVE' },
        data: { verifiedSpeechSeconds: { increment: seconds } } });
    });
  }
}
