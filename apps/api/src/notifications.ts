import { BadRequestException, Body, Controller, Delete, Get, Headers, HttpCode, Inject, Injectable,
  NotFoundException, Param, Post } from '@nestjs/common';
import { deviceRegistration, notificationKinds, uuidSchema, type DeviceRegistration } from '@start/types';
import { z } from 'zod';
import { Auth } from './auth';
import { config } from './config';
import { Database } from './database';
import { News } from './news';
import { allowedSlot, canNotify, demoWindows } from './notification-rules';
import { Push, validPushEndpoint } from './push';
import { Rankings } from './rankings';

type Kind = typeof notificationKinds[number];
export const examples: Record<Kind, { title: string; body: string; link: string }> = {
  PLAN: { title: 'Tu práctica de hoy', body: 'Tienes {minutes} min para practicar inglés.', link: '/hablar?origen=aviso' },
  NEWS: { title: 'Noticia de ingeniería', body: 'Lee y escucha el resumen de hoy.', link: '/noticias' },
  STREAK: { title: 'Mantén tu racha', body: 'Una práctica breve cuenta para tu racha de {streak} días.', link: '/hablar?origen=aviso' },
  RANK: { title: 'Cambios en el ranking', body: 'Tu posición ha bajado {places} puestos.', link: '/ranking' },
  WEEKLY: { title: 'Tu actividad semanal', body: 'Consulta tu progreso y el ranking de esta semana.', link: '/ranking' },
  REVIEW: { title: 'Repaso de vocabulario', body: 'Tienes términos pendientes de repaso.', link: '/test' },
};

const windowsSchema = z.record(z.string(), z.tuple([z.number().int().min(0).max(1440), z.number().int().min(0).max(1440)]));
function windows() {
  if (!config.NOTIFICATION_WINDOWS) return demoWindows;
  try { return windowsSchema.parse(JSON.parse(config.NOTIFICATION_WINDOWS)); }
  catch { return demoWindows; }
}

@Injectable()
export class Notifications {
  constructor(@Inject(Database) private readonly db: Database,
    @Inject(Push) private readonly push: Push, @Inject(Rankings) private readonly ranking: Rankings,
    @Inject(News) private readonly news: News) {}

  async register(userId: string, registration: DeviceRegistration) {
    if (registration.provider === 'WEB' && !validPushEndpoint(registration.endpoint)) throw new BadRequestException();
    const keys = registration.provider === 'WEB' ? registration.keys : undefined;
    await this.db.deviceToken.upsert({ where: { endpoint: registration.endpoint },
      update: { userId, keys, provider: registration.provider },
      create: { userId, endpoint: registration.endpoint, keys, provider: registration.provider },
    });
  }

  unregister(userId: string, endpoint: string) {
    return this.db.deviceToken.deleteMany({ where: { userId, endpoint } });
  }

  async open(userId: string, id: string) {
    const notification = await this.db.scheduledNotification.findFirst({ where: { id, userId, state: 'SENT' } });
    if (!notification) throw new NotFoundException();
    if (!notification.openedAt) await this.db.scheduledNotification.updateMany({
      where: { id, openedAt: null }, data: { openedAt: new Date() },
    });
    return { link: notification.link };
  }

