import { createRequire } from 'node:module';
import { Injectable } from '@nestjs/common';
import type { DeviceToken } from '@prisma/client';
import { z } from 'zod';
import { config } from './config';

const requireModule = createRequire(__filename);
const webPush = requireModule('web-push') as {
  sendNotification(subscription: { endpoint: string; keys: { p256dh: string; auth: string } }, payload: string, options: {
    TTL: number; timeout: number; vapidDetails: { subject: string; publicKey: string; privateKey: string };
  }): Promise<unknown>;
};
const webKeys = z.object({ p256dh: z.string(), auth: z.string() });
type Payload = { title: string; body: string; url: string; id: string; link: string };

export function validPushEndpoint(value: string) {
  try {
    const url = new URL(value);
    const allowed = config.WEB_PUSH_ALLOWED_HOSTS.split(',').map((field) => field.trim().toLowerCase()).filter(Boolean);
    return url.protocol === 'https:' && !url.port && !url.username && !url.password
      && allowed.some((host) => host.startsWith('*.') ? url.hostname.endsWith(host.slice(1)) : url.hostname === host);
  } catch { return false; }
}

@Injectable()
export class Push {
  async send(device: DeviceToken, payload: Payload): Promise<'SENT' | 'FAILED' | 'EXPIRED'> {
    if (device.provider === 'EXPO') return this.expo(device.endpoint, payload);
    if (device.provider === 'WEB') return this.web(device, payload);
    return 'FAILED';
  }

  private async expo(endpoint: string, payload: Payload): Promise<'SENT' | 'FAILED' | 'EXPIRED'> {
    if (!config.EXPO_PUSH_ENABLED) return 'FAILED';
    try {
      const response = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST', headers: { 'Content-Type': 'application/json',
          ...(config.EXPO_PUSH_ACCESS_TOKEN ? { Authorization: 'Bearer ' + config.EXPO_PUSH_ACCESS_TOKEN } : {}) },
        body: JSON.stringify({ to: endpoint, title: payload.title, body: payload.body,
          data: { id: payload.id, link: payload.link }, channelId: 'practice', ttl: 900 }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) return 'FAILED';
      const receipt = z.object({ data: z.object({ status: z.string(), details: z.object({ error: z.string() }).optional() }) })
        .parse(await response.json()).data;
      return receipt.status === 'ok' ? 'SENT' : receipt.details?.error === 'DeviceNotRegistered' ? 'EXPIRED' : 'FAILED';
    } catch { return 'FAILED'; }
  }

  private async web(device: DeviceToken, payload: Payload): Promise<'SENT' | 'FAILED' | 'EXPIRED'> {
    const { WEB_PUSH_SUBJECT, WEB_PUSH_PUBLIC_KEY, WEB_PUSH_PRIVATE_KEY } = config;
    const parsed = webKeys.safeParse(device.keys);
    if (!WEB_PUSH_SUBJECT || !WEB_PUSH_PUBLIC_KEY || !WEB_PUSH_PRIVATE_KEY || !parsed.success || !validPushEndpoint(device.endpoint)) {
      return 'FAILED';
    }
    try {
      await webPush.sendNotification({ endpoint: device.endpoint, keys: parsed.data }, JSON.stringify(payload),
        { TTL: 900, timeout: 8000, vapidDetails: { subject: WEB_PUSH_SUBJECT, publicKey: WEB_PUSH_PUBLIC_KEY, privateKey: WEB_PUSH_PRIVATE_KEY } });
      return 'SENT';
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      return status === 410 || status === 404 ? 'EXPIRED' : 'FAILED';
    }
  }
}