  async cycle(now = new Date()) {
    const moved = await this.ranking.snapshots(now);
    for (const [userId, places] of moved) {
      await this.db.rankMovement.upsert({ where: { userId }, update: { places }, create: { userId, places } });
    }
    await this.db.rankMovement.deleteMany({ where: { updatedAt: { lt: new Date(now.getTime() - 3 * 86_400_000) } } });
    const policy = await this.db.notificationPolicy.findUnique({ where: { id: 'active' } });
    const schedules = await this.db.schedule.findMany({ where: {
      pushConsent: true, user: { disabled: false, devices: { some: {} } },
    }, include: { user: { select: { devices: true, rankMovement: true } } } });
    for (const schedule of schedules) {
      const window = allowedSlot(now, schedule, windows());
      if (!window) continue;
      const { slot, dayKey, weekday } = window;
      const [plan, previous, due, templates] = await Promise.all([
        this.ranking.plan(schedule.userId),
        this.db.scheduledNotification.findMany({ where: { userId: schedule.userId, dayKey } }),
        this.db.userTerm.count({ where: { userId: schedule.userId, nextReview: { lte: now } } }),
        this.db.notificationTemplate.findMany(),
      ]);
      if (!canNotify({ alreadySent: previous.filter(({ state }) => ['SENT', 'QUEUED'].includes(state)).length,
        cap: policy?.dailyCap ?? config.NOTIFICATION_DAILY_CAP, practicedToday: plan.practicedToday,
        alreadyInSlot: previous.some((item) => item.slot === slot) })) continue;
      const configured = new Map(templates.map((item) => [item.kind, item]));
      const unopened = previous.find(({ state, openedAt }) => state === 'SENT' && !openedAt);
      const priorities: Kind[] = [];
      if (schedule.user.rankMovement) priorities.push('RANK');
      if (due) priorities.push('REVIEW');
      if (slot === 'evening' && plan.streak >= 2) priorities.push('STREAK');
      if (weekday === 1) priorities.push('WEEKLY');
      if (unopened?.kind === 'PLAN') priorities.push('PLAN');
      if (previous.some(({ kind, state }) => kind === 'PLAN' && state === 'SENT')) priorities.push('NEWS');
      priorities.push('PLAN', 'NEWS');
      const kind = priorities.find((candidate) => (configured.get(candidate)?.enabled ?? true));
      if (!kind) continue;
      const base = examples[kind];
      let link = base.link;
      if (kind === 'NEWS') {
        const article = (await this.news.feed(schedule.userId, false))[0];
        if (!article) continue;
        link = '/noticias/' + article.id;
      }
      if (kind === 'PLAN' || kind === 'STREAK') link += '&tema=' + encodeURIComponent(plan.topic);
      const template = configured.get(kind) ?? base;
      const interpolate = (value: string) => value.replace(/\{(minutes|streak|places)\}/g, (_token, key: string) =>
        String(key === 'minutes' ? schedule.minutes : key === 'streak' ? plan.streak : schedule.user.rankMovement?.places ?? 0));
      const claim = await this.db.scheduledNotification.createMany({ skipDuplicates: true, data: [{
        userId: schedule.userId, kind, dayKey, slot, link,
      }] });
      if (!claim.count) continue;
      const notification = await this.db.scheduledNotification.findUniqueOrThrow({ where: {
        userId_dayKey_slot: { userId: schedule.userId, dayKey, slot },
      } });
      const outcomes = await Promise.all(schedule.user.devices.map(async (device) => {
        const outcome = await this.push.send(device, { id: notification.id, link,
          url: '/aviso?id=' + notification.id + '&to=' + encodeURIComponent(link),
          title: interpolate(template.title), body: interpolate(template.body) });
        if (outcome === 'EXPIRED') await this.unregister(schedule.userId, device.endpoint);
        return outcome;
      }));
      const sent = outcomes.includes('SENT');
      if (sent && kind === 'RANK' && schedule.user.rankMovement) {
        await this.db.rankMovement.deleteMany({ where: { userId: schedule.userId, updatedAt: schedule.user.rankMovement.updatedAt } });
      }
      await this.db.scheduledNotification.update({ where: { id: notification.id },
        data: { state: sent ? 'SENT' : 'FAILED', sentAt: sent ? new Date() : null } });
    }
  }
}

@Controller('notifications')
export class NotificationRoutes {
  constructor(@Inject(Notifications) private readonly notifications: Notifications, @Inject(Auth) private readonly auth: Auth) {}

  @Get('settings')
  async settings(@Headers('authorization') access?: string) {
    await this.auth.identity(access);
    return { publicKey: config.WEB_PUSH_PUBLIC_KEY ?? null, expo: config.EXPO_PUSH_ENABLED, windows: windows() };
  }

  @Post('devices')
  @HttpCode(204)
  async register(@Body() body: unknown, @Headers('authorization') access?: string) {
    const parsed = deviceRegistration.safeParse(body);
    if (!parsed.success) throw new BadRequestException();
    await this.notifications.register((await this.auth.identity(access)).id, parsed.data);
  }

  @Delete('devices')
  @HttpCode(204)
  async unregister(@Body('endpoint') endpoint: unknown, @Headers('authorization') access?: string) {
    const parsed = z.string().max(800).safeParse(endpoint);
    if (!parsed.success) throw new BadRequestException();
    await this.notifications.unregister((await this.auth.identity(access)).id, parsed.data);
  }

  @Post(':id/open')
  @HttpCode(200)
  async open(@Param('id') id: string, @Headers('authorization') access?: string) {
    const parsed = uuidSchema.safeParse(id);
    if (!parsed.success) throw new BadRequestException();
    return this.notifications.open((await this.auth.identity(access)).id, parsed.data);
  }
}
